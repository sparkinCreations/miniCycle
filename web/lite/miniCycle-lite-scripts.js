// ================================================================================
// 📱 miniCycle LITE - Static Fallback Version
// ================================================================================
//
// PURPOSE:
// This is a STATIC, FROZEN version of miniCycle designed for:
//   • Older devices that cannot run the full ES6+ version
//   • Slow connections where the full app takes too long to load
//   • Users who want a simple, lightweight task manager with just the basics
//
// ⚠️  THIS VERSION IS NOT MEANT TO BE MAINTAINED OR UPDATED  ⚠️
//
// It exists as a permanent fallback that provides the core miniCycle concept
// (routine tracking with auto-reset) without the advanced features.
//
// DO NOT:
//   ✗ Add new features from the main app to this version
//   ✗ Try to keep this in sync with the main app's modules
//   ✗ Refactor to modern JavaScript (ES5 compatibility is intentional)
//   ✗ Add npm dependencies or build steps
//   ✗ Use arrow functions, const/let, async/await, or ES6+ features
//
// WHY ES5:
// This code intentionally uses var, function expressions, and ES5 patterns
// to ensure compatibility with older browsers (IE11, old Safari, etc.)
// that don't support modern JavaScript.
//
// WHAT'S INCLUDED:
//   • Basic task CRUD (add, edit, delete, toggle)
//   • Three modes: Auto Cycle, Manual Cycle, To-Do
//   • Simple undo/redo (4-item stack)
//   • Dark mode toggle
//   • Basic stats panel
//   • LocalStorage persistence
//
// WHAT'S NOT INCLUDED (full app only):
//   • Multiple cycles, Recurring tasks, Due dates, Reminders
//   • Theme unlocks, Gamification, Import/export, Advanced settings
//
// Last meaningful update: v2.118 (intentionally static thereafter)
// © 2026 sparkinCreations - https://sparkincreations.com
// ================================================================================

// ✅ Global Variables
var hasInteracted = false;
var undoStack = [];
var redoStack = [];
// Twenty steps back. It was four, which a few checks used up: too few now that
// Delete All, Reset Stats and an automatic reset are all things to undo. A step
// is the list and five stat values, so twenty of them are small.
var UNDO_LIMIT = 20;
var TASK_LIMIT = 100;
var isBulkOperation = false; // Flag to prevent duplicate undo states during bulk actions

// ✅ Core Element References (with null checks)
var taskInput = null;
var addTaskButton = null;
var taskList = null;
var progressBar = null;
var completeAllButton = null;
var menuButton = null;
var menu = null;


// ✅ Device Detection
function detectDeviceCapabilities() {
  var capabilities = {
    isOldDevice: true,
    supportsLocalStorage: typeof(Storage) !== "undefined",
    supportsMutationObserver: typeof MutationObserver !== "undefined",
    userAgent: navigator.userAgent
  };

  return capabilities;
}

var deviceCapabilities = detectDeviceCapabilities();

// Storage can be present and still throw: old Safari in private mode rejects
// every setItem, and a browser with site data blocked throws on the read too.
// A preference that cannot be saved must not stop the action that set it.
// Inline SVG icons (no icon font, no emoji: emoji ignore the theme colour and
// render as empty boxes on the oldest Android this page is for).
function liteIcon(paths, filled) {
  return '<svg class="icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false" ' +
    (filled ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') +
    '>' + paths + '</svg>';
}
var LITE_ICONS = {
  dots: liteIcon('<circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/>', true),
  up: liteIcon('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  down: liteIcon('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  flag: liteIcon('<path d="M5 21V4h12l-2.5 4 2.5 4H5"/>'),
  edit: liteIcon('<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>'),
  trash: liteIcon('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>'),
  moon: liteIcon('<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>'),
  close: liteIcon('<path d="M6 6l12 12M18 6L6 18"/>'),
  check: liteIcon('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  info: liteIcon('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
  warning: liteIcon('<path d="M12 3l10 18H2zM12 10v5M12 18v.5"/>'),
  error: liteIcon('<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>'),
  undo: liteIcon('<path d="M9 14L4 9l5-5M4 9h9a6 6 0 0 1 0 12h-3"/>'),
  soundOn: liteIcon('<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>'),
  soundOff: liteIcon('<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  redo: liteIcon('<path d="M15 14l5-5-5-5M20 9h-9a6 6 0 0 0 0 12h3"/>'),
  // The full app's broom (web/modules/utils/icons.js, 'broom'): clearing, not completing.
  broom: '<svg class="icon" viewBox="0 0 64 64" width="22" height="22" aria-hidden="true" focusable="false" fill="currentColor">' +
    '<g transform="rotate(35 32 32)"><path d="M32 4v29" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><rect x="23" y="31" width="18" height="7" rx="2"/><path d="M23 40h18l8 19-4 3-4-3-4 3-4-3-4 3-4-3-4 3-4-3-4 3-3-3z"/></g></svg>',
  sun: liteIcon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>')
};

// NOTIFICATIONS: only for what the page does not already show. A message is
// for a refusal ("Please enter a task"), a failure, an achievement, or a "nothing
// happened, and here is why". An action whose result is on screen (a task
// added, moved, flagged, a mode or theme changed, an undo) gets none.

// The header is pinned on a tall enough screen (a media query decides), and a
// pinned header takes no room in the page: give the page that room, measured,
// because the header's height changes with the view, full screen and a title
// that wraps. Where it is not pinned, the space is taken back.
function syncTopSpace() {
  var top = document.querySelector('.lite-top');
  var main = document.getElementById('app-container');
  if (!top || !main) return;
  var pinned = false;
  try {
    pinned = !!window.getComputedStyle && window.getComputedStyle(top, null).position === 'fixed';
  } catch (e) {}
  main.style.paddingTop = pinned ? top.offsetHeight + 'px' : '';
}

// The routine name's tooltip. It says what a click does ("Rename"), except in
// full screen: there the name is held to one line and a long one is cut
// short, so the tooltip is the whole name (the owner's decision, Jan 2027).
// Called wherever the name or full screen changes.
function syncTitleTip() {
  var title = document.getElementById('mini-cycle-title');
  if (!title) return;
  var name = title.textContent || '';
  title.title = (name && hasClass(document.body, 'focus-mode')) ? name : 'Rename';
}

// ─── Accessibility helpers ───────────────────────────────────────────────────

// True if an element can be seen and so can take focus (not display:none, not
// inside something hidden such as the closed menu).
function isShown(el) {
  if (!el || !(el.offsetWidth || el.offsetHeight)) return false;
  try {
    return !window.getComputedStyle || window.getComputedStyle(el, null).visibility !== 'hidden';
  } catch (e) { return true; }
}

// Put focus back where it was when a window closes. If that control has gone
// (a menu that closed behind the window, a row's hidden options), use the
// fallback, so focus is never dropped to the top of the page.
function restoreFocusTo(el, fallback) {
  var target = isShown(el) ? el : (isShown(fallback) ? fallback : null);
  if (target && target.focus) {
    try { target.focus(); } catch (e) {}
  }
}

// Keep Tab inside an open window: from its last control Tab goes to its first,
// and Shift+Tab from the first goes to the last.
function keepTabInside(container, e) {
  if (!(e.key === 'Tab' || e.keyCode === 9)) return;
  var all = container.querySelectorAll('a[href], button, input, textarea, select, [tabindex]');
  var list = [];
  for (var i = 0; i < all.length; i++) {
    if (all[i].disabled || all[i].getAttribute('tabindex') === '-1' || all[i].type === 'hidden' || !isShown(all[i])) continue;
    list.push(all[i]);
  }
  if (list.length === 0) return;
  var first = list[0];
  var last = list[list.length - 1];
  var active = document.activeElement;
  var inside = container.contains(active);
  if (e.shiftKey && (active === first || !inside)) {
    e.preventDefault();
    try { last.focus(); } catch (err) {}
  } else if (!e.shiftKey && (active === last || !inside)) {
    e.preventDefault();
    try { first.focus(); } catch (err2) {}
  }
}

// What a screen reader says for a task's controls. The checkbox carries the
// task's name (it had none: "checkbox, not checked" for every row) and says if
// the task is high priority; the options button says whose options they are.
// Call after anything that changes the task's text or priority.
function updateTaskNames(taskItem) {
  if (!taskItem) return;
  var text = taskItem.querySelector('.task-text');
  var name = text ? text.textContent : '';
  var high = hasClass(taskItem, 'high-priority');
  var checkbox = taskItem.querySelector('input[type="checkbox"]');
  var dots = taskItem.querySelector('.three-dots-btn');
  var priorityBtn = taskItem.querySelector('.priority-btn');
  if (checkbox) checkbox.setAttribute('aria-label', name + (high ? ', high priority' : ''));
  if (dots) dots.setAttribute('aria-label', 'Options for ' + name);
  if (priorityBtn) priorityBtn.setAttribute('aria-pressed', high ? 'true' : 'false');
}

// Tell a row's options button whether its options are showing.
function syncTaskOptionsExpanded(taskItem) {
  var dots = taskItem.querySelector('.three-dots-btn');
  var optionsMenu = taskItem.querySelector('.options-menu');
  if (dots && optionsMenu) dots.setAttribute('aria-expanded', hasClass(optionsMenu, 'hidden') ? 'false' : 'true');
}

// Open or close the help window, and tell its button: the ? shows as pressed
// while the help is open (aria-expanded, which the stylesheet reads).
function setHelpWindowOpen(open) {
  var helpWindow = document.getElementById('help-window');
  var helpToggle = document.getElementById('quick-help-toggle');
  if (open) showHelpPage(1); // it opens at the start each time
  if (helpWindow) helpWindow.style.display = open ? 'block' : 'none';
  if (helpToggle) helpToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
}

// Help is four short pages, turned with the arrows at its foot.
var _helpPage = 1;

function showHelpPage(page) {
  var helpWindow = document.getElementById('help-window');
  if (!helpWindow) return;
  var pages = helpWindow.querySelectorAll('.help-page');
  if (pages.length === 0) return;
  if (page < 1) page = 1;
  if (page > pages.length) page = pages.length;
  _helpPage = page;
  for (var i = 0; i < pages.length; i++) {
    pages[i].style.display = (i + 1 === page) ? 'block' : 'none';
  }
  var prev = document.getElementById('help-prev');
  var next = document.getElementById('help-next');
  var count = document.getElementById('help-page-count');
  if (prev) prev.disabled = page === 1;
  if (next) next.disabled = page === pages.length;
  if (count) count.textContent = page + ' of ' + pages.length;
}

function setupHelpPages() {
  var prev = document.getElementById('help-prev');
  var next = document.getElementById('help-next');
  if (prev) prev.addEventListener('click', function() {
    showHelpPage(_helpPage - 1);
    // The arrow just pressed may now be off: keep focus on one that works.
    if (prev.disabled && next) { try { next.focus(); } catch (e) {} }
  });
  if (next) next.addEventListener('click', function() {
    showHelpPage(_helpPage + 1);
    if (next.disabled && prev) { try { prev.focus(); } catch (e) {} }
  });
  showHelpPage(1);
}

// A routine's name: 50 characters. Without a limit the name's card, and the
// pinned header with it, grows until the list has no room. A name that was
// already longer is left alone until someone edits it.
var TITLE_LIMIT = 50;

// Cut an over-long title back to the limit, leaving the caret at its end.
// Returns true if anything was cut. (Setting textContent also drops any
// formatting a paste brought with it.)
function limitTitleLength(titleElement) {
  var text = titleElement.textContent || '';
  if (text.length <= TITLE_LIMIT) return false;
  titleElement.textContent = text.substring(0, TITLE_LIMIT);
  try {
    var range = document.createRange();
    range.selectNodeContents(titleElement);
    range.collapse(false);
    var selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  } catch (e) { /* no selection API: the text is still cut */ }
  return true;
}

// "1 cycle", "3 cycles": the first badge is at 1.
function countOf(count, word) {
  return count + ' ' + word + (count === 1 ? '' : 's');
}

function safeGetItem(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
function safeSetItem(key, value) {
  try { localStorage.setItem(key, value); return true; } catch (e) { return false; }
}
function safeRemoveItem(key) {
  try { localStorage.removeItem(key); return true; } catch (e) { return false; }
}




var currentVersion = '2.118'; 

// ✅ ADD version display function
function showVersionInfo() {
  
  // Add to footer or menu if you want to display it
  var footerLinks = document.querySelector('.footer-links');
  if (footerLinks) {
    var versionElement = footerLinks.querySelector('.version-info');
    if (!versionElement) {
      var li = document.createElement('li');
      li.className = 'version-info';
      li.textContent = 'v' + currentVersion;
      footerLinks.appendChild(li);
    } else {
      versionElement.textContent = 'v' + currentVersion;
    }
  }
}

// ✅ Detect redirects from full version boot failure and notify the user
function checkFullVersionRedirect() {
  try {
    var search = window.location.search || '';
    if (search.indexOf('mode=lite') === -1) return; // Not a redirect

    var src = '';
    var srcMatch = search.match(/src=([^&]*)/);
    if (srcMatch) src = decodeURIComponent(srcMatch[1]);

    var tip = ' You can create a task list here to get started. To try the full version again, tap Menu > Try Full Version.';
    var message = '';
    switch (src) {
      case 'feature-gate':
        var reasonsMatch = search.match(/reasons=([^&]*)/);
        var reasons = reasonsMatch ? decodeURIComponent(reasonsMatch[1]).replace(/,/g, ', ') : '';
        message = 'Your device was redirected to Lite mode because some features needed by the full version aren\'t available'
          + (reasons ? ' (' + reasons + ')' : '')
          + '. Lite mode is a lightweight version with one task list optimized for your device.' + tip;
        break;
      case 'load-timeout':
        message = 'The full version took too long to load, so you\'ve been redirected to Lite mode. '
          + 'This can happen on slower connections or older devices. '
          + 'Lite mode is a simplified version with one task list that loads much faster.' + tip;
        break;
      case 'fallback':
        message = 'The full version encountered a compatibility issue, so you\'ve been switched to Lite mode. '
          + 'Lite mode is a standalone lightweight version with one task list — it doesn\'t share data with the full version.' + tip;
        break;
      case 'no-boot':
        message = 'The full version didn\'t start properly, so you\'ve been redirected to Lite mode as a safety measure. '
          + 'Lite mode is a standalone lightweight version with one task list.' + tip;
        break;
      default:
        message = 'You\'ve been redirected to Lite mode — a standalone lightweight version with one task list.' + tip;
    }

    // Show notification after a short delay so the UI is ready
    setTimeout(function() {
      if (typeof window.showNotification === 'function') {
        window.showNotification(message, 'info', 8000);
      }
    }, 1500);

    // Clean the URL params so the notification doesn't repeat on refresh
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  } catch (e) {
    // Fail silently on legacy browsers
  }
}

// Logo images that fail to load are hidden, not left as broken-image icons.
// This used to be an inline onerror="" on each <img>, which the site's
// Content-Security-Policy blocks (no 'unsafe-inline'), so it never ran and
// Firefox logged an error per image on every load. An image can fail before
// this script runs, so one that has already failed is handled straight away.
function hideBrokenImages() {
  var imgs = document.querySelectorAll('img[data-hide-on-error]');
  var hide = function(img) { img.style.display = 'none'; };
  var onError = function() { hide(this); };
  for (var i = 0; i < imgs.length; i++) {
    if (imgs[i].complete && imgs[i].naturalWidth === 0) {
      hide(imgs[i]);
    } else {
      imgs[i].addEventListener('error', onError);
    }
  }
}

// ✅ MODIFY your DOMContentLoaded to include mobile overlay
document.addEventListener('DOMContentLoaded', function() {
  hideBrokenImages();

  // ✅ Detect iPhone for safe-area handling (notch/dynamic island)
  if (/iPhone/.test(navigator.userAgent)) {
    document.body.className += ' is-iphone';
  }

  // ✅ Initialize element references with null checks
  initializeElements();
  
  // ✅ Only proceed if core elements exist
  if (!taskInput || !taskList) {
    console.error('❌ Required elements not found in DOM');
    return;
  }
 
  // Initialize features
  setupNewLookNotice(); // before loadMiniCycle: it asks whether data was already saved
  setupHelpPages();
  settleSoundDefault(); // before loadMiniCycle, for the same reason
  settleEarlierBadges(); // before the first badge update
  setupBadgesDialog();
  loadMiniCycle();
  updateCyclesCompleted();
  initializeDefaultViewState();
  updateProgressBar();
  setupBasicEventListeners();
  setupModeSelector();
  setupModeMenu();
  setupMenuSystem();
  setupBasicTheme();
  setupBasicSwipe();
  setupTaskDragAndDrop(); // ✅ Drag-and-drop task reordering
  setupStatsUpdating();
  setupStatsMenuButton();
  setupEnhancedNavigation(); 
  updateNavigationState();
  setupFeedbackModal();
  setupFeedbackKeyboardSupport();
  setupTryFullVersionButton();
  setupMobileInputOverlay();
  setupAddTaskModal(); // ✅ Add task modal system
  setupEditTaskModal(); // ✅ Edit task modal (replaces prompt)
  setupConfirmModal(); // ✅ Confirm modal (replaces confirm)
  setupFocusToggle();

  // ✅ Initial stats update
  setTimeout(function() {
    updateStats();
  }, 1000);
  
  // ✅ Don't auto-focus input on mobile (let overlay handle it)
  var isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  if (!isMobile && taskInput) {
    taskInput.focus();
  }
  
  // ✅ ADD: Initialize badge system
  initializeBadgeSystem();

  // ✅ Ensure undo/redo buttons are in correct state on load
  updateUndoRedoButtons();

  // ✅ Show version info
  showVersionInfo();

  // ✅ Notify users redirected from full version boot failure
  checkFullVersionRedirect();

  syncTopSpace();
  setTimeout(syncTopSpace, 400); // again once the first layout has settled
  window.addEventListener('resize', syncTopSpace, false);
  window.addEventListener('orientationchange', syncTopSpace, false);
  window.addEventListener('load', syncTopSpace, false);

});



// ✅ NEW function to initialize badge system
function initializeBadgeSystem() {
  // ✅ Set initial badge states
  setTimeout(function() {
    var stats = calculateTaskStats();
    updateProgressBadges(stats);
  }, 1000);
  
  // ✅ If no lifetime stats exist, initialize to 0
  if (getLifetimeCompletedTasks() === 0 && safeGetItem('miniCycleLiteLifetimeCompleted') === null) {
    safeSetItem('miniCycleLiteLifetimeCompleted', '0');
  }
  
  // ✅ Drop the key the old double-counting cycle check left behind
  // (updateCyclesCompleted no longer reads or writes it).
  safeRemoveItem('lastCompletionCheck');

}


// ✅ CORRECTED initializeElements function:
function initializeElements() {
  try {
    taskInput = document.getElementById("taskInput");
    addTaskButton = document.getElementById("addTask");
    taskList = document.getElementById("taskList");
    progressBar = document.getElementById("progressBar");
    completeAllButton = document.getElementById("completeAll");
    menuButton = document.getElementById("menu-button"); // ✅ Changed from querySelector
    menu = document.querySelector(".menu-container");
    
    
  } catch (error) {
    console.error('❌ Error initializing elements:', error);
  }
}

// ✅ UPDATED: Set initial view state AND update navigation
function initializeDefaultViewState() {
  var statsPanel = document.getElementById("stats-panel");
  var taskView = document.getElementById("task-view");
  
  if (statsPanel && taskView) {
    // ✅ Set task view as active by default
    addClass(taskView, 'show');
    addClass(statsPanel, 'hide');
    
    // ✅ Remove any conflicting classes
    removeClass(taskView, 'hide');
    removeClass(statsPanel, 'show');
    
    // ✅ CRITICAL: Update navigation state to sync the dots
    setTimeout(function() {
      updateNavigationState();
      
      // ✅ Force update for mobile devices with extra delay
      if (window.innerWidth <= 768) {
        setTimeout(function() {
          forceNavigationUpdate();
        }, 100);
      }
    }, 50);
    
  } else {
    console.warn('⚠️ Stats panel or task view not found during initialization');
  }
}


// ✅ ADD: Mobile input overlay system
var isMobileInputActive = false;
var originalScrollPosition = 0;

function setupMobileInputOverlay() {
  var taskInput = document.getElementById('taskInput');
  var addTaskButton = document.getElementById('addTask');
  
  if (!taskInput) {
    return;
  }
  
  // ✅ Detect if this is a mobile device
  var isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  var isSmallScreen = window.innerWidth < 768;
  
  if (!isMobile && !isSmallScreen) {
    return;
  }
  
  // ✅ Create mobile input overlay
  var mobileOverlay = document.createElement('div');
  mobileOverlay.id = 'mobile-input-overlay';
  mobileOverlay.className = 'mobile-input-overlay hidden';
  
  mobileOverlay.innerHTML = [
    '<div class="mobile-input-container">',
      '<div class="mobile-input-header">',
        '<span class="mobile-input-title">Add New Task</span>',
        '<button id="mobile-input-cancel" class="mobile-cancel-btn" type="button" aria-label="Close" title="Close">' + LITE_ICONS.close + '</button>',
      '</div>',
      '<div class="mobile-input-form">',
        '<input type="text" id="mobile-task-input" placeholder="Enter your task here..." maxlength="100" autocomplete="off">',
        '<div class="mobile-input-actions">',
          '<button id="mobile-input-add" class="mobile-add-btn" type="button">Add Task</button>',
        '</div>',
      '</div>',
    '</div>'
  ].join('');
  
  document.body.appendChild(mobileOverlay);
  
  // ✅ Get mobile input elements
  var mobileTaskInput = document.getElementById('mobile-task-input');
  var mobileAddBtn = document.getElementById('mobile-input-add');
  var mobileCancelBtn = document.getElementById('mobile-input-cancel');
  
  // ✅ Show mobile overlay when main input is focused
  taskInput.addEventListener('focus', function() {
    showMobileInputOverlay();
  });
  
  // ✅ Also show on click for better mobile support
  taskInput.addEventListener('touchstart', function(e) {
    e.preventDefault();
    showMobileInputOverlay();
  });
  
  // ✅ Mobile overlay event handlers
  if (mobileAddBtn) {
    mobileAddBtn.addEventListener('click', function() {
      addTaskFromMobileOverlay();
    });
  }
  
  if (mobileCancelBtn) {
    mobileCancelBtn.addEventListener('click', function() {
      hideMobileInputOverlay();
    });
  }
  
  if (mobileTaskInput) {
    // ✅ Enter key to add task
    mobileTaskInput.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' || e.keyCode === 13) {
        e.preventDefault();
        addTaskFromMobileOverlay();
      }
      
      // ✅ Escape key to cancel
      if (e.key === 'Escape' || e.keyCode === 27) {
        e.preventDefault();
        hideMobileInputOverlay();
      }
    });
  }
  
  // ✅ Close overlay when clicking outside
  mobileOverlay.addEventListener('click', function(e) {
    if (e.target === mobileOverlay) {
      hideMobileInputOverlay();
    }
  });
  
  
  // ✅ Helper functions
  function showMobileInputOverlay() {
    if (isMobileInputActive) return;
    
    isMobileInputActive = true;
    
    // ✅ Save current scroll position
    originalScrollPosition = window.pageYOffset || document.documentElement.scrollTop;
    
    // ✅ Show overlay
    removeClass(mobileOverlay, 'hidden');
    addClass(mobileOverlay, 'visible');
    
    // ✅ Prevent body scrolling
    addClass(document.body, 'mobile-input-active');
    document.body.style.position = 'fixed';
    document.body.style.top = '-' + originalScrollPosition + 'px';
    document.body.style.width = '100%';
    
    // ✅ Copy any text from main input
    if (taskInput.value.trim()) {
      mobileTaskInput.value = taskInput.value.trim();
    }
    
    // ✅ Focus mobile input with delay
    setTimeout(function() {
      try {
        mobileTaskInput.focus();
        mobileTaskInput.setSelectionRange(0, mobileTaskInput.value.length);
      } catch (e) { /* focus refused: carry on */ }
    }, 300);
    
  }
  
  function hideMobileInputOverlay() {
    if (!isMobileInputActive) return;
    
    isMobileInputActive = false;
    
    // ✅ Hide overlay
    addClass(mobileOverlay, 'hidden');
    removeClass(mobileOverlay, 'visible');
    
    // ✅ Restore body scrolling
    removeClass(document.body, 'mobile-input-active');
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.width = '';
    
    // ✅ Restore scroll position
    window.scrollTo(0, originalScrollPosition);
    
    // ✅ Clear mobile input
    mobileTaskInput.value = '';
    
    // ✅ Blur main input to prevent keyboard from staying open
    if (taskInput) {
      taskInput.blur();
    }
    
  }
  
  function addTaskFromMobileOverlay() {
    var taskText = mobileTaskInput.value.trim();
    
    if (!taskText) {
      showNotification('Please enter a task', 'warning');
      return;
    }
    
    // ✅ Add the task using existing function
    var cleanText = sanitizeInput(taskText);
    if (cleanText.length === 0) {
      showNotification('Invalid characters in task', 'warning');
      return;
    }
    
    // ✅ Check limits
    if (taskList && taskList.children.length >= TASK_LIMIT) {
      showNotification('Maximum tasks reached (' + TASK_LIMIT + ')', 'warning');
      return;
    }
    
    // ✅ Save undo state and add task
    saveUndoState('add');
    addTask(cleanText, false, true);
    
    
    // ✅ Hide overlay
    hideMobileInputOverlay();
    
  }
}

// Undo and Redo put the mode back when the step they reverse was a change of
// mode (see handleModeChange): set by setupModeSelector.
var _applyModeFromUndo = null;
var _restoringMode = false;

// ✅ ENHANCED setupModeSelector function with better mobile support:
function setupModeSelector() {
  // ✅ Get both selectors
  var desktopSelect = document.getElementById('mode-selector');
  var mobileSelect = document.getElementById('mobile-mode-selector');
  
  if (!desktopSelect && !mobileSelect) {
    return;
  }
  
  // ✅ Load saved mode preference
  var savedMode = safeGetItem('miniCycleLiteMode') || 'auto-cycle';
  
  // ✅ Set initial values
  if (desktopSelect) desktopSelect.value = savedMode;
  if (mobileSelect) mobileSelect.value = savedMode;
  updateHelpForMode(savedMode);
  updateModeMenu(savedMode);
  
  var activeMode = savedMode;

  // ✅ Create a unified change handler
  function handleModeChange(newMode, sourceSelector) {
    // A select fires both `input` and `change` for one choice: only the first
    // is a change of mode.
    var modeChanged = newMode !== activeMode;
    var previousMode = activeMode;
    activeMode = newMode;
    
    // ✅ Save to localStorage
    safeSetItem('miniCycleLiteMode', newMode);

    // ✅ Leaving Auto Cycle (or re-selecting it) during the completion
    // celebration must not let the queued reset run.
    cancelPendingAutoReset();
    
    // ✅ Sync both selectors
    if (desktopSelect && desktopSelect !== sourceSelector) {
      desktopSelect.value = newMode;
    }
    if (mobileSelect && mobileSelect !== sourceSelector) {
      mobileSelect.value = newMode;
    }
    
    // ✅ Update UI
    updateCompleteAllButtonText();
    checkCompleteAllButton();
    updateHelpForMode(newMode);
    updateModeMenu(newMode);
    updateEmptyStateForMode();

    // Auto Cycle resets a finished list by itself. A list finished in Manual
    // Cycle or To-Do and then switched to Auto Cycle is a finished list in
    // Auto Cycle: it resets and counts its cycle, as the full app does. One
    // undo step puts the checks back.
    // That undo step remembers the mode the list was finished in, and Undo
    // goes back to it: undoing only the reset left a fully checked list
    // sitting in Auto Cycle, which never happens otherwise (Dec 2026 review).
    if (!_restoringMode && allTasksCompleteInAutoMode()) {
      if (modeChanged) {
        saveUndoState('autoReset');
        undoStack[undoStack.length - 1].mode = previousMode;
        undoStack[undoStack.length - 1].modeStep = true;
      }
      prepareSound('reset'); // the reset follows this tap by a moment
      checkForAutoReset();
    }
    
    
  }
  
  // For Undo and Redo: the mode goes back without resetting or saving a step.
  _applyModeFromUndo = function(mode) {
    if (mode === activeMode) return;
    _restoringMode = true;
    try {
      if (desktopSelect) desktopSelect.value = mode;
      handleModeChange(mode, desktopSelect);
    } finally {
      _restoringMode = false;
    }
  };

  // ✅ Enhanced event listeners with better mobile support
  if (desktopSelect) {
    desktopSelect.addEventListener('change', function(e) {
      handleModeChange(e.target.value, desktopSelect);
    });
    
    // ✅ Also listen for input event (better mobile support)
    desktopSelect.addEventListener('input', function(e) {
      handleModeChange(e.target.value, desktopSelect);
    });
  }
  
  if (mobileSelect) {
    mobileSelect.addEventListener('change', function(e) {
      e.preventDefault(); // ✅ Prevent default mobile behavior
      handleModeChange(e.target.value, mobileSelect);
    });
    
    // ✅ Enhanced mobile event handling
    mobileSelect.addEventListener('input', function(e) {
      e.preventDefault();
      handleModeChange(e.target.value, mobileSelect);
    });
    
    // ✅ Touch events for better mobile responsiveness
    mobileSelect.addEventListener('touchend', function(e) {
      // ✅ Delay to ensure value has changed
      setTimeout(function() {
        if (mobileSelect.value !== savedMode) {
          handleModeChange(mobileSelect.value, mobileSelect);
        }
      }, 100);
    });
    
    // ✅ Focus events for mobile keyboards
    mobileSelect.addEventListener('blur', function(e) {
      if (e.target.value !== savedMode) {
        handleModeChange(e.target.value, mobileSelect);
      }
    });
  }
  
  // ✅ Set initial button visibility and text
  updateCompleteAllButtonText();
  checkCompleteAllButton();
  
}


// ✅ UPDATE the getModeDisplayName function to handle both formats
function getModeDisplayName(mode) {
  switch(mode) {
    case 'auto':
    case 'auto-cycle': 
      return 'Auto Cycle';
    case 'manual':
    case 'manual-cycle': 
      return 'Manual Cycle';
    case 'todo':
    case 'todo-mode': 
      return 'To-Do Mode';
    default: 
      return 'Manual Cycle';
  }
}

// ✅ Highlight the help popup's description of the mode in use
// ==========================================
// 🔽 MODE MENU
// ==========================================
// Lite's own menu for the mode, in place of the system's picker: three rows,
// each with what the mode does, opening upward from the mode tab. The
// <select> stays in the page as the value the rest of the script reads, and
// choosing a row sets it and fires its change event, so there is one code
// path for a mode change. If this setup never runs, the <select> is the tab.

function updateModeMenu(mode) {
  var label = document.getElementById('mode-button-label');
  var tabIcon = document.getElementById('mode-button-icon');
  var options = document.querySelectorAll('.mode-option');
  for (var i = 0; i < options.length; i++) {
    var current = options[i].getAttribute('data-mode') === mode;
    options[i].setAttribute('aria-checked', current ? 'true' : 'false');
    if (current) {
      addClass(options[i], 'mode-option-current');
      if (label) label.textContent = options[i].getAttribute('data-label');
      // The spoken name carries the words on the button.
      var modeBtn = document.getElementById('mode-button');
      if (modeBtn) modeBtn.setAttribute('aria-label', 'Task completion mode: ' + options[i].getAttribute('data-label'));
      // The tab wears the current mode's icon: the one drawn on its row.
      var rowIcon = options[i].querySelector('.mode-option-icon');
      if (tabIcon && rowIcon) tabIcon.innerHTML = rowIcon.innerHTML;
    } else {
      removeClass(options[i], 'mode-option-current');
    }
  }
}

function isModeMenuOpen() {
  var menuEl = document.getElementById('mode-menu');
  return !!menuEl && menuEl.style.display !== 'none';
}

function openModeMenu() {
  var menuEl = document.getElementById('mode-menu');
  var button = document.getElementById('mode-button');
  if (!menuEl || !button) return;
  menuEl.style.display = 'block';
  button.setAttribute('aria-expanded', 'true');
  var helpWindow = document.getElementById('help-window');
  if (helpWindow) setHelpWindowOpen(false); // the two open in the same place
  var current = menuEl.querySelector('.mode-option-current') || menuEl.querySelector('.mode-option');
  if (current) { try { current.focus(); } catch (e) {} }
}

function closeModeMenu(returnFocus) {
  var menuEl = document.getElementById('mode-menu');
  var button = document.getElementById('mode-button');
  if (!menuEl || menuEl.style.display === 'none') return;
  menuEl.style.display = 'none';
  if (button) {
    button.setAttribute('aria-expanded', 'false');
    if (returnFocus) { try { button.focus(); } catch (e) {} }
  }
}

function setupModeMenu() {
  var menuEl = document.getElementById('mode-menu');
  var button = document.getElementById('mode-button');
  var select = document.getElementById('mode-selector');
  if (!menuEl || !button || !select) return;
  var options = menuEl.querySelectorAll('.mode-option');

  button.addEventListener('click', function(e) {
    e.stopPropagation();
    if (isModeMenuOpen()) {
      closeModeMenu(false);
    } else {
      openModeMenu();
    }
  });
  button.addEventListener('keydown', function(e) {
    var key = e.keyCode || e.which;
    if (key === 38 || key === 40) { // Arrow up / down opens it, as a menu button does
      e.preventDefault();
      openModeMenu();
    }
  });

  for (var i = 0; i < options.length; i++) {
    (function(option, index) {
      option.addEventListener('click', function(e) {
        e.stopPropagation();
        var mode = option.getAttribute('data-mode');
        closeModeMenu(true);
        if (select.value !== mode) {
          select.value = mode;
          triggerEvent(select, 'change');
        }
      });
      option.addEventListener('keydown', function(e) {
        var key = e.keyCode || e.which;
        if (key === 40 || key === 38) { // Arrow down / up moves through the rows
          e.preventDefault();
          var next = options[(index + (key === 40 ? 1 : options.length - 1)) % options.length];
          try { next.focus(); } catch (err) {}
        } else if (key === 27) { // Escape
          e.preventDefault();
          e.stopPropagation();
          closeModeMenu(true);
        } else if (key === 9) { // Tab leaves the menu, so it closes
          closeModeMenu(false);
        }
      });
    })(options[i], i);
  }

  document.addEventListener('click', function(e) {
    if (isModeMenuOpen() && !closestParent(e.target, '#mode-menu')) {
      closeModeMenu(false);
    }
  });

  // From here the menu is the tab; the stylesheet hides the <select>.
  addClass(document.body, 'has-mode-menu');
}

function updateHelpForMode(mode) {
  var helpWindow = document.getElementById('help-window');
  if (!helpWindow) return;
  var items = helpWindow.querySelectorAll('[data-help-mode]');
  for (var i = 0; i < items.length; i++) {
    if (items[i].getAttribute('data-help-mode') === mode) {
      addClass(items[i], 'help-mode-active');
    } else {
      removeClass(items[i], 'help-mode-active');
    }
  }
}

// ✅ The button's static aria-label/tooltip described Manual Cycle only, so
// screen readers announced "Complete all tasks" even when it clears in To-Do
var COMPLETE_BUTTON_DESCRIPTIONS = {
  'manual-cycle': {
    label: 'Complete all tasks, then start a new cycle',
    tooltip: 'Checks every task; press again to reset the list and count a cycle',
    readyTooltip: 'Resets the list and counts a cycle'
  },
  'todo-mode': {
    label: 'Clear completed tasks',
    tooltip: 'Removes checked tasks from the list'
  }
};

var _cycleButtonWasReady = null; // null until the list has been looked at once
var _cyclePulseArmed = false;    // not while the page is setting itself up

// The pulse answers something the person did: it is armed by their first
// press, touch or key, so a list that was already finished when the page
// opened (or while the mode and tasks are still being restored) stays still.
function armCyclePulse() {
  _cyclePulseArmed = true;
}
document.addEventListener('mousedown', armCyclePulse);
document.addEventListener('touchstart', armCyclePulse);
document.addEventListener('keydown', armCyclePulse);
var _cyclePulseTimer = null;
var _cycleSpinTimer = null;

function pulseCycleButton() {
  if (!completeAllButton || !_cyclePulseArmed) return;
  removeClass(completeAllButton, 'ready-pulse');
  completeAllButton.offsetHeight; // restart it if it is already playing
  addClass(completeAllButton, 'ready-pulse');
  if (_cyclePulseTimer) clearTimeout(_cyclePulseTimer);
  _cyclePulseTimer = setTimeout(function() {
    removeClass(completeAllButton, 'ready-pulse');
  }, 1500); // three pulses in the stylesheet
}

// The arrow keeps showing, and turning, for the moment after the press: by
// then the list has reset and the button would otherwise be back to its tick.
function spinCycleButton() {
  if (!completeAllButton) return;
  removeClass(completeAllButton, 'ready-pulse');
  removeClass(completeAllButton, 'cycle-spin');
  completeAllButton.offsetHeight;
  addClass(completeAllButton, 'cycle-spin');
  if (_cycleSpinTimer) clearTimeout(_cycleSpinTimer);
  _cycleSpinTimer = setTimeout(function() {
    removeClass(completeAllButton, 'cycle-spin');
  }, 700); // just past the turn in the stylesheet
}

// Auto Cycle has no button to press: the cycle arrow on the mode tab goes
// round once when the list resets by itself, as Start New Cycle's does.
var _modeIconSpinTimer = null;

function spinModeIcon() {
  var icon = document.getElementById('mode-button-icon');
  if (!icon) return;
  removeClass(icon, 'cycle-spin');
  icon.offsetHeight; // so the turn starts again if one was still going
  addClass(icon, 'cycle-spin');
  if (_modeIconSpinTimer) clearTimeout(_modeIconSpinTimer);
  _modeIconSpinTimer = setTimeout(function() {
    removeClass(icon, 'cycle-spin');
  }, 700); // just past the turn in the stylesheet
}

function updateCompleteAllButtonText() {
  if (!completeAllButton || !taskList) return;
  
  var mode = getCurrentCycleMode();
  
  // ✅ Hide button completely in auto-cycle mode
  if (mode === 'auto' || mode === 'auto-cycle') {
    completeAllButton.style.display = 'none';
    removeClass(completeAllButton, 'starts-cycle');
    _cycleButtonWasReady = false;
    return;
  }
  
  var totalTasks = taskList.children.length;
  var completedTasks = 0;
  
  // Count completed tasks
  for (var i = 0; i < taskList.children.length; i++) {
    var checkbox = taskList.children[i].querySelector("input[type='checkbox']");
    if (checkbox && checkbox.checked) {
      completedTasks++;
    }
  }
  
  // ✅ Show button for manual and to-do modes
  completeAllButton.style.display = 'block';
  // To-Do mode's button removes tasks: it is not the green "cycle done" button.
  if (mode === 'todo' || mode === 'todo-mode') {
    addClass(completeAllButton, 'clears-tasks');
  } else {
    removeClass(completeAllButton, 'clears-tasks');
  }

  var description = COMPLETE_BUTTON_DESCRIPTIONS[mode === 'todo' ? 'todo-mode' : (mode === 'manual' ? 'manual-cycle' : mode)];
  if (description) {
    completeAllButton.setAttribute('aria-label', description.label);
  }
  
  // Manual Cycle with every task checked: the button is Start New Cycle. It
  // wears the cycle arrow, and pulses a few times when it becomes that, since
  // this is the one moment in Manual Cycle that waits on a press. (Not on the
  // first look at a list that was already finished.)
  var readyToCycle = (mode === 'manual' || mode === 'manual-cycle') && totalTasks > 0 && completedTasks === totalTasks;
  if (readyToCycle) {
    addClass(completeAllButton, 'starts-cycle');
    if (_cycleButtonWasReady === false) pulseCycleButton();
  } else {
    removeClass(completeAllButton, 'starts-cycle');
  }
  _cycleButtonWasReady = readyToCycle;
  // The tooltip says what this press will do: once every task is checked, the
  // Manual Cycle button is Start New Cycle, and its words change with it.
  if (description) {
    completeAllButton.title = (readyToCycle && description.readyTooltip) ? description.readyTooltip : description.tooltip;
  }

  if (totalTasks === 0) {
    completeAllButton.textContent = getEmptyButtonText(mode);
    completeAllButton.disabled = true;
  } else if (completedTasks === totalTasks) {
    completeAllButton.textContent = getCompleteButtonText(mode);
    completeAllButton.disabled = false;
  } else {
    completeAllButton.textContent = getIncompleteButtonText(mode, totalTasks - completedTasks);
    // To-Do with nothing checked: there is nothing to clear, and the button
    // says so by being off, not by a message after it is pressed.
    completeAllButton.disabled = (mode === 'todo' || mode === 'todo-mode') && completedTasks === 0;
  }
}

// ✅ UPDATED button text functions for clearer to-do mode behavior
function getEmptyButtonText(mode) {
  switch(mode) {
    case 'auto':
    case 'auto-cycle':
      return 'Complete All (Auto Reset)';
    case 'manual':
    case 'manual-cycle':
      return 'Complete All';
    case 'todo':
    case 'todo-mode':
      return 'Clear Completed';
    default:
      return 'Complete All';
  }
}

function getCompleteButtonText(mode) {
  switch(mode) {
    case 'auto':
    case 'auto-cycle':
      return 'Auto-Reset Active';
    case 'manual':
    case 'manual-cycle':
      return 'Start New Cycle';
    case 'todo':
    case 'todo-mode':
      return 'Clear Completed';
    default:
      return 'All Complete!';
  }
}

function getIncompleteButtonText(mode, remaining) {
  switch(mode) {
    case 'auto':
    case 'auto-cycle':
      return 'Complete All (' + remaining + ' left, auto-reset)';
    case 'manual':
    case 'manual-cycle':
      return 'Complete All (' + remaining + ' left)';
    case 'todo':
    case 'todo-mode':
      return 'Clear Completed (' + (taskList.children.length - remaining) + ' checked)';
    default:
      return 'Complete All (' + remaining + ' left)';
  }
}


// ✅ CORRECTED getCurrentCycleMode function:
function getCurrentCycleMode() {
  var modeSelect = document.getElementById('mode-selector') || document.getElementById('mobile-mode-selector');
  if (modeSelect) {
    return modeSelect.value;
  }
  
  // ✅ Fallback: check localStorage for saved preference
  var savedMode = safeGetItem('miniCycleLiteMode');
  return savedMode || 'auto-cycle'; // ✅ CHANGE from 'manual-cycle' to 'auto-cycle'
}



// ✅ ADD this function to trigger logo glow
function triggerLogoGlow() {
  var headerLogo = document.querySelector('.header-logo');
  
  if (headerLogo) {
    // ✅ Remove existing glow class if present
    removeClass(headerLogo, 'task-completed-glow');
    
    // ✅ Force reflow to ensure class removal takes effect
    headerLogo.offsetHeight;
    
    // ✅ Add glow class
    addClass(headerLogo, 'task-completed-glow');
    
    // ✅ Remove the class after animation completes
    setTimeout(function() {
      removeClass(headerLogo, 'task-completed-glow');
    }, 900); // the length of the glow in the stylesheet
    
  }
}





// ==========================================
// 📝 CORE TASK MANAGEMENT (Fixed)
// ==========================================

function addTask(taskText, completed, shouldSave, dueDate, highPriority, isLoading) {
  if (!taskList) {
    console.error('❌ Task list element not found');
    return;
  }

  // ✅ Validation
  if (typeof taskText !== "string" || !taskText.trim()) {
    console.warn("⚠ Cannot add empty task");
    return;
  }

  var cleanText = sanitizeInput(taskText.trim());
  if (cleanText.length > TASK_LIMIT) {
    showNotification("Task too long (max " + TASK_LIMIT + " characters)", "warning");
    return;
  }

  // ✅ Create task element FIRST
  var taskItem = document.createElement("li");
  taskItem.className = "task"; // ✅ IE-compatible
  
  var taskId = 'task-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
  taskItem.setAttribute('data-task-id', taskId); // ✅ IE-compatible

  // ✅ Checkbox
  var checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = completed || false;
  
  // ✅ IE-compatible event listener
  checkbox.addEventListener("change", function(e) {
    handleTaskCompletionChange(e);
    updateProgressBar();
    checkCompleteAllButton();
    autoSave();
  });

  // ✅ Task text
  var taskLabel = document.createElement("span");
  taskLabel.className = "task-text";
  taskLabel.textContent = cleanText;

  // ✅ Enhanced Task options with three dots menu
  var buttonContainer = document.createElement("div");
  buttonContainer.className = "task-options";

  // Options menu container
  var optionsMenu = document.createElement("div");
  optionsMenu.className = "options-menu hidden";

    // ✅ UPDATED: Add tabindex for keyboard accessibility
  // Move up button
  var moveUpBtn = document.createElement("button");
  moveUpBtn.className = "task-btn move-btn move-up-btn";
  moveUpBtn.innerHTML = LITE_ICONS.up;
  moveUpBtn.setAttribute('aria-label', 'Move up');
  moveUpBtn.title = "Move up";
  moveUpBtn.setAttribute('tabindex', '0'); // ✅ ADD THIS
  moveUpBtn.addEventListener("click", function(e) {
    e.stopPropagation();
    moveTaskUp(taskItem);
  });
  
  // Move down button  
  var moveDownBtn = document.createElement("button");
  moveDownBtn.className = "task-btn move-btn move-down-btn";
  moveDownBtn.innerHTML = LITE_ICONS.down;
  moveDownBtn.setAttribute('aria-label', 'Move down');
  moveDownBtn.title = "Move down";
  moveDownBtn.setAttribute('tabindex', '0'); // ✅ ADD THIS
  moveDownBtn.addEventListener("click", function(e) {
    e.stopPropagation();
    moveTaskDown(taskItem);
  });
  
  // Priority button
  var priorityBtn = document.createElement("button");
  priorityBtn.className = "task-btn priority-btn";
  priorityBtn.innerHTML = LITE_ICONS.flag;
  priorityBtn.title = "Toggle high priority";
  priorityBtn.setAttribute('aria-label', 'Toggle high priority');
  priorityBtn.setAttribute('tabindex', '0'); // ✅ ADD THIS
  priorityBtn.addEventListener("click", function(e) {
    e.stopPropagation();
    toggleTaskPriority(taskItem);
  });
  
  // Edit button
  var editBtn = document.createElement("button");
  editBtn.className = "task-btn edit-btn";
  editBtn.innerHTML = LITE_ICONS.edit;
  editBtn.setAttribute('aria-label', 'Edit task');
  editBtn.title = "Edit task";
  editBtn.setAttribute('tabindex', '0'); // ✅ ADD THIS
  editBtn.addEventListener("click", function(e) {
    e.stopPropagation();
    editTask(taskItem);
    hideTaskOptions(taskItem);
  });
  
  // Delete button
  var deleteBtn = document.createElement("button");
  deleteBtn.className = "task-btn delete-btn";
  deleteBtn.innerHTML = LITE_ICONS.trash;
  deleteBtn.setAttribute('aria-label', 'Delete task');
  deleteBtn.title = "Delete task";
  deleteBtn.setAttribute('tabindex', '0'); // ✅ ADD THIS
  deleteBtn.addEventListener("click", function(e) {
    e.stopPropagation();
    deleteTask(taskItem);
  });
  
  // Three dots trigger
  var threeDots = document.createElement("button");
  threeDots.className = "task-btn three-dots-btn";
  threeDots.innerHTML = LITE_ICONS.dots;
  threeDots.title = "Task options";
  threeDots.setAttribute('aria-label', 'Task options');
  threeDots.setAttribute('tabindex', '0'); // ✅ ADD THIS

  // Assemble options menu
  optionsMenu.appendChild(moveUpBtn);
  optionsMenu.appendChild(moveDownBtn);
  optionsMenu.appendChild(priorityBtn); 
  optionsMenu.appendChild(editBtn);
  optionsMenu.appendChild(deleteBtn);

  buttonContainer.appendChild(threeDots);
  buttonContainer.appendChild(optionsMenu);

  // ✅ Priority indicator (red exclamation mark with emoji fallback)
  var priorityIndicator = document.createElement("span");
  priorityIndicator.className = "priority-indicator";
  // Use Font Awesome with emoji fallback for older browsers
  priorityIndicator.innerHTML = '<span class="priority-mark" aria-hidden="true">!</span>';
  priorityIndicator.title = "High Priority";

  // ✅ Task content assembly
  var taskContent = document.createElement("div");
  taskContent.className = "task-content";
  taskContent.appendChild(checkbox);
  taskContent.appendChild(priorityIndicator);
  taskContent.appendChild(taskLabel);

  // The checkbox and text come first, as they do on screen, so Tab reaches a
  // task before its options. (The stylesheet places the two by `order`.)
  taskItem.appendChild(taskContent);
  taskItem.appendChild(buttonContainer);

  // ✅ MOVED: Set priority AFTER all elements are created
  if (highPriority) {
    addClass(taskItem, 'high-priority');
    addClass(priorityIndicator, 'visible');
    var priorityButton = taskItem.querySelector('.priority-btn');
    if (priorityButton) {
      priorityButton.title = "Remove high priority";
      addClass(priorityButton, 'active');
    }
  }

  addKeyboardNavigationToTaskButtons(taskItem);
  updateTaskNames(taskItem);
  syncTaskOptionsExpanded(taskItem);

  // ✅ Add to list
  taskList.appendChild(taskItem);

  // ✅ Setup enhanced interactions
  setupEnhancedTaskInteraction(taskItem);
  updateMoveButtonsVisibility();

  // ✅ Update UI
  updateProgressBar();
  checkCompleteAllButton();
  if (shouldSave !== false) autoSave();


hideEmptyState();

  return taskItem;
}



// ✅ ADD enhanced keyboard navigation for task buttons
function addKeyboardNavigationToTaskButtons(taskItem) {
  var taskButtons = taskItem.querySelectorAll('.task-btn');
  
  for (var i = 0; i < taskButtons.length; i++) {
    (function(button, index) {
      button.addEventListener('keydown', function(e) {
        var key = e.key || e.keyCode;
        
        // ✅ Enter and Space activate button
        if (key === 'Enter' || key === ' ' || key === 13 || key === 32) {
          e.preventDefault();
          button.click();
          return;
        }
        
        // ✅ Arrow keys for smooth navigation between buttons
        if (key === 'ArrowRight' || key === 39) {
          e.preventDefault();
          var nextButton = taskButtons[index + 1];
          if (nextButton) {
            nextButton.focus();
          }
        } else if (key === 'ArrowLeft' || key === 37) {
          e.preventDefault();
          var prevButton = taskButtons[index - 1];
          if (prevButton) {
            prevButton.focus();
          }
        }
        
        // ✅ Escape closes the options menu
        else if (key === 'Escape' || key === 27) {
          e.preventDefault();
          hideTaskOptions(taskItem);
          // Focus back to three dots button
          var threeDotsBtn = taskItem.querySelector('.three-dots-btn');
          if (threeDotsBtn) {
            threeDotsBtn.focus();
          }
        }
      });
    })(taskButtons[i], i);
  }
}






// ✅ Replace your setupTaskInteraction function with this enhanced version:

function setupEnhancedTaskInteraction(taskItem) {
  if (!taskItem) return;
  
  var threeDots = taskItem.querySelector(".three-dots-btn");
  var optionsMenu = taskItem.querySelector(".options-menu");
  
  // Three dots click handler
  if (threeDots) {
    threeDots.addEventListener("click", function(e) {
      e.stopPropagation();
      e.preventDefault();
      
      // Hide all other open menus first
      hideAllTaskOptions();
      
      // Toggle this menu
      if (optionsMenu) {
        toggleClass(optionsMenu, 'hidden');
        updateMoveButtonsVisibility();
        syncTaskOptionsExpanded(taskItem);
      }
    });
  }

  // ✅ FIXED: Use a single unified event handler that works for both touch and mouse
  var isTouch = false;
  var touchStartTime = 0;
  
  // ✅ Detect if this is a touch device
  var rowTouchX = 0;
  var rowTouchY = 0;

taskItem.addEventListener("touchstart", function(e) {
  if (closestParent(e.target, ".task-options")) return;
  isTouch = true;
  touchStartTime = Date.now();
  if (e.touches && e.touches.length > 0) {
    rowTouchX = e.touches[0].clientX;
    rowTouchY = e.touches[0].clientY;
  }
}, false); // ✅ Change from { passive: true } to false

  taskItem.addEventListener("touchend", function(e) {
    // Don't interfere with three dots menu
    if (closestParent(e.target, ".task-options")) return;

    var touchDuration = Date.now() - touchStartTime;

    // ✅ A finger that moved was swiping between views or scrolling the
    // list, not tapping — a quick flick across a row used to toggle it
    var touch = e.changedTouches && e.changedTouches[0];
    if (touch && (Math.abs(touch.clientX - rowTouchX) > TAP_MOVE_TOLERANCE ||
                  Math.abs(touch.clientY - rowTouchY) > TAP_MOVE_TOLERANCE)) {
      return;
    }
    
    // ✅ Only handle tap if it's a short touch (not a long press)
    if (touchDuration < 300) {
      handleTaskToggle(e, taskItem);
    }
  });

  // ✅ Mouse click handler - only fires if touch didn't handle it
  taskItem.addEventListener("click", function(e) {
    // Don't interfere with three dots menu or checkbox
    if (closestParent(e.target, ".task-options") || e.target.type === "checkbox") return;
    
    // ✅ Only handle click if this wasn't a touch interaction
    if (!isTouch) {
      handleTaskToggle(e, taskItem);
    }
    
    // ✅ Reset touch flag after a short delay
    setTimeout(function() {
      isTouch = false;
    }, 100);
  });

  attachTaskDrag(taskItem); // ✅ Drag-and-drop reordering
}

// ✅ NEW: Unified function to handle task completion toggle
function handleTaskToggle(e, taskItem) {
  // ✅ Don't toggle if user clicked directly on the checkbox
  if (e.target.type === "checkbox") return;
  
  var checkbox = taskItem.querySelector("input[type='checkbox']");
  if (checkbox) {
    checkbox.checked = !checkbox.checked;
    triggerEvent(checkbox, "change");
  }
}

// ✅ IE-compatible event triggering
function triggerEvent(element, eventType) {
  if (document.createEvent) {
    var event = document.createEvent('Event');
    event.initEvent(eventType, true, true);
    element.dispatchEvent(event);
  } else if (element.fireEvent) {
    // IE8 and below
    element.fireEvent('on' + eventType);
  }
}

// ✅ Add these new functions for moving tasks:

function moveTaskUp(taskItem) {
  if (!taskItem || !taskList) return;
  
  var previousSibling = taskItem.previousElementSibling;
  if (previousSibling) {
    saveUndoState('move');
    taskList.insertBefore(taskItem, previousSibling);
    autoSave();
    updateMoveButtonsVisibility();
  }
}

function moveTaskDown(taskItem) {
  if (!taskItem || !taskList) return;
  
  var nextSibling = taskItem.nextElementSibling;
  if (nextSibling) {
    saveUndoState('move');
    taskList.insertBefore(nextSibling, taskItem);
    autoSave();
    updateMoveButtonsVisibility();
  }
}

function updateMoveButtonsVisibility() {
  if (!taskList) return;
  
  var taskItems = taskList.children;
  var totalTasks = taskItems.length;
  
  // Hide move buttons if only one task
  if (totalTasks <= 1) {
    var allMoveButtons = taskList.querySelectorAll('.move-btn');
    for (var i = 0; i < allMoveButtons.length; i++) {
      allMoveButtons[i].style.display = 'none';
    }
    return;
  }
  
  // Show move buttons and update visibility
  for (var i = 0; i < taskItems.length; i++) {
    var taskItem = taskItems[i];
    var moveUpBtn = taskItem.querySelector('.move-up-btn');
    var moveDownBtn = taskItem.querySelector('.move-down-btn');
    
    if (moveUpBtn && moveDownBtn) {
      // Show both buttons first
      moveUpBtn.style.display = 'inline-block';
      moveDownBtn.style.display = 'inline-block';
      
      // Hide up button for first task
      if (i === 0) {
        moveUpBtn.style.display = 'none';
      }
      
      // Hide down button for last task
      if (i === taskItems.length - 1) {
        moveDownBtn.style.display = 'none';
      }
    }
  }
}

// ✅ ADD this priority toggle function
function toggleTaskPriority(taskItem) {
  if (!taskItem) {
    console.error('❌ No task item provided to toggleTaskPriority');
    return;
  }

  var isHighPriority = hasClass(taskItem, 'high-priority');

  // ✅ Save undo state before changing priority
  saveUndoState(isHighPriority ? 'removePriority' : 'setPriority');

  var priorityBtn = taskItem.querySelector('.priority-btn');
  var priorityIndicator = taskItem.querySelector('.priority-indicator');

  if (isHighPriority) {
    // ✅ Remove high priority
    removeClass(taskItem, 'high-priority');
    if (priorityIndicator) {
      removeClass(priorityIndicator, 'visible');
    }
    if (priorityBtn) {
      priorityBtn.title = "Mark as high priority";
      removeClass(priorityBtn, 'active');
    }
  } else {
    // ✅ Add high priority
    addClass(taskItem, 'high-priority');
    if (priorityIndicator) {
      addClass(priorityIndicator, 'visible');
    }
    if (priorityBtn) {
      priorityBtn.title = "Remove high priority";
      addClass(priorityBtn, 'active');
    }
  }
  updateTaskNames(taskItem);

  // ✅ Save changes
  autoSave();
}


function hideTaskOptions(taskItem) {
  var optionsMenu = taskItem.querySelector('.options-menu');
  if (optionsMenu) {
    addClass(optionsMenu, 'hidden');
  }
  syncTaskOptionsExpanded(taskItem);
}

function hideAllTaskOptions() {
  var allOptionsMenus = document.querySelectorAll('.options-menu');
  for (var i = 0; i < allOptionsMenus.length; i++) {
    addClass(allOptionsMenus[i], 'hidden');
    if (allOptionsMenus[i].parentNode && allOptionsMenus[i].parentNode.parentNode) {
      syncTaskOptionsExpanded(allOptionsMenus[i].parentNode.parentNode);
    }
  }
}

// ==========================================
// 💾 ENHANCED DATA MANAGEMENT
// ==========================================

function autoSave() {
  if (!taskList || !deviceCapabilities.supportsLocalStorage) {
    console.warn('⚠ Cannot save - localStorage not supported');
    return;
  }

  try {
    var tasks = [];
    var taskElements = taskList.children;
    
    for (var i = 0; i < taskElements.length; i++) {
      var taskElement = taskElements[i];
      var taskText = taskElement.querySelector(".task-text");
      var checkbox = taskElement.querySelector("input[type='checkbox']");
      
      if (taskText && checkbox) {
        tasks.push({
          id: taskElement.getAttribute('data-task-id') || ('task-' + i),
          text: taskText.textContent,
          completed: checkbox.checked,
          highPriority: hasClass(taskElement, 'high-priority')
        });
      }
    }

    var titleElement = document.getElementById("mini-cycle-title");
    var miniCycleData = {
      title: (titleElement ? titleElement.textContent : null) || "My Tasks",
      tasks: tasks,
      autoReset: true,
      cycleCount: parseInt(safeGetItem("miniCycleLiteCount"), 10) || 0,
      lastSaved: new Date().getTime()
    };

    // A refused write is reported like any other failure to save.
    var json = JSON.stringify(miniCycleData);
    if (!safeSetItem("miniCycleLite", json)) {
      throw new Error('Storage refused the write');
    }
    _lastListData = json;
    
  } catch (error) {
    console.error('❌ Error saving data:', error);
    showNotification("Failed to save data", "error");
  }
}

// ─── The same list open in two tabs ──────────────────────────────────────────
// Each tab draws the list from storage once and saves the whole list on every
// change, so two tabs overwrote each other: check step one in the first, step
// two in the second, and only step two was saved. A tab now takes in what
// another tab saved, as it is saved, so it never saves over it.
//
// The browser tells every OTHER tab when storage changes (the `storage`
// event). A tab that was in the background also looks again when it is shown.
var _lastListData = null; // the list as this tab last read or wrote it
var _otherTabTimer = null;

// Not while something is half done here: a window is open, a task is being
// dragged, or the routine's name is being typed.
function isBusyForOtherTab() {
  var dialogs = document.querySelectorAll('.add-task-modal, .feedback-modal');
  for (var i = 0; i < dialogs.length; i++) {
    if (dialogs[i].style.display && dialogs[i].style.display !== 'none') return true;
  }
  if (_taskDrag) return true;
  return document.activeElement === document.getElementById('mini-cycle-title');
}

function takeOtherTabsList() {
  _otherTabTimer = null;
  var stored = safeGetItem('miniCycleLite');
  if (stored === null || stored === _lastListData) return;
  if (isBusyForOtherTab()) {
    _otherTabTimer = setTimeout(takeOtherTabsList, 400); // as soon as this tab is free
    return;
  }
  cancelPendingAutoReset();
  loadMiniCycle();
  // This tab's undo steps describe a list that is no longer the saved one.
  undoStack = [];
  redoStack = [];
  updateUndoRedoButtons();
  updateStats();
  updateCyclesCompleted();
  updateCompleteAllButtonText();
}

// A window that was open here while another tab saved is about to save its
// own change. Take the other tab's list FIRST, so the change lands on the
// current list and nothing of the other tab's is lost. Returns true if the
// list was replaced (rows held from before are no longer in the page).
function takeOtherTabsListNow() {
  var stored = safeGetItem('miniCycleLite');
  if (stored === null || stored === _lastListData) return false;
  if (_otherTabTimer) { clearTimeout(_otherTabTimer); _otherTabTimer = null; }
  cancelPendingAutoReset();
  loadMiniCycle();
  undoStack = [];
  redoStack = [];
  updateUndoRedoButtons();
  updateStats();
  updateCyclesCompleted();
  updateCompleteAllButtonText();
  return true;
}

// Where a row was, and what it said: enough to find the same task again in a
// list that has just been redrawn. Null if it is no longer there.
function describeTaskRow(taskItem) {
  var text = taskItem ? taskItem.querySelector('.task-text') : null;
  return {
    index: taskItem && taskList ? Array.prototype.indexOf.call(taskList.children, taskItem) : -1,
    text: text ? text.textContent : ''
  };
}

function findTaskRowAgain(was) {
  if (!taskList) return null;
  var rows = taskList.children;
  var at = rows[was.index];
  var atText = at ? at.querySelector('.task-text') : null;
  if (atText && atText.textContent === was.text) return at;
  for (var i = 0; i < rows.length; i++) {
    var text = rows[i].querySelector('.task-text');
    if (text && text.textContent === was.text) return rows[i];
  }
  return null;
}

function scheduleOtherTabCheck() {
  if (!_otherTabTimer) _otherTabTimer = setTimeout(takeOtherTabsList, 0);
}

window.addEventListener('storage', function(e) {
  if (!e || !e.key) return;
  if (e.key === 'miniCycleLite') {
    scheduleOtherTabCheck();
  } else if (e.key === 'miniCycleLiteCycles' || e.key === 'miniCycleLiteToDoDeleted' ||
             e.key === 'miniCycleLiteLifetimeCompleted') {
    // The other tab finished a cycle or cleared tasks: show its numbers.
    updateStats();
    updateCyclesCompleted();
  }
});
// A background tab can be told late: look again when it is shown or focused.
window.addEventListener('focus', scheduleOtherTabCheck);
document.addEventListener('visibilitychange', function() {
  if (!document.hidden) scheduleOtherTabCheck();
});

function loadMiniCycle() {
  if (!deviceCapabilities.supportsLocalStorage) {
    console.warn('⚠ localStorage not supported');
    return;
  }

  var savedData = safeGetItem("miniCycleLite");
  _lastListData = savedData;
  
  if (!savedData) {
    return;
  }

  try {
    var data = JSON.parse(savedData);
    
    // Set title
    var titleElement = document.getElementById("mini-cycle-title");
    if (titleElement && data.title) {
      titleElement.textContent = data.title;
    }
    syncTitleTip();

    // Clear current tasks
    if (taskList) {
      taskList.innerHTML = "";
    }

    // Load tasks
    if (data.tasks && Array.isArray(data.tasks)) {
      for (var i = 0; i < data.tasks.length; i++) {
        var task = data.tasks[i];
        if (task.text) {
          // ✅ FIXED: Pass all task properties including highPriority
          addTask(
            task.text, 
            task.completed, 
            false, // Don't save during load
            null, // No due date in lite
            task.highPriority || false, // ✅ Pass highPriority state
            true // Is loading
          );
        }
      }
    }

    
  } catch (error) {
    console.error('❌ Error loading data:', error);
    showNotification("Error loading saved data", "error");
  }


    // Show empty state if no tasks were loaded
  setTimeout(function() {
    if (!taskList || taskList.children.length === 0) {
      showEmptyState();
    }
  }, 500);

  updateProgressBar();
  checkCompleteAllButton();
}
// ==========================================
// 📊 FIXED STATS SYSTEM - CORRECTED VERSION
// ==========================================

// ✅ SINGLE, COMPREHENSIVE setupStatsUpdating function
function setupStatsUpdating() {
  // ✅ Use MutationObserver if available, fallback to event listeners + polling
  if (deviceCapabilities.supportsMutationObserver && taskList) {
    try {
      var observer = new MutationObserver(function(mutations) {
        setTimeout(updateStats, 50);
      });
      
      observer.observe(taskList, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['checked']
      });
      
    } catch (error) {
      console.warn('⚠ MutationObserver failed, using fallback methods');
      setupEventBasedStatsUpdate();
    }
  } else {
    setupEventBasedStatsUpdate();
  }
  
  // ✅ Also monitor checkbox changes directly
  if (taskList) {
    taskList.addEventListener('change', function(e) {
      if (e.target.type === 'checkbox') {
        setTimeout(updateStats, 100);
      }
    });
  }
  
  // ✅ Initial stats update
  setTimeout(updateStats, 500);
  
}

function setupEventBasedStatsUpdate() {
  // ✅ Enhanced fallback for older browsers
  var lastTaskCount = 0;
  var lastCompletedCount = 0;
  
  setInterval(function() {
    try {
    if (!taskList) return;

    var currentTaskCount = taskList.children.length;
    var currentCompletedCount = 0;

    for (var i = 0; i < taskList.children.length; i++) {
      var checkbox = taskList.children[i].querySelector("input[type='checkbox']");
      if (checkbox && checkbox.checked) {
        currentCompletedCount++;
      }
    }
    
    // Only update if something changed
    if (currentTaskCount !== lastTaskCount || currentCompletedCount !== lastCompletedCount) {
      updateStats();
      lastTaskCount = currentTaskCount;
      lastCompletedCount = currentCompletedCount;
    }
    } catch (err) {
      console.warn('⚠️ Stats update error:', err);
    }
  }, 1000);
}

// ✅ CORRECTED updateStats function
function updateStats() {
  if (!taskList) {
    console.warn('⚠️ Cannot update stats - taskList not found');
    return;
  }

  var stats = calculateTaskStats();

  // (The Stats page no longer has rows for total, completed and completion
  // rate: the routine block shows "2 of 4 tasks complete" instead. Filling
  // them in here warned three times on every update, and Chrome lists an
  // extension's warnings on its Errors page.)

  // ✅ Update tasks cleared in To-Do mode
  updateStatElement('todo-deleted-tasks', getToDoDeletedTasks());

  // ✅ Update progress badges
  updateProgressBadges(stats);

  // ✅ Update cleared badges (To-Do mode)
  updateClearedBadges();

  // ✅ Update cycles completed
  updateCyclesCompleted(stats);

}

// ✅ CORRECTED updateStatElement with IE compatibility
function updateStatElement(elementId, value) {
  var element = document.getElementById(elementId);
  if (element) {
    // ✅ Add animation class for value changes (IE-compatible)
    if (element.textContent !== value.toString()) {
      addClass(element, 'stat-updating'); // Use IE-compatible helper
      setTimeout(function() {
        removeClass(element, 'stat-updating'); // Use IE-compatible helper
      }, 300);
    }
    
    element.textContent = value;
    element.setAttribute('aria-live', 'polite');
  } else {
    console.warn('⚠️ Stat element not found:', elementId);
  }
}

// ─── Badges ──────────────────────────────────────────────────────────────────
// Badges are not a fixed set. A row (cycles completed, tasks cleared) always
// shows four: the first four to begin with, and once three are earned it
// moves on so that its last medal is the next to earn. There is always a
// badge to work towards. Every earned badge is in the dialog.
//
// The milestones follow one rule: 1, then 10, 25, 50 and the same three steps
// ten times larger each time, up to a million.
var BADGE_LIMIT = 1000000;
var BADGE_MILESTONES = (function() {
  var list = [1];
  for (var base = 10; base <= BADGE_LIMIT; base *= 10) {
    list.push(base);
    if (base * 2.5 <= BADGE_LIMIT) list.push(base * 2.5);
    if (base * 5 <= BADGE_LIMIT) list.push(base * 5);
  }
  return list;
}());
var BADGE_ROW_SIZE = 4;

// 1000 -> "1,000"
function withCommas(n) {
  var text = String(n);
  var out = '';
  while (text.length > 3) {
    out = ',' + text.substring(text.length - 3) + out;
    text = text.substring(0, text.length - 3);
  }
  return text + out;
}

// The number inside a medal: 250 -> "250", 2500 -> "2.5k", 1000000 -> "1M".
function badgeNumber(milestone) {
  if (milestone >= 1000000) return (milestone / 1000000) + 'M';
  return milestone >= 1000 ? (milestone / 1000) + 'k' : String(milestone);
}

// The words under a medal: "1 cycle", "1,000 cycles", "25 cleared".
function badgeCaption(kind, milestone) {
  if (kind === 'cleared') return withCommas(milestone) + ' cleared';
  return withCommas(milestone) + ' cycle' + (milestone === 1 ? '' : 's');
}

function countEarnedBadges(count) {
  var earned = 0;
  for (var i = 0; i < BADGE_MILESTONES.length; i++) {
    if (count >= BADGE_MILESTONES[i]) earned++;
  }
  return earned;
}

// Which milestones a row shows, as [first, last] positions in the list. Always
// four: the first four to begin with; once three are earned the row moves on
// one at a time, so its last medal is the next to earn. With every badge
// earned it is the last four.
function getBadgeRowRange(count) {
  var first = countEarnedBadges(count) - (BADGE_ROW_SIZE - 1);
  var lastStart = BADGE_MILESTONES.length - BADGE_ROW_SIZE;
  if (first > lastStart) first = lastStart;
  if (first < 0) first = 0;
  return [first, first + BADGE_ROW_SIZE - 1];
}

// One medal with its caption. `attribute`, when given, is the data attribute
// the update functions find a row's medals by; the dialog's medals have none
// and are drawn in their final state.
function makeBadgeItem(kind, milestone, count, attribute) {
  var item = document.createElement('div');
  item.className = 'badge-item';
  item.setAttribute('role', 'listitem');

  var badge = document.createElement('div');
  var earned = count >= milestone;
  badge.className = 'badge' + (kind === 'cleared' ? ' cleared-badge' : '') +
    (milestone >= 1000 ? ' badge-small-number' : '') +
    (attribute ? '' : (earned ? ' unlocked' : ' locked'));
  if (attribute) badge.setAttribute(attribute, String(milestone));
  badge.setAttribute('role', 'img');
  badge.setAttribute('aria-label', badgeCaption(kind, milestone) + (earned ? ', earned' : ', not earned yet'));
  badge.appendChild(document.createTextNode(badgeNumber(milestone)));

  var caption = document.createElement('div');
  caption.className = 'badge-label';
  caption.setAttribute('aria-hidden', 'true');
  caption.appendChild(document.createTextNode(badgeCaption(kind, milestone)));

  item.appendChild(badge);
  item.appendChild(caption);
  return item;
}

// Draw a row's medals. Redrawn only when the set changes, so a medal that is
// mid-celebration is not replaced under its own animation.
function renderBadgeRow(kind, count) {
  var row = document.getElementById(kind === 'cleared' ? 'cleared-badges' : 'cycle-badges');
  if (!row) return;
  var range = getBadgeRowRange(count);
  var shown = range[0] + '-' + range[1];
  if (row.getAttribute('data-shown') === shown && row.firstChild) return;
  while (row.firstChild) row.removeChild(row.firstChild);
  var attribute = kind === 'cleared' ? 'data-cleared-milestone' : 'data-milestone';
  for (var i = range[0]; i <= range[1]; i++) {
    row.appendChild(makeBadgeItem(kind, BADGE_MILESTONES[i], count, attribute));
  }
  row.setAttribute('data-shown', shown);
}

// The View all earned badges button carries the number earned across both
// rows, and is not shown until there is one.
function updateSeeAllBadges() {
  var button = document.getElementById('see-all-badges');
  if (!button) return;
  var earned = countEarnedBadges(getCyclesCompletedFromStorage()) + countEarnedBadges(getToDoDeletedTasks());
  button.innerHTML = '';
  button.appendChild(document.createTextNode('View all earned badges (' + earned + ')'));
  button.style.display = earned > 0 ? '' : 'none'; // nothing earned: nothing to view
  button.removeAttribute('aria-label');
  button.title = 'Shows every badge you have earned';
}

// The badges changed (one for the first cycle, and milestones past 50) after
// people had already passed them. Mark every badge already earned as
// celebrated, once, so opening the page does not announce old achievements.
function settleEarlierBadges() {
  if (safeGetItem('miniCycleLiteBadgeSet') === '2') return;
  var lists = [
    { key: 'miniCycleLite_celebratedBadges', count: getCyclesCompletedFromStorage() },
    { key: 'miniCycleLite_celebratedClearedBadges', count: getToDoDeletedTasks() }
  ];
  for (var i = 0; i < lists.length; i++) {
    var celebrated = [];
    try { celebrated = JSON.parse(safeGetItem(lists[i].key) || '[]') || []; } catch (e) { celebrated = []; }
    for (var j = 0; j < BADGE_MILESTONES.length; j++) {
      if (lists[i].count >= BADGE_MILESTONES[j] && celebrated.indexOf(BADGE_MILESTONES[j]) === -1) {
        celebrated.push(BADGE_MILESTONES[j]);
      }
    }
    safeSetItem(lists[i].key, JSON.stringify(celebrated));
  }
  safeSetItem('miniCycleLiteBadgeSet', '2');
}

var _badgesDialogPreviousFocus = null;

function openBadgesDialog() {
  var modal = document.getElementById('badges-dialog');
  if (!modal) return;
  var kinds = [
    { kind: 'cycle', list: 'all-cycle-badges', total: 'all-cycle-badges-count', next: 'next-cycle-badge', count: getCyclesCompletedFromStorage() },
    { kind: 'cleared', list: 'all-cleared-badges', total: 'all-cleared-badges-count', next: 'next-cleared-badge', count: getToDoDeletedTasks() }
  ];
  for (var i = 0; i < kinds.length; i++) {
    var list = document.getElementById(kinds[i].list);
    var total = document.getElementById(kinds[i].total);
    if (!list) continue;
    // Earned badges only: one that is not earned yet does not exist yet.
    while (list.firstChild) list.removeChild(list.firstChild);
    var earned = countEarnedBadges(kinds[i].count);
    for (var j = 0; j < earned; j++) {
      list.appendChild(makeBadgeItem(kinds[i].kind, BADGE_MILESTONES[j], kinds[i].count, null));
    }
    var next = document.getElementById(kinds[i].next);
    if (next) {
      next.textContent = earned < BADGE_MILESTONES.length ?
        (earned === 0 ? 'None yet. First badge: ' : 'Next badge: ') + badgeCaption(kinds[i].kind, BADGE_MILESTONES[earned]) :
        'Every badge earned';
    }
    if (total) total.textContent = earned > 0 ? earned + ' earned' : '';
  }
  _badgesDialogPreviousFocus = document.activeElement;
  modal.style.display = 'flex';
  document.body.style.overflow = 'hidden';
  var okBtn = document.getElementById('badges-dialog-ok');
  if (okBtn) { try { okBtn.focus(); } catch (e) {} }
}

function closeBadgesDialog() {
  var modal = document.getElementById('badges-dialog');
  if (!modal) return;
  modal.style.display = 'none';
  document.body.style.overflow = '';
  if (_badgesDialogPreviousFocus && _badgesDialogPreviousFocus.focus) {
    try { _badgesDialogPreviousFocus.focus(); } catch (e) {}
  }
  _badgesDialogPreviousFocus = null;
}

function setupBadgesDialog() {
  var modal = document.getElementById('badges-dialog');
  var opener = document.getElementById('see-all-badges');
  if (!modal || !opener) return;
  var okBtn = document.getElementById('badges-dialog-ok');
  var closeBtn = document.getElementById('close-badges-dialog');
  var overlay = modal.querySelector('.add-task-modal-overlay');

  opener.addEventListener('click', openBadgesDialog);
  if (okBtn) okBtn.addEventListener('click', closeBadgesDialog);
  if (closeBtn) closeBtn.addEventListener('click', closeBadgesDialog);
  if (overlay) overlay.addEventListener('click', closeBadgesDialog);
  modal.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' || e.keyCode === 27) {
      e.preventDefault();
      closeBadgesDialog();
      return;
    }
    // Tab stays inside: the dialog has two buttons.
    if ((e.key === 'Tab' || e.keyCode === 9) && okBtn && closeBtn) {
      e.preventDefault();
      try { (document.activeElement === okBtn ? closeBtn : okBtn).focus(); } catch (err) {}
    }
  });
}

// ✅ Helper to get/set celebrated badges from localStorage
function getCelebratedBadges() {
  try {
    var stored = safeGetItem('miniCycleLite_celebratedBadges');
    return stored ? JSON.parse(stored) : [];
  } catch (e) {
    return [];
  }
}

function setCelebratedBadge(milestone) {
  try {
    var celebrated = getCelebratedBadges();
    if (celebrated.indexOf(milestone) === -1) {
      celebrated.push(milestone);
      safeSetItem('miniCycleLite_celebratedBadges', JSON.stringify(celebrated));
    }
  } catch (e) {
    console.warn('Could not save celebrated badge:', e);
  }
}

// ✅ Helper to get/set celebrated CLEARED badges from localStorage
function getCelebratedClearedBadges() {
  try {
    var stored = safeGetItem('miniCycleLite_celebratedClearedBadges');
    return stored ? JSON.parse(stored) : [];
  } catch (e) {
    return [];
  }
}

function setCelebratedClearedBadge(milestone) {
  try {
    var celebrated = getCelebratedClearedBadges();
    if (celebrated.indexOf(milestone) === -1) {
      celebrated.push(milestone);
      safeSetItem('miniCycleLite_celebratedClearedBadges', JSON.stringify(celebrated));
    }
  } catch (e) {
    console.warn('Could not save celebrated cleared badge:', e);
  }
}

// ✅ CORRECTED updateProgressBadges function - tracks CYCLES completed, not individual tasks
function updateProgressBadges(stats) {
  renderBadgeRow('cycle', getCyclesCompletedFromStorage());
  updateSeeAllBadges();
  var badges = document.querySelectorAll('.badge[data-milestone]');

  if (badges.length === 0) {
    return;
  }

  // ✅ Get cycles completed (not individual tasks)
  var cyclesCompleted = getCyclesCompletedFromStorage();
  var celebratedBadges = getCelebratedBadges();


  for (var i = 0; i < badges.length; i++) {
    var badge = badges[i];
    var milestone = parseInt(badge.getAttribute('data-milestone'), 10);
    var alreadyCelebrated = celebratedBadges.indexOf(milestone) !== -1;

    if (cyclesCompleted >= milestone) {
      // ✅ Achievement unlocked
      removeClass(badge, 'locked');
      addClass(badge, 'unlocked');
      badge.setAttribute('aria-label', badgeCaption('cycle', milestone) + ', earned');
      badge.title = 'Achievement unlocked: ' + countOf(milestone, 'cycle') + ' completed!';

      // ✅ Only show notification if not already celebrated
      if (!alreadyCelebrated) {
        addClass(badge, 'celebrating');

        // ✅ Show celebration notification
        setTimeout(function(milestoneValue) {
          return function() {
            showNotification('Achievement unlocked: ' + countOf(milestoneValue, 'cycle') + ' completed!', 'success');
          };
        }(milestone), 300);

        // ✅ After celebration animation, mark as celebrated and save
        setTimeout(function(badgeElement, milestoneValue) {
          return function() {
            removeClass(badgeElement, 'celebrating');
            addClass(badgeElement, 'celebrated');
            setCelebratedBadge(milestoneValue);
          };
        }(badge, milestone), 1000);

      } else {
        // Already celebrated, just mark as such
        addClass(badge, 'celebrated');
      }
    } else {
      // ✅ Still locked
      removeClass(badge, 'unlocked');
      removeClass(badge, 'celebrating');
      removeClass(badge, 'celebrated');
      addClass(badge, 'locked');
      badge.setAttribute('aria-label', countOf(milestone, 'cycle') + ' milestone - ' + countOf(milestone - cyclesCompleted, 'cycle') + ' remaining');
      badge.title = 'Complete ' + countOf(milestone - cyclesCompleted, 'more cycle') + ' to unlock this achievement';
    }
  }
}

// ✅ NEW updateClearedBadges function - tracks tasks cleared in To-Do mode
function updateClearedBadges() {
  renderBadgeRow('cleared', getToDoDeletedTasks());
  updateSeeAllBadges();
  var badges = document.querySelectorAll('.badge[data-cleared-milestone]');

  if (badges.length === 0) {
    return;
  }

  // ✅ Get tasks cleared count
  var tasksCleared = getToDoDeletedTasks();
  var celebratedClearedBadges = getCelebratedClearedBadges();


  for (var i = 0; i < badges.length; i++) {
    var badge = badges[i];
    var milestone = parseInt(badge.getAttribute('data-cleared-milestone'), 10);
    var alreadyCelebrated = celebratedClearedBadges.indexOf(milestone) !== -1;

    if (tasksCleared >= milestone) {
      // ✅ Achievement unlocked
      removeClass(badge, 'locked');
      addClass(badge, 'unlocked');
      badge.setAttribute('aria-label', badgeCaption('cleared', milestone) + ', earned');
      badge.title = 'Achievement unlocked: ' + countOf(milestone, 'task') + ' cleared!';

      // ✅ Only show notification if not already celebrated
      if (!alreadyCelebrated) {
        addClass(badge, 'celebrating');

        // ✅ Show celebration notification
        setTimeout(function(milestoneValue) {
          return function() {
            showNotification('Achievement unlocked: ' + countOf(milestoneValue, 'task') + ' cleared!', 'success');
          };
        }(milestone), 300);

        // ✅ After celebration animation, mark as celebrated and save
        setTimeout(function(badgeElement, milestoneValue) {
          return function() {
            removeClass(badgeElement, 'celebrating');
            addClass(badgeElement, 'celebrated');
            setCelebratedClearedBadge(milestoneValue);
          };
        }(badge, milestone), 1000);

      } else {
        // Already celebrated, just mark as such
        addClass(badge, 'celebrated');
      }
    } else {
      // ✅ Still locked
      removeClass(badge, 'unlocked');
      removeClass(badge, 'celebrating');
      removeClass(badge, 'celebrated');
      addClass(badge, 'locked');
      badge.setAttribute('aria-label', countOf(milestone, 'task') + ' cleared milestone - ' + countOf(milestone - tasksCleared, 'task') + ' remaining');
      badge.title = 'Clear ' + countOf(milestone - tasksCleared, 'more task') + ' to unlock this achievement';
    }
  }
}

// ✅ REMOVE the lifetime task tracking functions since we don't need them anymore
// Remove: getLifetimeCompletedTasks(), incrementLifetimeCompletedTasks()
// ✅ MODIFY your handleTaskCompletionChange function to include logo glow:
function handleTaskCompletionChange(event) {
  var checkbox = event.target;

  // ✅ Save undo state (skip if bulk operation). This runs on "change", AFTER
  // the browser has toggled the box, so a plain snapshot already holds the new
  // state and undo restored it unchanged. Flip this task back to record the
  // state from before the click.
  if (!isBulkOperation) {
    var tasksBefore = getCurrentTasksState();
    var taskItem = closestParent(checkbox, '.task');
    var taskIndex = taskItem ? Array.prototype.indexOf.call(taskList.children, taskItem) : -1;
    if (taskIndex !== -1 && tasksBefore[taskIndex]) {
      tasksBefore[taskIndex].completed = !checkbox.checked;
    }
    saveUndoState(checkbox.checked ? 'complete' : 'uncomplete', tasksBefore);
  }

  // ✅ Any uncheck (direct or bulk) means the list is no longer complete:
  // a reset scheduled by the last check must not fire.
  if (checkbox && !checkbox.checked) {
    cancelPendingAutoReset();
  }

  // ✅ If task was just completed (checked), trigger logo glow
  if (checkbox && checkbox.checked) {
    triggerLogoGlow();
    prepareSound('reset'); // this tap may be the one that completes the cycle
    
    // ✅ Also increment lifetime completed tasks
    incrementLifetimeCompletedTasks(1);
  } else if (checkbox && !isBulkOperation) {
    // ✅ A direct uncheck takes back the completion it counted, so
    // check → uncheck → check counts once, not twice. Bulk unchecks
    // (Uncheck All) are skipped: those tasks really were completed.
    incrementLifetimeCompletedTasks(-1);
  }
  
  // ✅ Check if we're in auto-cycle mode and all tasks are now complete
  var cycleMode = getCurrentCycleMode();
  
  if (cycleMode === 'auto' || cycleMode === 'auto-cycle') {
    // ✅ Small delay to ensure DOM is updated
    setTimeout(function() {
      checkForAutoReset();
    }, 100);
  }
  
}


// ✅ ENHANCED incrementCycleCount to trigger badge updates
function incrementCycleCount() {
  var currentCycles = getCyclesCompletedFromStorage();
  var newCycleCount = currentCycles + 1;
  
  saveCyclesCompletedToStorage(newCycleCount);
  
  // ✅ Update badges when cycle count changes
  setTimeout(function() {
    var stats = calculateTaskStats();
    updateProgressBadges(stats);
    updateStats();
  }, 100);
  
  
  return newCycleCount;
}

// ✅ NEW function to track lifetime completed tasks across cycles
function getLifetimeCompletedTasks() {
  var lifetimeCount = safeGetItem('miniCycleLiteLifetimeCompleted');
  return lifetimeCount ? parseInt(lifetimeCount, 10) : 0;
}

// ✅ NEW function to increment lifetime completed tasks
function incrementLifetimeCompletedTasks(count) {
  if (typeof count !== 'number') count = 1;
  var newLifetime = Math.max(0, getLifetimeCompletedTasks() + count); // count may be -1 (uncheck)
  safeSetItem('miniCycleLiteLifetimeCompleted', newLifetime.toString());
  return getLifetimeCompletedTasks(); // what was kept, if the write was refused
}

// ✅ NEW function to get tasks deleted via Complete All in To-Do mode
function getToDoDeletedTasks() {
  var deletedCount = safeGetItem('miniCycleLiteToDoDeleted');
  return deletedCount ? parseInt(deletedCount, 10) : 0;
}

// ✅ NEW function to increment tasks deleted via Complete All in To-Do mode
function incrementToDoDeletedTasks(count) {
  count = count || 1;
  safeSetItem('miniCycleLiteToDoDeleted', (getToDoDeletedTasks() + count).toString());
  return getToDoDeletedTasks(); // what was kept, if the write was refused
}

// ✅ NEW function to reset all statistics
function resetAllStats() {
  // Its own undo step. Every step remembers the stats, so undoing an EARLIER
  // action used to bring them back by accident while the question said "This
  // can't be undone". It can be, on purpose.
  saveUndoState('resetStats');
  try {
    // Cycles completed, lifetime completed tasks, tasks cleared in To-Do mode,
    // and the celebrated badges (so they can be earned again).
    var resetKeys = [
      ['miniCycleLiteCycles', '0'],
      ['miniCycleLiteLifetimeCompleted', '0'],
      ['miniCycleLiteToDoDeleted', '0'],
      ['miniCycleLite_celebratedBadges', '[]'],
      ['miniCycleLite_celebratedClearedBadges', '[]']
    ];
    for (var r = 0; r < resetKeys.length; r++) {
      if (!safeSetItem(resetKeys[r][0], resetKeys[r][1])) throw new Error('Storage refused the write');
    }

    // Update the UI
    updateStats();

  } catch (e) {
    console.error('❌ Could not reset statistics:', e);
    showNotification('Failed to reset statistics', 'error');
  }
}

// ✅ ENHANCED deleteCompletedTasks to handle lifetime stats properly
function deleteCompletedTasks() {
  if (!taskList) return;

  var taskItems = Array.prototype.slice.call(taskList.children); // Convert to array
  var deletedCount = 0;

  // ✅ Remove completed tasks from DOM (lifetime stats already counted when tasks were completed)
  for (var i = 0; i < taskItems.length; i++) {
    var taskItem = taskItems[i];
    var checkbox = taskItem.querySelector("input[type='checkbox']");

    if (checkbox && checkbox.checked) {
      taskList.removeChild(taskItem);
      deletedCount++;
    }
  }


  // ✅ Track tasks deleted via Complete All in To-Do mode
  if (deletedCount > 0) {
    incrementToDoDeletedTasks(deletedCount);
    showCycleCompletionAnimation('cleared'); // a broom, where a finished cycle shows a tick
  }

  // ✅ Show empty state if all tasks were deleted
  if (taskList.children.length === 0) {
    showEmptyState();
  }

  updateProgressBar();
  checkCompleteAllButton();
  autoSave();

  return deletedCount;
}

// ✅ ADD function to manually recalculate lifetime stats (for migration or debugging)
function recalculateLifetimeStats() {
  var cyclesCompleted = getCyclesCompletedFromStorage();
  var currentCompleted = 0;
  
  // Add current session completed tasks
  if (taskList) {
    for (var i = 0; i < taskList.children.length; i++) {
      var checkbox = taskList.children[i].querySelector("input[type='checkbox']");
      if (checkbox && checkbox.checked) {
        currentCompleted++;
      }
    }
  }
  
  // Estimate based on cycles (rough calculation)
  var estimatedLifetime = Math.max(getLifetimeCompletedTasks(), cyclesCompleted * 5 + currentCompleted);
  
  safeSetItem('miniCycleLiteLifetimeCompleted', estimatedLifetime.toString());
  
  return estimatedLifetime;
}

// ✅ ENHANCED calculateTaskStats function
function calculateTaskStats() {
  if (!taskList) {
    return {
      total: 0,
      completed: 0,
      incomplete: 0,
      completionRate: 0,
      tasksCreatedToday: 0,
      tasksCompletedToday: 0
    };
  }
  
  var taskItems = taskList.children;
  var total = taskItems.length;
  var completed = 0;
  var tasksCreatedToday = 0;
  var tasksCompletedToday = 0;
  
  // ✅ Get today's date for filtering
  var today = new Date();
  var todayString = today.toDateString();
  
  for (var i = 0; i < taskItems.length; i++) {
    var taskItem = taskItems[i];
    var checkbox = taskItem.querySelector("input[type='checkbox']");
    
    if (checkbox && checkbox.checked) {
      completed++;
    }
    
    // ✅ Try to get creation date from task ID (if available)
    var taskId = taskItem.getAttribute('data-task-id');
    if (taskId) {
      var timestamp = taskId.split('-')[1];
      if (timestamp && !isNaN(timestamp)) {
        var taskDate = new Date(parseInt(timestamp));
        if (taskDate.toDateString() === todayString) {
          tasksCreatedToday++;
          if (checkbox && checkbox.checked) {
            tasksCompletedToday++;
          }
        }
      }
    }
  }
  
  var completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
  
  return {
    total: total,
    completed: completed,
    incomplete: total - completed,
    completionRate: completionRate,
    tasksCreatedToday: tasksCreatedToday,
    tasksCompletedToday: tasksCompletedToday
  };
}

// ✅ ENHANCED updateCyclesCompleted function
function updateCyclesCompleted(stats) {
  // ✅ Display only. Cycles are counted in exactly one place, incrementCycleCount(),
  // which every reset path calls. This function used to ALSO count a cycle whenever
  // it saw every task checked, so each completed cycle was counted twice
  // (measured: one auto cycle took the count from 7 to 9).
  var cycles = getCyclesCompletedFromStorage();
  updateStatElement('mini-cycle-count', cycles);
  // The Tasks header shows it too, at the end of the progress line ("12 cycles").
  updateStatElement('header-cycle-count', cycles);
  var cycleWord = document.getElementById('header-cycle-word');
  if (cycleWord) cycleWord.textContent = cycles === 1 ? 'cycle' : 'cycles';
}

// ✅ ENHANCED storage functions with better error handling
function getCyclesCompletedFromStorage() {
  if (!deviceCapabilities.supportsLocalStorage) {
    console.warn('⚠️ localStorage not supported');
    return 0;
  }
  
  var stored = safeGetItem('miniCycleLiteCycles');
  var parsed = stored ? parseInt(stored, 10) : 0;
  return isNaN(parsed) ? 0 : parsed;
}

function saveCyclesCompletedToStorage(cycles) {
  if (!deviceCapabilities.supportsLocalStorage) {
    console.warn('⚠️ localStorage not supported');
    return;
  }
  
  safeSetItem('miniCycleLiteCycles', cycles.toString());
}

// ✅ Add stats menu button functionality (unchanged but with error handling)
function setupStatsMenuButton() {
  var statsBtn = document.getElementById('show-stats');
  if (statsBtn) {
    statsBtn.addEventListener('click', function() {
      try {
        showStatsPanel();
        closeMenu();
      } catch (e) {
        console.error('⚠️ Error showing stats panel:', e);
      }
    });
  }
}

// ✅ REMOVE this duplicate function - it's redundant with the enhanced updateStatElement
/*
function updateStatsDOM(totalTasks, completedTasks, completionRate, cycleCount) {
  // This function is now handled by updateStatElement calls in updateStats()
}
*/
// ==========================================
// 🔄 ENHANCED SWIPE SUPPORT
// ==========================================

// ✅ Swipe / drag between Tasks and Stats
// SWIPE_MIN_DISTANCE: how far a finger/mouse must travel to switch views.
// TAP_MOVE_TOLERANCE: movement beyond this is a gesture, never a tap — so
// swiping or scrolling across a task row doesn't also toggle that task.
var SWIPE_MIN_DISTANCE = 40;
var TAP_MOVE_TOLERANCE = 10;
var _suppressNextClick = false;

// Controls a drag must not start on — everything else (task rows, both
// panels, the background) can start a swipe.
var SWIPE_EXCLUDED_SELECTOR =
  'button, input, textarea, select, a, [contenteditable="true"], ' +
  '.add-task-modal, .feedback-modal, .menu-container, .task-options';

function setupBasicSwipe() {
  var statsPanel = document.getElementById("stats-panel");
  var taskView = document.getElementById("task-view");

  if (!statsPanel || !taskView) {
    return;
  }

  // ✅ Read the current view from the DOM. A private flag here used to go
  // stale whenever the Tasks/Stats pill or the arrows switched views, so a
  // swipe back from Stats was ignored after using them.
  function isStatsShowing() {
    return hasClass(statsPanel, 'show');
  }

  function isExcludedStart(target) {
    return !!(target && target.nodeType === 1 && closestParent(target, SWIPE_EXCLUDED_SELECTOR));
  }

  // Returns true if the movement was a view-switching swipe.
  function handleSwipe(differenceX, differenceY) {
    // A task being dragged to a new position is never a swipe
    if (_taskDragActive) return false;

    // Must travel far enough, and more sideways than up/down (so scrolling
    // the list never switches views)
    if (Math.abs(differenceX) <= SWIPE_MIN_DISTANCE || differenceY >= Math.abs(differenceX)) {
      return false;
    }
    if (differenceX > 0 && !isStatsShowing()) {
      showStatsPanel(); // Swipe/drag left - show stats
      return true;
    }
    if (differenceX < 0 && isStatsShowing()) {
      showTaskView(); // Swipe/drag right - show tasks
      return true;
    }
    return false;
  }

  // ✅ Touch
  var touchStartX = 0;
  var touchStartY = 0;
  var touchTracking = false;

  document.addEventListener("touchstart", function(e) {
    touchTracking = false;
    if (!e.touches || e.touches.length !== 1) return;
    if (isExcludedStart(e.target)) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touchTracking = true;
  }, false);

  document.addEventListener("touchend", function(e) {
    if (!touchTracking || !e.changedTouches || e.changedTouches.length === 0) return;
    touchTracking = false;
    handleSwipe(
      touchStartX - e.changedTouches[0].clientX,
      Math.abs(touchStartY - e.changedTouches[0].clientY)
    );
  }, false);

  // ✅ Desktop mouse drag
  var mouseStartX = 0;
  var mouseStartY = 0;
  var isMouseDragging = false;

  document.addEventListener('mousedown', function(e) {
    if (e.button !== undefined && e.button !== 0) return; // Left button only
    if (isExcludedStart(e.target)) return;
    mouseStartX = e.clientX;
    mouseStartY = e.clientY;
    isMouseDragging = true;
  }, false);

  document.addEventListener('mousemove', function(e) {
    if (!isMouseDragging) return;
    // Once it's clearly a drag, stop it from selecting text along the way
    if (Math.abs(e.clientX - mouseStartX) > TAP_MOVE_TOLERANCE) {
      try {
        if (window.getSelection) window.getSelection().removeAllRanges();
      } catch (err) {}
    }
  }, false);

  document.addEventListener('mouseup', function(e) {
    if (!isMouseDragging) return;
    isMouseDragging = false;

    var differenceX = mouseStartX - e.clientX;
    var differenceY = Math.abs(mouseStartY - e.clientY);

    // A drag that started on a task row and ended on it would otherwise
    // fire that row's click and toggle the task
    if (Math.abs(differenceX) > TAP_MOVE_TOLERANCE || differenceY > TAP_MOVE_TOLERANCE) {
      _suppressNextClick = true;
      setTimeout(function() { _suppressNextClick = false; }, 0);
    }

    handleSwipe(differenceX, differenceY);
  }, false);

  // ✅ Capture phase, so it runs before the task row's own click handler
  document.addEventListener('click', function(e) {
    if (_suppressNextClick) {
      _suppressNextClick = false;
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);

  // ✅ Cancel drag if mouse leaves window
  document.addEventListener('mouseleave', function() {
    isMouseDragging = false;
  }, false);

}

// ==========================================
// ↕️ DRAG-AND-DROP TASK REORDERING
// ==========================================
// Mouse: press a task and move up/down to pick it up (sideways stays a
//        swipe to Stats).
// Touch: long-press a task to pick it up — moving before then is a scroll
//        or a swipe, and a quick tap still toggles it. While the hold is
//        being counted the row tints, so the press visibly "takes".
// The lifted row follows the pointer. The other rows make room as it passes
// their midpoints, sliding rather than jumping, and the page scrolls when the
// row is held near the top of the window or the top of the dock.
// One drop = one undo step.
var TASK_DRAG_LONG_PRESS_MS = 350; // Touch hold before a task lifts
var TASK_DRAG_HOLD_CUE_MS = 120;   // Hold before the row tints (a tap is shorter)
var TASK_DRAG_START_DISTANCE = 6;  // Mouse movement before a press becomes a drag
var TASK_DRAG_EDGE = 56;           // Auto-scroll zone at the top and above the dock (px)
var TASK_DRAG_SLIDE_MS = 160;      // How long a row takes to slide out of the way

var _taskDragActive = false;   // Read by the swipe handler
var _taskDrag = null;          // { item, startTasks, startIndex, lastY, grabOffset, height, scrollTimer }
var _taskDragPending = null;   // Mouse press waiting to become a drag
var _taskDragHoldTimer = null; // Touch long-press timer
var _taskDragHoldCueTimer = null;
var _taskDragHoldItem = null;  // Row showing the hold tint

function getTaskIndex(taskItem) {
  return Array.prototype.indexOf.call(taskList.children, taskItem);
}

// Move a row from where the list puts it, by `y` pixels. Old WebKit reads the
// -webkit- properties; everything newer reads the plain ones.
function setTaskRowShift(row, y, slide, lifted) {
  var transition = slide ? TASK_DRAG_SLIDE_MS + 'ms ease' : '';
  row.style.webkitTransition = slide ? '-webkit-transform ' + transition : 'none';
  row.style.transition = slide ? 'transform ' + transition : 'none';
  var value = (y || lifted) ? 'translate(0, ' + Math.round(y) + 'px)' + (lifted ? ' scale(1.02)' : '') : '';
  row.style.webkitTransform = value;
  row.style.transform = value;
}

function clearTaskRowShift(row) {
  row.style.webkitTransition = '';
  row.style.transition = '';
  row.style.webkitTransform = '';
  row.style.transform = '';
}

// Where the list itself puts a row, in window coordinates. offsetTop ignores
// transforms, so a row that is mid-slide still reports its real slot.
function getTaskRowSlotTop(row, listTop) {
  return listTop + row.offsetTop - taskList.offsetTop;
}

function startTaskDrag(taskItem, clientY) {
  if (!taskList || taskList.children.length < 2) return;

  var rect = taskItem.getBoundingClientRect();
  _taskDragActive = true;
  _taskDrag = {
    item: taskItem,
    startTasks: getCurrentTasksState(), // Pre-move snapshot for undo
    startIndex: getTaskIndex(taskItem),
    lastY: clientY,
    grabOffset: clientY - rect.top, // Where in the row it was grabbed
    height: rect.height,
    scrollTimer: null
  };

  clearTaskHoldCue();
  hideAllTaskOptions();
  removeClass(taskItem, 'task-dropped');
  addClass(taskItem, 'task-dragging');
  addClass(document.body, 'task-drag-active');
  setTaskRowShift(taskItem, 0, false, true);

  // ✅ Light haptic tick where supported (Android)
  try { if (navigator.vibrate) navigator.vibrate(15); } catch (e) {}

  // ✅ Keep scrolling/reordering while the pointer rests near an edge
  _taskDrag.scrollTimer = setInterval(taskDragAutoScroll, 20);
}

function moveTaskDrag(clientY) {
  if (!_taskDrag) return;
  _taskDrag.lastY = clientY;
  positionDraggedTask();
}

// Put the lifted row under the pointer, and give it the slot its middle is over.
function positionDraggedTask() {
  var drag = _taskDrag;
  var dragged = drag.item;
  var listRect = taskList.getBoundingClientRect();
  var rows = taskList.children;
  var i;

  // The row stays inside the list, however far the pointer goes.
  var wantTop = drag.lastY - drag.grabOffset;
  if (wantTop > listRect.bottom - drag.height) wantTop = listRect.bottom - drag.height;
  if (wantTop < listRect.top) wantTop = listRect.top;
  var middle = wantTop + drag.height / 2;

  // The slot. A row gives way once the lifted row covers half of it: going up,
  // when the lifted row's top edge passes that row's middle; going down, when
  // its bottom edge does. (Comparing middle with middle looks the same, but
  // the lifted row stops at the ends of the list, and from there its middle
  // can never pass the first row's: a task could not be dropped at the top.)
  var draggedIndex = Array.prototype.indexOf.call(rows, dragged);
  var before = dragged.nextSibling; // where it is now
  var moved = false;
  for (i = 0; i < draggedIndex; i++) {
    if (wantTop < getTaskRowSlotTop(rows[i], listRect.top) + rows[i].offsetHeight / 2) {
      before = rows[i];
      moved = true;
      break;
    }
  }
  if (!moved) {
    for (i = rows.length - 1; i > draggedIndex; i--) {
      if (wantTop + drag.height > getTaskRowSlotTop(rows[i], listRect.top) + rows[i].offsetHeight / 2) {
        before = rows[i].nextSibling; // after that row; null at the end of the list
        break;
      }
    }
  }

  var alreadyThere = before ? dragged.nextSibling === before : taskList.lastChild === dragged;
  if (!alreadyThere) {
    // Rows that change slot slide to it: note where each is, move the lifted
    // row, then start each moved row from where it was and let it glide home.
    var was = [];
    for (i = 0; i < rows.length; i++) was.push(rows[i].offsetTop);
    var order = Array.prototype.slice.call(rows);
    if (before) {
      taskList.insertBefore(dragged, before);
    } else {
      taskList.appendChild(dragged);
    }
    for (i = 0; i < order.length; i++) {
      if (order[i] === dragged) continue;
      var shifted = was[i] - order[i].offsetTop;
      if (shifted !== 0) {
        setTaskRowShift(order[i], shifted, false, false);
        order[i].offsetHeight; // commit the starting point before the slide
        setTaskRowShift(order[i], 0, true, false);
      }
    }
  }

  setTaskRowShift(dragged, wantTop - getTaskRowSlotTop(dragged, listRect.top), false, true);
}

// The page scrolls (the list has no scroller of its own): held near the top
// of the window it scrolls up, near the top of the dock it scrolls down.
function taskDragAutoScroll() {
  if (!_taskDrag) return;

  var dock = document.getElementById('footer-container');
  var bottom = dock ? dock.getBoundingClientRect().top : (window.innerHeight || document.documentElement.clientHeight);
  var y = _taskDrag.lastY;
  var step = 0;

  // With the header pinned, the top of the list is where the header's blue ends.
  var top = 0;
  var header = document.querySelector('.lite-top');
  if (header && window.getComputedStyle && window.getComputedStyle(header, null).position === 'fixed') {
    top = header.getBoundingClientRect().bottom - 40;
  }

  if (y < top + TASK_DRAG_EDGE) {
    step = -Math.ceil((top + TASK_DRAG_EDGE - y) / 4);
  } else if (y > bottom - TASK_DRAG_EDGE) {
    step = Math.ceil((y - (bottom - TASK_DRAG_EDGE)) / 4);
  }
  if (step === 0) return;
  if (step > 14) step = 14;
  if (step < -14) step = -14;

  var scrolledFrom = window.pageYOffset || document.documentElement.scrollTop || 0;
  window.scrollBy(0, step);
  var scrolledTo = window.pageYOffset || document.documentElement.scrollTop || 0;
  if (scrolledTo !== scrolledFrom) {
    positionDraggedTask();
  }
}

function endTaskDrag() {
  if (!_taskDrag) return;

  var drag = _taskDrag;
  var item = drag.item;
  _taskDrag = null;
  clearInterval(drag.scrollTimer);

  // The row glides into its slot and flashes once, so the eye lands on where it went.
  removeClass(item, 'task-dragging');
  removeClass(document.body, 'task-drag-active');
  addClass(item, 'task-dropped');
  setTaskRowShift(item, 0, true, false);
  setTimeout(function() {
    if (_taskDrag) return; // Another drag has started: it owns the rows now
    var rows = taskList ? taskList.children : [];
    for (var i = 0; i < rows.length; i++) clearTaskRowShift(rows[i]);
    removeClass(item, 'task-dropped');
  }, 450);

  if (getTaskIndex(item) !== drag.startIndex) {
    saveUndoState('move', drag.startTasks);
    autoSave();
    updateMoveButtonsVisibility();
  }

  // ✅ Cleared after this event finishes bubbling, so the swipe handler's
  // own touchend/mouseup for this same gesture still sees the drag
  setTimeout(function() { _taskDragActive = false; }, 0);
}

function clearTaskHoldCue() {
  if (_taskDragHoldCueTimer) {
    clearTimeout(_taskDragHoldCueTimer);
    _taskDragHoldCueTimer = null;
  }
  if (_taskDragHoldItem) {
    removeClass(_taskDragHoldItem, 'task-holding');
    _taskDragHoldItem = null;
  }
}

function cancelTaskDragHold() {
  if (_taskDragHoldTimer) {
    clearTimeout(_taskDragHoldTimer);
    _taskDragHoldTimer = null;
  }
  clearTaskHoldCue();
}

// ✅ Per-row: touch long-press + mouse press
function attachTaskDrag(taskItem) {
  var holdX = 0;
  var holdY = 0;

  taskItem.addEventListener('touchstart', function(e) {
    if (!e.touches || e.touches.length !== 1) return;
    if (closestParent(e.target, '.task-options')) return;

    holdX = e.touches[0].clientX;
    holdY = e.touches[0].clientY;
    cancelTaskDragHold();
    // A tap is over before this fires; a hold sees the row respond.
    _taskDragHoldCueTimer = setTimeout(function() {
      _taskDragHoldCueTimer = null;
      if (taskList && taskList.children.length > 1) {
        _taskDragHoldItem = taskItem;
        addClass(taskItem, 'task-holding');
      }
    }, TASK_DRAG_HOLD_CUE_MS);
    _taskDragHoldTimer = setTimeout(function() {
      _taskDragHoldTimer = null;
      startTaskDrag(taskItem, holdY);
    }, TASK_DRAG_LONG_PRESS_MS);
  }, false);

  // Non-passive so a lifted task can stop the list from scrolling. Old
  // browsers read the object as useCapture=true, which on the row itself
  // changes nothing.
  taskItem.addEventListener('touchmove', function(e) {
    var touch = e.touches && e.touches[0];
    if (!touch) return;

    if (_taskDrag && _taskDrag.item === taskItem) {
      e.preventDefault();
      moveTaskDrag(touch.clientY);
      return;
    }

    // Moved before the long-press finished: it's a scroll or a swipe
    if (_taskDragHoldTimer &&
        (Math.abs(touch.clientX - holdX) > TAP_MOVE_TOLERANCE ||
         Math.abs(touch.clientY - holdY) > TAP_MOVE_TOLERANCE)) {
      cancelTaskDragHold();
    }
  }, { passive: false });

  var endTouch = function() {
    cancelTaskDragHold();
    if (_taskDrag && _taskDrag.item === taskItem) endTaskDrag();
  };
  taskItem.addEventListener('touchend', endTouch, false);
  taskItem.addEventListener('touchcancel', endTouch, false);

  // ✅ No long-press menu/callout while holding or dragging a task
  taskItem.addEventListener('contextmenu', function(e) {
    if (_taskDrag || _taskDragHoldTimer) e.preventDefault();
  }, false);

  taskItem.addEventListener('mousedown', function(e) {
    if (e.button !== undefined && e.button !== 0) return;
    if (closestParent(e.target, '.task-options')) return;
    _taskDragPending = { item: taskItem, x: e.clientX, y: e.clientY };
  }, false);
}

// ✅ Once: document-level mouse tracking (the pointer leaves the row while dragging)
function setupTaskDragAndDrop() {
  document.addEventListener('mousemove', function(e) {
    if (_taskDrag) {
      e.preventDefault();
      moveTaskDrag(e.clientY);
      return;
    }
    if (!_taskDragPending) return;

    var dx = Math.abs(e.clientX - _taskDragPending.x);
    var dy = Math.abs(e.clientY - _taskDragPending.y);
    if (dy > TASK_DRAG_START_DISTANCE && dy > dx) {
      var item = _taskDragPending.item;
      var pressedAt = _taskDragPending.y;
      _taskDragPending = null;
      // Lift from where the press began, so the row does not jump to the pointer.
      startTaskDrag(item, pressedAt);
      moveTaskDrag(e.clientY);
    } else if (dx > TASK_DRAG_START_DISTANCE) {
      _taskDragPending = null; // Sideways: leave it to the swipe handler
    }
  }, false);

  document.addEventListener('mouseup', function() {
    _taskDragPending = null;
    endTaskDrag();
  }, false);

  document.addEventListener('mouseleave', function() {
    _taskDragPending = null;
    endTaskDrag();
  }, false);
}

// ✅ Global showTaskView function (must be outside setupBasicSwipe)
function showTaskView() {
  var statsPanel = document.getElementById("stats-panel");
  var taskView = document.getElementById("task-view");

  if (statsPanel && taskView) {
    // ✅ IE-compatible class management
    removeClass(statsPanel, 'show');
    addClass(statsPanel, 'hide');
    removeClass(taskView, 'hide');
    addClass(taskView, 'show');
    removeClass(document.body, 'stats-view');
    syncTopSpace();

    updateNavigationState();
    forceNavigationUpdate();

  }
}

// ✅ Add these missing functions to your script

// ==========================================
// 🛡️ INPUT SANITIZATION & VALIDATION
// ==========================================

function sanitizeInput(input) {
  if (typeof input !== 'string') return '';
  
  // A task says what was typed. Quotes and angle brackets used to be removed
  // here ('Read "Dune"' was saved as 'Read Dune'), as a guard against markup.
  // They are no danger: a task's text only ever reaches the page as text
  // (textContent, setAttribute, JSON in storage), never as HTML. Keep it that
  // way: a new place that shows a task must not use innerHTML.
  return input
    .replace(/^\s+|\s+$/g, '') // Trim whitespace
    .substring(0, TASK_LIMIT); // Enforce length limit
}

// ==========================================
// 📝 MISSING TASK MANAGEMENT FUNCTIONS
// ==========================================

function deleteTask(taskItem) {
  if (!taskItem || !taskList) return;

  var taskText = taskItem.querySelector('.task-text');

  // ✅ Confirm before deleting
  showConfirmModal({
    title: 'Delete task?',
    message: taskText ? '\u201C' + taskText.textContent + '\u201D will be removed. You can undo this until you close or reload the page.' : '',
    confirmText: 'Delete',
    danger: true
  }, function() {
    // Another tab saved while the question was open: delete from its list.
    var wasRow = describeTaskRow(taskItem);
    if (takeOtherTabsListNow()) {
      taskItem = findTaskRowAgain(wasRow);
      if (!taskItem) {
        showNotification('That task was changed in another tab', 'warning');
        return;
      }
    }
    removeTaskConfirmed(taskItem);
  });
}

function removeTaskConfirmed(taskItem) {
  // ✅ The task may have gone while the confirm was open
  if (!taskItem || !taskList || !taskList.contains(taskItem)) return;

  // Save state for undo
  saveUndoState('delete');

  // Remove from DOM
  taskList.removeChild(taskItem);

  // Update UI
  updateProgressBar();
  checkCompleteAllButton();
  autoSave();

  // ✅ ADD: Show empty state if no tasks remain
  if (taskList.children.length === 0) {
    setTimeout(showEmptyState, 100); // Small delay to ensure DOM is updated
  }

}

function editTask(taskItem) {
  if (!taskItem) return;
  if (!taskItem.querySelector('.task-text')) return;
  openEditTaskModal(taskItem);
}

// ==========================================
// ❓ CONFIRM MODAL (replaces the browser confirm)
// ==========================================
// Callback-based, because a modal can't block like confirm() does:
//   showConfirmModal({ title, message, confirmText, cancelText, danger }, onConfirm)
// onConfirm runs only if the user confirms; cancel/Escape/overlay do nothing.
// danger: red confirm button, and focus starts on Cancel so a stray Enter
// can't trigger a destructive action.

var _confirmModalCallback = null;
var _confirmModalPreviousFocus = null;

// ==========================================
// 👋 NEW-LOOK NOTICE (once, for people who knew the old layout)
// ==========================================
// Someone who already had a list saved when the Dec 2026 redesign reached them
// is told, once, where the controls went. A first-time visitor is marked as
// having seen it, so adding tasks and coming back never triggers it. If the
// mark cannot be saved (storage that rejects writes), the notice is skipped:
// better never than on every visit.
var NEW_LOOK_KEY = 'miniCycleLiteSeenLook';
// One notice, once, for someone who used Lite before the Dec 2026 redesign.
// It also mentions sound. Someone who has already seen it is NOT shown another
// window for sound: it simply arrives switched off (the version stays '2').
var NEW_LOOK_VERSION = '2';

function setupNewLookNotice() {
  var modal = document.getElementById('new-look-dialog');
  if (!modal) return;
  if (safeGetItem(NEW_LOOK_KEY) === NEW_LOOK_VERSION) return;

  var hadSavedList = safeGetItem('miniCycleLite') !== null;
  if (!safeSetItem(NEW_LOOK_KEY, NEW_LOOK_VERSION) || !hadSavedList) return;

  var okBtn = document.getElementById('new-look-ok');
  var closeBtn = document.getElementById('close-new-look');
  var overlay = modal.querySelector('.add-task-modal-overlay');

  function close() {
    modal.style.display = 'none';
    document.body.style.overflow = '';
    removeClass(document.body, 'notice-open');
  }
  if (okBtn) okBtn.addEventListener('click', close);
  if (closeBtn) closeBtn.addEventListener('click', close);
  if (overlay) overlay.addEventListener('click', close);
  modal.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' || e.keyCode === 27) {
      e.preventDefault();
      close();
      return;
    }
    // Tab stays inside: the dialog has two buttons.
    if ((e.key === 'Tab' || e.keyCode === 9) && okBtn && closeBtn) {
      e.preventDefault();
      try { (document.activeElement === okBtn ? closeBtn : okBtn).focus(); } catch (err) {}
    }
  });

  // After the loader has gone (it fades at 500ms and is removed at 1s).
  setTimeout(function() {
    // Say where the sound switch is on this screen: the top row or the menu.
    var soundText = document.getElementById('new-look-sound-text');
    if (soundText) {
      soundText.textContent = 'Sound: a short sound when you finish a cycle or clear tasks. It starts off. Turn it on with ' +
        (isShown(document.getElementById('sound-toggle')) ? 'the speaker button at the top.' : 'Sound in the menu.');
    }
    // No message over this window: one landed on its Got it button.
    addClass(document.body, 'notice-open');
    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    if (okBtn) { try { okBtn.focus(); } catch (e) {} }
  }, 1200);
}

function setupConfirmModal() {
  var modal = document.getElementById('confirm-dialog');
  if (!modal) {
    return;
  }

  var overlay = modal.querySelector('.add-task-modal-overlay');
  var closeBtn = document.getElementById('close-confirm-dialog');
  var cancelBtn = document.getElementById('confirm-dialog-cancel');
  var okBtn = document.getElementById('confirm-dialog-ok');

  if (closeBtn) closeBtn.addEventListener('click', function() { closeConfirmModal(false); });
  if (cancelBtn) cancelBtn.addEventListener('click', function() { closeConfirmModal(false); });
  if (overlay) overlay.addEventListener('click', function() { closeConfirmModal(false); });
  if (okBtn) okBtn.addEventListener('click', function() { closeConfirmModal(true); });

  // ✅ Escape cancels; Tab/Shift+Tab stays inside the modal
  modal.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' || e.keyCode === 27) {
      e.preventDefault();
      closeConfirmModal(false);
      return;
    }
    if (e.key === 'Tab' || e.keyCode === 9) {
      var focusable = modal.querySelectorAll('button:not([disabled])');
      if (focusable.length === 0) return;
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
}

function showConfirmModal(options, onConfirm) {
  options = options || {};
  var modal = document.getElementById('confirm-dialog');
  var title = document.getElementById('confirm-dialog-title');
  var message = document.getElementById('confirm-dialog-message');
  var okBtn = document.getElementById('confirm-dialog-ok');
  var cancelBtn = document.getElementById('confirm-dialog-cancel');

  // ✅ Markup missing (shouldn't happen) — fall back to the browser dialog
  if (!modal || !title || !message || !okBtn || !cancelBtn) {
    var ok = false;
    try { ok = confirm((options.title ? options.title + '\n\n' : '') + (options.message || '')); } catch (e) {}
    if (ok && typeof onConfirm === 'function') onConfirm();
    return;
  }

  _confirmModalCallback = typeof onConfirm === 'function' ? onConfirm : null;
  _confirmModalPreviousFocus = document.activeElement;

  title.textContent = options.title || 'Are you sure?';
  message.textContent = options.message || '';
  message.style.display = options.message ? '' : 'none';
  okBtn.textContent = options.confirmText || 'OK';
  cancelBtn.textContent = options.cancelText || 'Cancel';
  if (options.danger) {
    addClass(okBtn, 'modal-danger-btn');
  } else {
    removeClass(okBtn, 'modal-danger-btn');
  }

  modal.style.display = 'flex';
  document.body.style.overflow = 'hidden';

  var focusTarget = options.danger ? cancelBtn : okBtn;
  setTimeout(function() {
    try { focusTarget.focus(); } catch (e) {}
  }, 50);
}

function closeConfirmModal(confirmed) {
  var modal = document.getElementById('confirm-dialog');
  if (!modal || modal.style.display === 'none') return;

  var callback = _confirmModalCallback;
  _confirmModalCallback = null;

  modal.style.display = 'none';
  // The question can be asked over the Add Tasks window, which stays open
  // on "Keep editing": the page behind stays still then.
  document.body.style.overflow = isShown(document.getElementById('add-task-modal')) ? 'hidden' : '';

  restoreFocusTo(_confirmModalPreviousFocus, document.getElementById('menu-button'));
  _confirmModalPreviousFocus = null;

  // ✅ Run after the modal is gone, so the action's own UI (notifications,
  // the empty state) isn't hidden behind it
  if (confirmed && callback) {
    callback();
  }
}

// ==========================================
// ✏️ EDIT TASK MODAL (replaces the browser prompt)
// ==========================================

var _editingTaskItem = null;
var _editTaskModalPreviousFocus = null;
var EDIT_TASK_MAX_LENGTH = 100; // Matches the input's maxlength and the Add Tasks input

function setupEditTaskModal() {
  var modal = document.getElementById('edit-task-dialog');
  if (!modal) {
    return;
  }

  var input = document.getElementById('editTaskInput');
  var overlay = modal.querySelector('.add-task-modal-overlay');
  var closeBtn = document.getElementById('close-edit-task-dialog');
  var cancelBtn = document.getElementById('cancel-edit-task');
  var saveBtn = document.getElementById('save-edit-task');

  if (closeBtn) closeBtn.addEventListener('click', function() { closeEditTaskModal(); });
  if (cancelBtn) cancelBtn.addEventListener('click', function() { closeEditTaskModal(); });
  if (overlay) overlay.addEventListener('click', function() { closeEditTaskModal(); });
  if (saveBtn) saveBtn.addEventListener('click', function() { saveEditTaskModal(); });

  if (input) {
    input.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' || e.keyCode === 13) {
        e.preventDefault();
        saveEditTaskModal();
      }
    });
    // 'input' covers typing and paste; 'keyup' covers browsers without it
    input.addEventListener('input', updateEditTaskCharCount);
    input.addEventListener('keyup', updateEditTaskCharCount);
  }

  // ✅ Escape closes; Tab/Shift+Tab stays inside the modal
  modal.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' || e.keyCode === 27) {
      e.preventDefault();
      closeEditTaskModal();
      return;
    }
    if (e.key === 'Tab' || e.keyCode === 9) {
      var focusable = modal.querySelectorAll('input:not([type="hidden"]), button:not([disabled])');
      if (focusable.length === 0) return;
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
}

function openEditTaskModal(taskItem) {
  var modal = document.getElementById('edit-task-dialog');
  var input = document.getElementById('editTaskInput');
  if (!modal || !input) return;

  _editingTaskItem = taskItem;
  _editTaskModalPreviousFocus = document.activeElement;

  input.value = taskItem.querySelector('.task-text').textContent;
  updateEditTaskCharCount();

  modal.style.display = 'flex';
  document.body.style.overflow = 'hidden';

  // ✅ Focus with the text selected, so typing replaces it and an arrow key
  // drops the cursor in to tweak it (after the open animation starts)
  setTimeout(function() {
    try {
      input.focus();
      input.select();
    } catch (e) {}
  }, 100);
}

function closeEditTaskModal() {
  var modal = document.getElementById('edit-task-dialog');
  if (!modal) return;

  var editedRow = _editingTaskItem;
  modal.style.display = 'none';
  document.body.style.overflow = '';
  _editingTaskItem = null;

  // ✅ Restore focus to whatever opened the modal; if the row's options have
  // closed behind it, to the row's options button.
  restoreFocusTo(_editTaskModalPreviousFocus, editedRow ? editedRow.querySelector('.three-dots-btn') : null);
  _editTaskModalPreviousFocus = null;
}

function saveEditTaskModal() {
  var input = document.getElementById('editTaskInput');
  var taskItem = _editingTaskItem;

  // ✅ The task may have gone while the modal was open (e.g. an auto reset in To-Do mode)
  if (!input || !taskItem || !taskList || !taskList.contains(taskItem)) {
    closeEditTaskModal();
    return;
  }

  var cleanText = sanitizeInput(input.value);
  if (cleanText === '') {
    showNotification('Task name can\'t be empty', 'warning');
    try { input.focus(); } catch (e) {}
    return;
  }

  // Another tab saved while this window was open: take its list, and find
  // this task in it.
  var wasRow = describeTaskRow(taskItem);
  if (takeOtherTabsListNow()) {
    taskItem = findTaskRowAgain(wasRow);
    _editingTaskItem = taskItem;
    if (!taskItem) {
      showNotification('That task was changed in another tab', 'warning');
      closeEditTaskModal();
      return;
    }
  }

  var taskText = taskItem.querySelector('.task-text');
  if (taskText && cleanText !== taskText.textContent) {
    saveUndoState('edit');
    taskText.textContent = cleanText;
    updateTaskNames(taskItem);
    autoSave();
  }

  closeEditTaskModal();
}

function updateEditTaskCharCount() {
  var input = document.getElementById('editTaskInput');
  var counter = document.getElementById('edit-task-char-count');
  if (!input || !counter) return;

  var length = input.value.length;
  counter.textContent = length + ' / ' + EDIT_TASK_MAX_LENGTH;
  if (length >= EDIT_TASK_MAX_LENGTH - 10) {
    addClass(counter, 'edit-task-char-count-warn');
  } else {
    removeClass(counter, 'edit-task-char-count-warn');
  }
}




// ✅ ADD this new function to check for auto reset
var pendingAutoResetTimer = null;

function cancelPendingAutoReset() {
  if (pendingAutoResetTimer) {
    clearTimeout(pendingAutoResetTimer);
    pendingAutoResetTimer = null;
  }
}

// ✅ True only while EVERY task is checked and the mode is Auto Cycle —
// the condition an automatic reset is for. Read from the DOM and the live
// mode, so a pending reset can confirm the world has not changed under it.
function allTasksCompleteInAutoMode() {
  if (!taskList || taskList.children.length === 0) return false;
  for (var i = 0; i < taskList.children.length; i++) {
    var cb = taskList.children[i].querySelector("input[type='checkbox']");
    if (!cb || !cb.checked) return false;
  }
  var mode = getCurrentCycleMode();
  return mode === 'auto' || mode === 'auto-cycle';
}

function checkForAutoReset() {
  if (!taskList) return;
  
  var totalTasks = taskList.children.length;
  var completedTasks = 0;
  
  // Count completed tasks
  for (var i = 0; i < taskList.children.length; i++) {
    var checkbox = taskList.children[i].querySelector("input[type='checkbox']");
    if (checkbox && checkbox.checked) {
      completedTasks++;
    }
  }
  
  // ✅ If all tasks are complete in auto mode, trigger automatic reset
  if (totalTasks > 0 && completedTasks === totalTasks) {
    var cycleMode = getCurrentCycleMode();
    
    if (cycleMode === 'auto' || cycleMode === 'auto-cycle') {
      // ✅ One reset per completion: every checkbox change schedules a check,
      // so without this guard a fast double event could queue two resets.
      if (pendingAutoResetTimer) return;

      
      // ✅ Brief celebration before reset
      showNotification('All tasks complete! Auto-resetting...', 'success');

      // ✅ Auto reset after short delay for user feedback
      pendingAutoResetTimer = setTimeout(function() {
        pendingAutoResetTimer = null;
        // ✅ Re-check before acting: the 1.5 s celebration is long enough to
        // uncheck a task or switch mode, and a reset + cycle count after
        // either would be a cycle that was not completed. Undo/redo, a
        // direct uncheck and a mode change also cancel this timer, but the
        // timer is the last line of defence.
        if (!allTasksCompleteInAutoMode()) {
          return;
        }
        resetAllTasks();
        incrementCycleCount();
        showCycleCompletionAnimation();
      }, 1500); // 1.5 second delay for user to see completion
    }
  }
}



// One function keeps the button: its text, its look, and whether it can be
// pressed. (This was a second copy of the same sums, without the look.)
function checkCompleteAllButton() {
  updateCompleteAllButtonText();
}

// ✅ IE-compatible class toggle (classList is IE10+)
function setTaskCompleteClass(taskItem, isComplete) {
  var hasClass = /(^|\s)task-complete(\s|$)/.test(taskItem.className);
  if (isComplete && !hasClass) {
    taskItem.className += " task-complete";
  } else if (!isComplete && hasClass) {
    taskItem.className = taskItem.className.replace(/(^|\s)task-complete(\s|$)/g, " ").replace(/^\s+|\s+$/g, "");
  }
  // The tooltip over the checkbox and the task's text: what a click does now,
  // and the one thing the row does not show, that it can be held and moved.
  // Set here because this runs on every completion path (see updateProgressBar).
  var content = taskItem.querySelector('.task-content');
  if (content) content.title = isComplete ? 'Uncheck (hold to move)' : 'Check off (hold to move)';
}

function updateProgressBar() {
  if (!progressBar || !taskList) return;
  
  var totalTasks = taskList.children.length;
  var completedTasks = 0;
  
  for (var i = 0; i < taskList.children.length; i++) {
    var checkbox = taskList.children[i].querySelector("input[type='checkbox']");
    var isComplete = !!(checkbox && checkbox.checked);
    if (isComplete) {
      completedTasks++;
    }
    // ✅ Mirror completion onto the row so CSS can style it (no :has() on old browsers).
    // Lives here because every completion path ends in updateProgressBar(), including
    // the auto-cycle reset, which unchecks silently without a change event.
    setTaskCompleteClass(taskList.children[i], isComplete);
  }

  var percentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
  progressBar.style.width = percentage + "%";

  // The routine header says the same thing in words.
  var progressLabel = document.getElementById('progress-label');
  if (progressLabel) {
    progressLabel.textContent = totalTasks === 0
      ? 'No tasks yet'
      : completedTasks + ' of ' + totalTasks + ' task' + (totalTasks === 1 ? '' : 's') + ' complete';
  }
  if (progressBar.parentNode && progressBar.parentNode.setAttribute) {
    progressBar.parentNode.setAttribute('aria-valuenow', String(Math.round(percentage)));
    if (progressLabel) progressBar.parentNode.setAttribute('aria-valuetext', progressLabel.textContent);
  }
  // ...and the Stats view repeats it under the routine's name.
  var statsLabel = document.getElementById('stats-progress-label');
  if (statsLabel && progressLabel) statsLabel.textContent = progressLabel.textContent;
  var statsBar = document.getElementById('statsProgressBar');
  if (statsBar) statsBar.style.width = percentage + "%";
}

// ==========================================
// 🎮 EVENT LISTENERS SETUP
// ==========================================

var _basicListenersSetup = false;

// ✅ CORRECTED setupBasicEventListeners function (remove the duplicate setupModeSelector call):
function setupBasicEventListeners() {
  if (_basicListenersSetup) {
    console.warn('⚠️ setupBasicEventListeners called more than once — skipping');
    return;
  }
  _basicListenersSetup = true;
  // Add task button
  if (addTaskButton) {
    addTaskButton.addEventListener("click", function() {
      handleAddTask();
    });
  }
  
  // Task input enter key
  if (taskInput) {
    taskInput.addEventListener("keypress", function(e) {
      if (e.key === "Enter" || e.keyCode === 13) {
        handleAddTask();
      }
    });
  }
  
  // Complete all button
  if (completeAllButton) {
    completeAllButton.addEventListener("click", function() {
      handleCompleteAll();
    });
  }
  
  // Title editing
  var titleElement = document.getElementById("mini-cycle-title");
  if (titleElement) {
    var titleAtFocus = null;   // what the name was when editing began
    var titleLimitTold = false; // one message per edit, not one per key

    // Only an edit is held to the limit: a longer name saved before the limit
    // existed stays as it is until it is changed.
    var enforceTitleLimit = function() {
      if (titleElement.textContent !== titleAtFocus && limitTitleLength(titleElement) && !titleLimitTold) {
        titleLimitTold = true;
        showNotification('A routine name can be up to ' + TITLE_LIMIT + ' characters', 'warning');
      }
      syncTopSpace(); // a name that wraps makes the header taller as it is typed
    };

    titleElement.addEventListener("focus", function() {
      titleAtFocus = titleElement.textContent;
      titleLimitTold = false;
    });
    titleElement.addEventListener("blur", function() {
      enforceTitleLimit();
      // Another tab saved while the name was being typed: keep its tasks,
      // and this name.
      var typedTitle = titleElement.textContent;
      if (takeOtherTabsListNow()) titleElement.textContent = typedTitle;
      autoSave();
      syncTopSpace();
      syncTitleTip();
    });
    titleElement.addEventListener("keyup", enforceTitleLimit);
    titleElement.addEventListener("input", enforceTitleLimit);
    titleElement.addEventListener("paste", function() {
      setTimeout(enforceTitleLimit, 0); // after the paste has landed
    });

    titleElement.addEventListener("keypress", function(e) {
      if (e.key === "Enter" || e.keyCode === 13) {
        e.preventDefault();
        titleElement.blur();
        return;
      }
      // At the limit, a typed character is refused before it appears (unless
      // it would replace a selection).
      var selection = window.getSelection ? window.getSelection() : null;
      if ((titleElement.textContent || '').length >= TITLE_LIMIT && !e.ctrlKey && !e.metaKey &&
          (!selection || selection.isCollapsed)) {
        e.preventDefault();
        if (!titleLimitTold) {
          titleLimitTold = true;
          showNotification('A routine name can be up to ' + TITLE_LIMIT + ' characters', 'warning');
        }
      }
    });
  }
  
  // ✅ Dark mode toggle button
  var darkToggle = document.getElementById('quick-dark-toggle');
  if (darkToggle) {
    darkToggle.addEventListener('click', function() {
      toggleTheme();
    });
    
    // ✅ Keyboard activation
    darkToggle.addEventListener('keypress', function(e) {
      if (e.key === 'Enter' || e.keyCode === 13 || e.key === ' ' || e.keyCode === 32) {
        e.preventDefault();
        toggleTheme();
      }
    });
  }

  // ✅ Close task options when clicking outside
  document.addEventListener('click', function(e) {
    if (!closestParent(e.target, '.task-options')) {
      hideAllTaskOptions();
    }
  });

  // ✅ Setup quick help toggle
  var helpToggle = document.getElementById('quick-help-toggle');
  var helpWindow = document.getElementById('help-window');
  document.addEventListener('click', function(e) {
    if (helpToggle && helpWindow && e.target === helpToggle) {
      var opening = helpWindow.style.display !== "block";
      setHelpWindowOpen(opening);
      // Focus goes into Help: its arrows are next on Tab, and the arrow keys
      // turn its pages. (It stayed on the ? button, and the arrows were two
      // presses of Shift+Tab away.) Escape gives focus back to the button.
      if (opening) { try { helpWindow.focus(); } catch (err) {} }
    } else if (helpWindow && !closestParent(e.target, '#help-window') && e.target !== helpToggle) {
      setHelpWindowOpen(false);
    }
});
  

  // ✅ ADD: Undo/Redo button handlers
  var undoBtn = document.getElementById('undo-btn');
  var redoBtn = document.getElementById('redo-btn');
  
  if (undoBtn) {
    undoBtn.addEventListener('click', function() {
      performUndo();
    });
    
    // Keyboard support
    undoBtn.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' || e.keyCode === 13 || e.key === ' ' || e.keyCode === 32) {
        e.preventDefault();
        performUndo();
      }
    });
  }
  
  if (redoBtn) {
    redoBtn.addEventListener('click', function() {
      performRedo();
    });
    
    // Keyboard support
    redoBtn.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' || e.keyCode === 13 || e.key === ' ' || e.keyCode === 32) {
        e.preventDefault();
        performRedo();
      }
    });
  }
  
  // ✅ Left / right arrow: Tasks / Stats. What a sideways swipe does, for a
  // keyboard — the only way to change view in full screen without a pointer.
  // Not while typing, in a dialog or menu, or on a control with its own arrows.
  document.addEventListener('keydown', function(e) {
    var key = e.keyCode || e.which;
    if (key !== 37 && key !== 39) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    var target = e.target;
    if (target && target.nodeType === 1 && closestParent(target,
        'input, textarea, select, [contenteditable="true"], .task-options, ' +
        '.add-task-modal, .feedback-modal, .menu-container, .mode-menu, .mc-modal')) {
      return;
    }
    // In Help, the arrows turn its pages.
    if (target && target.nodeType === 1 && closestParent(target, '#help-window')) {
      e.preventDefault();
      showHelpPage(_helpPage + (key === 39 ? 1 : -1));
      return;
    }
    var statsPanel = document.getElementById('stats-panel');
    var statsShowing = !!statsPanel && hasClass(statsPanel, 'show');
    // Focus goes to the tab of the view now showing: it was left on the
    // other tab, or on something in the view that had just gone.
    var newTab = null;
    if (key === 39 && !statsShowing) {
      e.preventDefault();
      showStatsPanel();
      newTab = document.querySelector('.dot[data-view="stats"]');
    } else if (key === 37 && statsShowing) {
      e.preventDefault();
      showTaskView();
      newTab = document.querySelector('.dot[data-view="tasks"]');
    }
    if (newTab && isShown(newTab)) {
      try { newTab.focus(); } catch (err) {}
    }
  });

  // ✅ Global keyboard shortcuts
  document.addEventListener('keydown', function(e) {
    // Ctrl+Z for undo
    if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
      e.preventDefault();
      performUndo();
    }
    
    // Ctrl+Y or Ctrl+Shift+Z for redo
    if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
      e.preventDefault();
      performRedo();
    }
  });
  
}

// ✅ CORRECTED handleAddTask function (remove nested function):
function handleAddTask() {
  if (!taskInput) return;
  
  var taskText = taskInput.value.trim();
  
  if (taskText) {
    // ✅ Add input sanitization before adding task
    var cleanText = sanitizeInput(taskText);
    
    if (cleanText.length === 0) {
      showNotification("Invalid characters in task", "warning");
      return;
    }
    
    if (cleanText.length > TASK_LIMIT) {
      showNotification("Task too long (max " + TASK_LIMIT + " characters)", "warning");
      return;
    }
    
    // ✅ Check task limit
    if (taskList && taskList.children.length >= TASK_LIMIT) {
      showNotification("Maximum tasks reached (" + TASK_LIMIT + ")", "warning");
      return;
    }
    
    // ✅ Save undo state before adding
    saveUndoState('add');
    
    // Add the task
    addTask(cleanText, false, true);
    
    // Clear input and focus
    taskInput.value = "";
    
    // ✅ IE-compatible focus with error handling
    try {
      taskInput.focus();
    } catch (e) { /* focus refused: carry on */ }
  } else {
    showNotification("Please enter a task", "warning");
    
    // ✅ Focus input even when empty (better UX)
    try {
      taskInput.focus();
    } catch (e) { /* focus refused: carry on */ }
  }
}

// ✅ MODIFY your handleCompleteAll function to trigger glow for multiple completions:
function handleCompleteAll() {
  if (!taskList) return;

  // ✅ Set bulk operation flag - this is ONE undo action
  isBulkOperation = true;
  saveUndoState('completeAll');

  var totalTasks = taskList.children.length;
  var completedTasks = 0;
  var checkboxes = taskList.querySelectorAll("input[type='checkbox']");

  // Count completed tasks
  for (var i = 0; i < checkboxes.length; i++) {
    if (checkboxes[i].checked) {
      completedTasks++;
    }
  }

  var cycleMode = getCurrentCycleMode();

  if (completedTasks === totalTasks && totalTasks > 0) {
    // ✅ All tasks are complete - trigger glow for cycle completion
    triggerLogoGlow();
    // Start New Cycle: its arrow goes round once as the cycle starts over.
    if (cycleMode === 'manual' || cycleMode === 'manual-cycle') spinCycleButton();
    handleAllTasksComplete(cycleMode);
  } else {
    // ✅ Some tasks incomplete - behavior depends on mode
    if (cycleMode === 'todo' || cycleMode === 'todo-mode') {
      if (completedTasks > 0) {
        deleteCompletedTasks();
      } else {
        showNotification("No completed tasks to clear", "info");
      }
    } else {
      // ✅ Complete all remaining tasks and trigger glow
      var tasksToComplete = 0;
      for (var i = 0; i < checkboxes.length; i++) {
        if (!checkboxes[i].checked) {
          checkboxes[i].checked = true;
          triggerEvent(checkboxes[i], "change");
          tasksToComplete++;
        }
      }

      // ✅ Trigger glow if we completed tasks. No lifetime increment here: each
      // triggered "change" above already counted its task in
      // handleTaskCompletionChange (adding tasksToComplete again doubled it).
      if (tasksToComplete > 0) {
        triggerLogoGlow();
      }

    }
  }

  updateProgressBar();
  updateCompleteAllButtonText();
  autoSave();

  // ✅ Reset bulk operation flag
  isBulkOperation = false;
}

// ✅ CORRECTED handleAllTasksComplete function
function handleAllTasksComplete(mode) {
  if (!taskList) return;
  
  var completedTaskCount = taskList.children.length;
  
  switch(mode) {
    case 'auto':
    case 'auto-cycle':
      // ✅ Auto mode - reset automatically
      resetAllTasks();
      incrementCycleCount();
      showCycleCompletionAnimation();
      break;
      
    case 'manual':
    case 'manual-cycle':
      // ✅ MANUAL CYCLE: Reset tasks when user clicks "Start New Cycle"
      resetAllTasks();
      incrementCycleCount();
      showCycleCompletionAnimation();
      break;
      
    case 'todo':
    case 'todo-mode':
      // ✅ TO-DO MODE: Delete all completed tasks
      deleteCompletedTasks();
      break;
      
    default:
      console.warn('Unknown cycle mode:', mode);
      // Default to manual behavior
      resetAllTasks();
      incrementCycleCount();
  }
  
  // ✅ Update UI after handling completion
  updateProgressBar();
  updateCompleteAllButtonText();
  autoSave();
}


// ✅ MODIFY your resetAllTasks function to trigger glow for cycle completion:
function resetAllTasks() {
  if (!taskList) return;
  
  var taskItems = taskList.children;
  var resetCount = 0;
  
  // ✅ Trigger glow for cycle completion
  if (taskItems.length > 0) {
    triggerLogoGlow();
  }
  
  // ✅ Uncheck all tasks (but don't decrement lifetime counter - they were already completed)
  for (var i = 0; i < taskItems.length; i++) {
    var checkbox = taskItems[i].querySelector("input[type='checkbox']");
    if (checkbox && checkbox.checked) {
      checkbox.checked = false;
      // ✅ Don't trigger change event to avoid affecting lifetime counter
      resetCount++;
    }
  }
  
  
  updateProgressBar();
  checkCompleteAllButton();
  autoSave();
  
  return resetCount;
}

// ✅ ADD cycle completion animation:
// The pop-up in the middle of the screen. A finished cycle shows a green tick;
// kind 'cleared' (To-Do mode's Clear Completed) shows a blue broom.
// ─── Sound ───────────────────────────────────────────────────────────────────
// The full app's two sounds, at the same two moments: a cycle completing
// (reset) and To-Do clearing its completed tasks (clear). They play from
// showCycleCompletionAnimation, so sound and picture stay together.
//
// On or off is the person's choice (menu: Sound). Someone new to Lite starts
// with it on; someone who already had a list when sound arrived starts with it
// off, so nobody begins hearing sounds they never chose (the full app's rule).
//
// Playing is best-effort and silent on failure: a browser with no Audio, or
// one that blocks it, simply skips the sound.
var SOUND_KEY = 'miniCycleLiteSound';
var SOUND_FILES = {
  reset: '../assets/sounds/reset.mp3',
  clear: '../assets/sounds/clear.mp3'
};
var _soundElements = {};
var _soundPrepared = {};
var _soundSessionSet = false;

function isSoundOn() {
  return safeGetItem(SOUND_KEY) === 'on';
}

// Decide the starting choice once, before the first save of the list.
function settleSoundDefault() {
  if (safeGetItem(SOUND_KEY) !== null) return;
  var hadSavedList = safeGetItem('miniCycleLite') !== null;
  safeSetItem(SOUND_KEY, hadSavedList ? 'off' : 'on');
}

// The audio element for a sound, made on first use (the file loads then, not
// with the page).
function getSoundElement(name) {
  if (_soundElements[name]) return _soundElements[name];
  if (typeof window.Audio !== 'function' || !SOUND_FILES[name]) return null;
  try {
    var audio = new window.Audio(SOUND_FILES[name]);
    audio.preload = 'auto';
    _soundElements[name] = audio;
    return audio;
  } catch (e) {
    return null;
  }
}

// iPhone and iPad: mix with music that is playing and obey the silent switch,
// like a game's sound effects. A no-op elsewhere.
function useAmbientAudioSession() {
  if (_soundSessionSet) return;
  _soundSessionSet = true;
  try {
    var session = typeof navigator !== 'undefined' ? navigator.audioSession : null;
    if (session && 'type' in session) session.type = 'ambient';
  } catch (e) { /* unsupported: the default session plays the sound */ }
}

function playSound(name) {
  if (!isSoundOn()) return;
  try {
    useAmbientAudioSession();
    var audio = getSoundElement(name);
    if (!audio) return;
    try { audio.currentTime = 0; } catch (e) { /* not loaded yet */ }
    audio.muted = false;
    var playing = audio.play();
    if (playing && typeof playing['catch'] === 'function') {
      playing['catch'](function() { /* blocked, or no audio device: skip it */ });
    }
  } catch (err) { /* never let a sound break the page */ }
}

// Ready a sound that will be played a moment after a tap, not during it. Auto
// Cycle resets a second and a half after the last check, and iPhone and iPad
// play a sound without a tap only if the same element was started during one.
// Call from inside a tap: a muted start, stopped at once.
function prepareSound(name) {
  if (!isSoundOn() || _soundPrepared[name]) return;
  try {
    useAmbientAudioSession();
    var audio = getSoundElement(name);
    if (!audio) return;
    audio.muted = true;
    var settle = function() {
      try { audio.pause(); audio.currentTime = 0; } catch (e) {}
      audio.muted = false;
    };
    var started = audio.play();
    if (started && typeof started.then === 'function') {
      started.then(function() {
        settle();
        _soundPrepared[name] = true;
      }, function() {
        audio.muted = false; // blocked: try again on the next tap
      });
    } else {
      settle();
      _soundPrepared[name] = true;
    }
  } catch (err) { /* skip it */ }
}

// Show the choice on both controls: the menu line in words, the top-row button
// as a speaker (crossed out when off).
function updateSoundControls() {
  var on = isSoundOn();
  var menuLabel = document.getElementById('toggle-sound-label');
  var headerBtn = document.getElementById('sound-toggle');
  if (menuLabel) menuLabel.textContent = 'Sound: ' + (on ? 'On' : 'Off');
  if (headerBtn) {
    headerBtn.innerHTML = on ? LITE_ICONS.soundOn : LITE_ICONS.soundOff;
    headerBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    headerBtn.title = on ? 'Sound is on' : 'Sound is off';
  }
}

function toggleSound() {
  var turnOn = !isSoundOn();
  safeSetItem(SOUND_KEY, turnOn ? 'on' : 'off');
  updateSoundControls();
  // Turning it on plays the cycle sound once: this is what you will hear.
  if (turnOn) playSound('reset');
}

function prefersReducedMotion() {
  try {
    return !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) { return false; }
}

// A finished cycle: the logo turns once, like a coin (the full app's mark).
function triggerLogoSpin() {
  var headerLogo = document.querySelector('.header-logo');
  if (!headerLogo) return;
  removeClass(headerLogo, 'task-completed-glow'); // the turn has its own glow
  removeClass(headerLogo, 'logo-spin');
  headerLogo.offsetHeight; // restart the animation if it is already playing
  addClass(headerLogo, 'logo-spin');
  setTimeout(function() {
    removeClass(headerLogo, 'logo-spin');
  }, 700); // just past the turn in the stylesheet
}

// Clearing completed tasks: a blue line passes down the logo and back up (the
// full app's mark for clearing). The line is laid over the logo where it is on
// screen; nothing is drawn if the logo is out of sight or motion is reduced.
function triggerLogoScan() {
  var headerLogo = document.querySelector('.header-logo');
  if (!headerLogo || !headerLogo.getBoundingClientRect || prefersReducedMotion()) return;
  var rect = headerLogo.getBoundingClientRect();
  if (!rect.width || rect.bottom <= 0) return;
  var line = document.createElement('div');
  line.className = 'logo-scan-line';
  line.setAttribute('aria-hidden', 'true');
  line.style.left = (rect.left - 2) + 'px';
  line.style.top = (rect.top - 1) + 'px';
  line.style.width = (rect.width + 4) + 'px';
  document.body.appendChild(line);
  setTimeout(function() {
    if (line.parentNode) line.parentNode.removeChild(line);
  }, 900); // just past the pass in the stylesheet
}

function showCycleCompletionAnimation(kind) {
  var cleared = kind === 'cleared';
  if (cleared) {
    triggerLogoScan();
    playSound('clear');
  } else {
    triggerLogoSpin();
    playSound('reset');
    var resetMode = getCurrentCycleMode();
    if (resetMode === 'auto' || resetMode === 'auto-cycle') spinModeIcon();
  }
  var animation = document.createElement('div');
  animation.className = 'cycle-complete-animation' + (cleared ? ' cleared' : '');
  // Looks come from .cycle-complete-animation in the stylesheet.
  animation.innerHTML = cleared ? LITE_ICONS.broom : LITE_ICONS.check;

  document.body.appendChild(animation);

  // Auto remove after 2 seconds
  setTimeout(function() {
    if (animation.parentNode) {
      animation.parentNode.removeChild(animation);
    }
  }, 2000);
}

// ==========================================
// 🎨 THEME & UI FUNCTIONS
// ==========================================

// ✅ UPDATED setupBasicTheme function to set correct toggle icon
function setupBasicTheme() {
  var darkToggle = document.getElementById('quick-dark-toggle');
  
  // Apply saved theme or default
  var savedTheme = safeGetItem('miniCycleLiteTheme') || 'default';
  var isDarkMode = savedTheme === 'dark';
  
  // ✅ Apply theme class
  if (isDarkMode) {
    addClass(document.body, 'dark-mode');
  } else {
    removeClass(document.body, 'dark-mode');
  }
  
  // ✅ Set correct toggle icon based on current theme
  if (darkToggle) {
    if (isDarkMode) {
      darkToggle.innerHTML = LITE_ICONS.sun; // Sun in dark mode (click to go light)
      darkToggle.setAttribute('aria-label', 'Switch to light mode');
      darkToggle.setAttribute('title', 'Switch to light mode');
    } else {
      darkToggle.innerHTML = LITE_ICONS.moon; // Moon in light mode (click to go dark)
      darkToggle.setAttribute('aria-label', 'Switch to dark mode');
      darkToggle.setAttribute('title', 'Switch to dark mode');
    }
  }
  
}

// ✅ UPDATED toggleTheme function with proper ARIA labels
function toggleTheme() {
  var isDark = hasClass(document.body, 'dark-mode');
  var darkToggle = document.getElementById('quick-dark-toggle');

  if (isDark) {
    // ✅ Switching to light mode
    removeClass(document.body, 'dark-mode');
    safeSetItem('miniCycleLiteTheme', 'default');
    if (darkToggle) {
      darkToggle.innerHTML = LITE_ICONS.moon;
      darkToggle.setAttribute('aria-label', 'Switch to dark mode');
      darkToggle.setAttribute('title', 'Switch to dark mode');
    }
  } else {
    // ✅ Switching to dark mode
    addClass(document.body, 'dark-mode');
    safeSetItem('miniCycleLiteTheme', 'dark');
    if (darkToggle) {
      darkToggle.innerHTML = LITE_ICONS.sun;
      darkToggle.setAttribute('aria-label', 'Switch to light mode');
      darkToggle.setAttribute('title', 'Switch to light mode');
    }
  }
  
}
// ==========================================
// 📱 MENU SYSTEM
// ==========================================

// ✅ CORRECTED setupMenuSystem function:
function setupMenuSystem() {
  if (!menuButton || !menu) {
    return;
  }
  
  // Menu toggle
  menuButton.addEventListener("click", function(e) {
    e.preventDefault();
    e.stopPropagation();
    toggleMenu();
  });
  
  // Close button inside menu (corrected ID)
  var closeBtn = document.getElementById('close-main-menu');
  if (closeBtn) {
    closeBtn.addEventListener('click', function(e) {
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
    });
  }
  
  // Close menu when clicking outside
  document.addEventListener("click", function(e) {
    if (!menu.contains(e.target) && !menuButton.contains(e.target)) {
      closeMenu();
    }
  });
  
  // Escape key to close menu
  document.addEventListener("keydown", function(e) {
    if (e.key === "Escape" || e.keyCode === 27) {
      closeMenu();
      // The help window too: it had no way to be closed from the keyboard.
      var helpWindow = document.getElementById('help-window');
      var helpToggle = document.getElementById('quick-help-toggle');
      if (helpWindow && helpWindow.style.display === 'block') {
        var focusInHelp = helpWindow.contains(document.activeElement) || document.activeElement === helpToggle;
        setHelpWindowOpen(false);
        if (focusInHelp && helpToggle) { try { helpToggle.focus(); } catch (err) {} }
      }
      return;
    }
    // Tab stays inside the feedback window, or the menu, while one is open.
    // (The other windows keep Tab in themselves.)
    if (e.defaultPrevented) return;
    var feedback = document.getElementById('feedback-modal');
    if (feedback && feedback.style.display === 'flex') {
      keepTabInside(feedback, e);
      return;
    }
    var dialogs = document.querySelectorAll('.add-task-modal');
    for (var i = 0; i < dialogs.length; i++) {
      if (dialogs[i].style.display && dialogs[i].style.display !== 'none') return;
    }
    if (hasClass(menu, 'visible')) keepTabInside(menu, e);
  });
  
  // Setup menu button handlers
  setupMenuButtons();
  
}


// ✅ ADD: Try Full Version functionality
function setupTryFullVersionButton() {
  var tryFullVersionBtn = document.getElementById('try-full-version');
  
  if (tryFullVersionBtn) {
    tryFullVersionBtn.addEventListener('click', function() {
      handleTryFullVersion();
    });
    
    // ✅ ES5-compatible keyboard support
    tryFullVersionBtn.addEventListener('keydown', function(e) {
      var keyCode = e.keyCode || e.which;
      if (keyCode === 13 || keyCode === 32) { // Enter or Space
        e.preventDefault();
        handleTryFullVersion();
      }
    });
    
  }
}

// ✅ UPDATED handleTryFullVersion function
function handleTryFullVersion() {
  // ✅ Confirm before switching
  showConfirmModal({
    title: 'Switch to the full version?',
    // Lite and the full app keep separate data. Say so: "your tasks will be
    // preserved" was true, and left people expecting this list to follow them.
    message: 'The full version has more features, but may be slower on older devices.\n\n' +
      'This list stays here in Lite and will not appear in the full version, which keeps its own lists. ' +
      'It will still be here when you come back to Lite.',
    confirmText: 'Switch'
  }, switchToFullVersion);
}

function switchToFullVersion() {
  var currentVersion = '2.118';

  // Show confirmation
  showNotification(
    'Switching to Full Version...',
    'info',
    3000
  );

  // Set localStorage flag to override device detection
  safeSetItem('miniCycleForceFullVersion', 'true');
  safeSetItem('miniCycleShouldUseLite_' + currentVersion, 'false');
  
  // ✅ Clear only full version files from cache
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    try {
      // The worker answers on this channel; nothing is done with the answer.
      var messageChannel = new MessageChannel();

      navigator.serviceWorker.controller.postMessage(
        {type: 'CLEAR_FULL_VERSION_CACHE'},
        [messageChannel.port2]
      );
    } catch (swError) {
      console.warn('⚠️ Could not clear service worker cache:', swError);
    }
  }
  
  
  // Close menu if open
  var menuContainer = document.querySelector('.menu-container');
  if (menuContainer && hasClass(menuContainer, 'visible')) {
    removeClass(menuContainer, 'visible');
  }
  
  // Redirect to full version after delay
  setTimeout(function() {
    try {
      var cacheBuster = '?cb=' + Date.now() + '&v=' + currentVersion + '&source=lite&force=1';
      window.location.replace('../miniCycle.html' + cacheBuster);
    } catch (error) {
      console.warn('⚠️ Redirect failed:', error);
      showNotification('Redirect failed - please manually visit the full version', 'error', 6000);
    }
  }, 2000);
}

// ✅ MODIFY your existing DOMContentLoaded section to include the new button:
// Add this line to your initialization:

function toggleMenu() {
  if (!menu) return;
  
  var isVisible = hasClass(menu, 'visible');
  if (isVisible) {
    closeMenu();
  } else {
    openMenu();
  }
}

var _menuPreviousFocus = null;

// A menu line that has nothing to act on is greyed out and cannot be pressed:
// Delete All with no tasks, Uncheck All with nothing checked. (They used to
// ask "Delete all tasks?" over an empty list.) Decided each time the menu
// opens; nothing changes the list while it is open.
function updateMenuAvailability() {
  var deleteAllBtn = document.getElementById('delete-all-mini-cycle-tasks');
  var uncheckAllBtn = document.getElementById('clear-mini-cycle-tasks');
  var total = taskList ? taskList.children.length : 0;
  var checked = taskList ? taskList.querySelectorAll("input[type='checkbox']:checked").length : 0;
  if (deleteAllBtn) deleteAllBtn.disabled = total === 0;
  if (uncheckAllBtn) uncheckAllBtn.disabled = checked === 0;
}

function openMenu() {
  if (!menu) return;

  _menuPreviousFocus = document.activeElement;
  updateMenuAvailability();
  addClass(menu, 'visible');
  updateCurrentDate();
  // Focus goes into the menu, so a keyboard or screen reader is in it at once.
  var closeBtn = document.getElementById('close-main-menu');
  if (closeBtn) { try { closeBtn.focus(); } catch (e) {} }
}

function closeMenu() {
  if (!menu) return;

  var wasOpen = hasClass(menu, 'visible');
  var focusWasInside = wasOpen && menu.contains(document.activeElement);
  removeClass(menu, 'visible');
  // ...and comes back out to the button that opened it.
  if (focusWasInside) restoreFocusTo(_menuPreviousFocus, document.getElementById('menu-button'));
  if (wasOpen) _menuPreviousFocus = null;
}

function setupMenuButtons() {
  // Delete all tasks
  var deleteAllBtn = document.getElementById('delete-all-mini-cycle-tasks');
  if (deleteAllBtn) {
    deleteAllBtn.addEventListener('click', function() {
      showConfirmModal({
        title: 'Delete all tasks?',
        message: 'Every task in this list will be removed. You can undo this until you close or reload the page.',
        confirmText: 'Delete All',
        danger: true
      }, function() {
        deleteAllTasks();
        closeMenu();
      });
    });
  }

    // ✅ ADD THIS: Clear completed tasks
  var clearCompletedBtn = document.getElementById('clear-mini-cycle-tasks');
  if (clearCompletedBtn) {
    clearCompletedBtn.addEventListener('click', function() {
      showConfirmModal({
        title: 'Uncheck all tasks?',
        message: 'All completed tasks will be marked as not done. Your stats stay the same.',
        confirmText: 'Uncheck All'
      }, function() {
        clearCompletedTasks();
        closeMenu();
      });
    });
  }
  
  // ✅ Reset all stats
  var resetStatsBtn = document.getElementById('reset-all-stats');
  if (resetStatsBtn) {
    resetStatsBtn.addEventListener('click', function() {
      showConfirmModal({
        title: 'Reset all statistics?',
        message: 'This clears cycles completed, tasks completed, tasks cleared, and all badge progress. You can undo this until you close or reload the page.',
        confirmText: 'Reset Stats',
        danger: true
      }, function() {
        resetAllStats();
        closeMenu();
        showNotification('All statistics have been reset', 'success');
      });
    });
  }

  // Notification toggle
  var notifBtn = document.getElementById('toggle-notifications');
  var notifLabel = document.getElementById('toggle-notifications-label');
  if (notifBtn && notifLabel) {
    // Set initial label from saved preference
    var notifPref = safeGetItem('miniCycleLiteNotifications');
    var isOff = notifPref === 'off';
    notifLabel.textContent = 'Notifications: ' + (isOff ? 'Off' : 'On');

    notifBtn.addEventListener('click', function() {
      var currentlyOff = safeGetItem('miniCycleLiteNotifications') === 'off';
      if (currentlyOff) {
        safeRemoveItem('miniCycleLiteNotifications');
        notifLabel.textContent = 'Notifications: On';
      } else {
        safeSetItem('miniCycleLiteNotifications', 'off');
        notifLabel.textContent = 'Notifications: Off';
      }
    });
  }

  // Sound: the same switch in two places (the top row where it fits, the menu
  // where it does not).
  var soundButtons = [document.getElementById('toggle-sound'), document.getElementById('sound-toggle')];
  for (var s = 0; s < soundButtons.length; s++) {
    if (soundButtons[s]) soundButtons[s].addEventListener('click', toggleSound);
  }
  updateSoundControls();

  // Exit mini cycle
  var exitBtn = document.getElementById('exit-mini-cycle');
  if (exitBtn) {
    exitBtn.addEventListener('click', function() {
      showConfirmModal({
        title: 'Exit miniCycle?',
        message: 'Your data is saved.',
        confirmText: 'Exit'
      }, function() {
        try { window.close(); } catch (e) {}
      });
    });
  }

  // Stats button
  var statsBtn = document.getElementById('show-stats');
  if (statsBtn) {
    statsBtn.addEventListener('click', function() {
      showStatsPanel();
      closeMenu();
    });
  }
}

function deleteAllTasks() {
  if (!taskList) return;
  
  saveUndoState('deleteAll');
  taskList.innerHTML = '';


    // ✅ ADD: Show empty state after clearing all tasks
  setTimeout(showEmptyState, 100);

  updateProgressBar();
  checkCompleteAllButton();
  autoSave();
}

function updateCurrentDate() {
  var dateElement = document.getElementById('current-date');
  if (dateElement) {
    var now = new Date();
    var dateString = now.toLocaleDateString();
    dateElement.textContent = dateString;
  }
}




// ✅ REPLACE the clearCompletedTasks function with this:

function clearCompletedTasks() {
  if (!taskList) return;

  var taskItems = taskList.children;
  var uncheckedCount = 0;

  // ✅ Set bulk operation flag - this is ONE undo action
  isBulkOperation = true;
  saveUndoState('clearCompleted');

  // ✅ Find all completed tasks and uncheck them
  for (var i = 0; i < taskItems.length; i++) {
    var taskItem = taskItems[i];
    var checkbox = taskItem.querySelector("input[type='checkbox']");

    if (checkbox && checkbox.checked) {
      checkbox.checked = false; // ✅ Uncheck instead of delete
      uncheckedCount++;

      // ✅ Trigger change event to update any listeners
      triggerEvent(checkbox, "change");
    }
  }

  // ✅ Reset bulk operation flag
  isBulkOperation = false;

  // ✅ Update UI and save
  updateProgressBar();
  checkCompleteAllButton();
  autoSave();

  if (uncheckedCount > 0) {
  } else {
    showNotification('No completed tasks to uncheck', 'info');
  }

}
// ==========================================
// 🔔 NOTIFICATION SYSTEM
// ==========================================
// Note: This function is overwritten by the inline mc-toast system in HTML
// This serves as a fallback if the inline script doesn't load

function showNotification(message, type) {
  // Nothing to show a message with. (It was written to the console.)
}

// ==========================================
// 🎯 FOCUS MODE
// ==========================================
// Toggle a class on <body> that hides chrome and gives the task list
// more room. CSS handles all visibility (including swapping the
// expand/collapse SVG icons via body.focus-mode selectors).
var FOCUS_MODE_KEY = 'miniCycleLiteFocusMode';

function setupFocusToggle() {
  var btn = document.getElementById('focus-toggle');
  if (!btn) return;

  // Restore saved state
  if (safeGetItem(FOCUS_MODE_KEY) === 'on') {
    addClass(document.body, 'focus-mode');
    btn.setAttribute('aria-pressed', 'true');
    syncTitleTip();
  }

  btn.addEventListener('click', function() {
    var enable = !hasClass(document.body, 'focus-mode');
    if (enable) {
      addClass(document.body, 'focus-mode');
    } else {
      removeClass(document.body, 'focus-mode');
    }
    btn.setAttribute('aria-pressed', enable ? 'true' : 'false');
    syncTopSpace();
    syncTitleTip();
    safeSetItem(FOCUS_MODE_KEY, enable ? 'on' : 'off');

  });
}

// ==========================================
// 🎉 ANIMATIONS
// ==========================================

function showCompleteAllAnimation() {
  var animation = document.createElement('div');
  animation.className = 'lite-complete-animation';
  animation.textContent = '';
  
  document.body.appendChild(animation);
  
  setTimeout(function() {
    if (animation.parentNode) {
      animation.parentNode.removeChild(animation);
    }
  }, 2000);
}

// ==========================================
// ↩️ UNDO/REDO SYSTEM
// ==========================================
// tasksOverride: optional pre-change task snapshot, for callers that run
// after the DOM has already changed (see handleTaskCompletionChange).
function saveUndoState(action, tasksOverride) {
  if (undoStack.length >= UNDO_LIMIT) {
    undoStack.shift(); // Remove oldest
  }
  
  var state = {
    action: action,
    timestamp: Date.now(),
    tasks: tasksOverride || getCurrentTasksState(),
    stats: getStatsState(),
    mode: getCurrentCycleMode() // see restoreModeForStep
  };
  
  undoStack.push(state);
  redoStack = []; // Clear redo stack
  updateUndoRedoButtons(); // ✅ This should show the buttons
  
}

// ✅ Stats live in their own localStorage keys, outside the task list, so a
// tasks-only snapshot let undo restore the checkboxes while the cycle count,
// lifetime completions and To-Do cleared count kept their new values.
// Celebrated-badge lists are included so undoing past a milestone lets it be
// celebrated again when it is genuinely re-earned.
var UNDO_STATS_KEYS = [
  'miniCycleLiteCycles',
  'miniCycleLiteLifetimeCompleted',
  'miniCycleLiteToDoDeleted',
  'miniCycleLite_celebratedBadges',
  'miniCycleLite_celebratedClearedBadges'
];

function getStatsState() {
  var stats = {};
  for (var i = 0; i < UNDO_STATS_KEYS.length; i++) {
    stats[UNDO_STATS_KEYS[i]] = safeGetItem(UNDO_STATS_KEYS[i]);
  }
  return stats;
}

function restoreStatsState(stats) {
  if (!stats) return; // Snapshot from before stats were tracked
  for (var i = 0; i < UNDO_STATS_KEYS.length; i++) {
    var key = UNDO_STATS_KEYS[i];
    if (stats[key] === null || stats[key] === undefined) {
      safeRemoveItem(key);
    } else {
      safeSetItem(key, stats[key]);
    }
  }
  updateStats();
}

function getCurrentTasksState() {
  if (!taskList) return [];

  var tasks = [];
  var taskElements = taskList.children;

  for (var i = 0; i < taskElements.length; i++) {
    var taskElement = taskElements[i];
    var taskText = taskElement.querySelector(".task-text");
    var checkbox = taskElement.querySelector("input[type='checkbox']");

    if (taskText && checkbox) {
      tasks.push({
        text: taskText.textContent,
        completed: checkbox.checked,
        highPriority: hasClass(taskElement, 'high-priority')
      });
    }
  }

  return tasks;
}

function updateUndoRedoButtons() {
  var undoBtn = document.getElementById('undo-btn');
  var redoBtn = document.getElementById('redo-btn');
  var hasUndo = undoStack.length > 0;
  var hasRedo = redoStack.length > 0;
  var anyStep = hasUndo || hasRedo;

  // The two share one card: it shows while there is a step either way, and
  // the button with no step stays in place, greyed, so the card keeps its shape.
  if (undoBtn) {
    undoBtn.style.display = anyStep ? 'block' : 'none';
    undoBtn.disabled = !hasUndo;
    // Arrow, word, count. On a phone the stylesheet hides the word: the card
    // sits beside the routine's name and has to stay narrow.
    undoBtn.innerHTML = LITE_ICONS.undo + '<span class="undo-redo-word">Undo</span>' +
      (hasUndo ? '<span class="undo-redo-count">' + undoStack.length + '</span>' : '');
    undoBtn.setAttribute('aria-label', hasUndo ? 'Undo last action (' + countOf(undoStack.length, 'step') + ')' : 'Nothing to undo');
    // The tooltip: in a narrow header the button is an arrow and a count, with no word.
    undoBtn.title = hasUndo ? 'Undo' : 'Nothing to undo';
    if (undoBtn.parentNode) {
      if (anyStep) {
        addClass(undoBtn.parentNode, 'has-steps');
      } else {
        removeClass(undoBtn.parentNode, 'has-steps');
      }
    }
  }

  if (redoBtn) {
    redoBtn.style.display = anyStep ? 'block' : 'none';
    redoBtn.disabled = !hasRedo;
    redoBtn.innerHTML = LITE_ICONS.redo + '<span class="undo-redo-word">Redo</span>' +
      (hasRedo ? '<span class="undo-redo-count">' + redoStack.length + '</span>' : '');
    redoBtn.setAttribute('aria-label', hasRedo ? 'Redo last undone action (' + countOf(redoStack.length, 'step') + ')' : 'Nothing to redo');
    redoBtn.title = hasRedo ? 'Redo' : 'Nothing to redo';
  }
}


// ✅ ADD these missing functions:

// Every undo step remembers the mode it was made in. Undo and Redo go back
// to that mode in two cases:
//  - the step WAS a change of mode (a finished list switched to Auto Cycle,
//    which resets it): undoing the reset undoes the switch;
//  - the list as restored is finished, and the mode is now Auto Cycle but was
//    not then. A finished list never sits in Auto Cycle otherwise, and there
//    is no button there to move it on. (Reported: finish a cycle in Manual
//    Cycle, check a task, switch to Auto Cycle, Undo twice.)
// Otherwise the mode is left alone: someone who changed mode on purpose and
// then undoes a check keeps the mode they chose.
function restoreModeForStep(state) {
  if (!state || !state.mode || !_applyModeFromUndo) return;
  var now = getCurrentCycleMode();
  if (state.mode === now) return;
  var wasAuto = state.mode === 'auto' || state.mode === 'auto-cycle';
  if (state.modeStep || (!wasAuto && allTasksCompleteInAutoMode())) {
    _applyModeFromUndo(state.mode);
  }
}

function performUndo() {
  if (undoStack.length === 0) {
    showNotification('Nothing to undo', 'info');
    return;
  }
  
  // ✅ An auto-cycle reset may still be waiting out its celebration delay;
  // undoing the final check must cancel it, or it fires after the undo.
  cancelPendingAutoReset();

  // Save current state to redo stack
  var currentState = {
    action: 'redo',
    timestamp: Date.now(),
    tasks: getCurrentTasksState(),
    stats: getStatsState(),
    mode: getCurrentCycleMode()
  };
  redoStack.push(currentState);
  
  // Get previous state
  var previousState = undoStack.pop();
  
  // A step that was a change of mode: Redo is one too.
  if (previousState.modeStep) currentState.modeStep = true;

  // Restore previous state
  restoreTasksState(previousState.tasks);
  restoreStatsState(previousState.stats);
  restoreModeForStep(previousState);
  
  // Update UI
  updateUndoRedoButtons();
  updateProgressBar();
  checkCompleteAllButton();
  autoSave();
  
}

function performRedo() {
  if (redoStack.length === 0) {
    showNotification('Nothing to redo', 'info');
    return;
  }
  
  cancelPendingAutoReset();

  // Save current state to undo stack
  var currentState = {
    action: 'undo',
    timestamp: Date.now(),
    tasks: getCurrentTasksState(),
    stats: getStatsState(),
    mode: getCurrentCycleMode()
  };
  undoStack.push(currentState);
  
  // Get next state
  var nextState = redoStack.pop();
  
  if (nextState.modeStep) currentState.modeStep = true;

  // Restore next state
  restoreTasksState(nextState.tasks);
  restoreStatsState(nextState.stats);
  restoreModeForStep(nextState);
  
  // Update UI
  updateUndoRedoButtons();
  updateProgressBar();
  checkCompleteAllButton();
  autoSave();
  
}

function restoreTasksState(tasksData) {
  if (!taskList || !Array.isArray(tasksData)) return;

  // Clear current tasks
  taskList.innerHTML = '';

  // Restore tasks
  for (var i = 0; i < tasksData.length; i++) {
    var task = tasksData[i];
    if (task.text) {
      // Pass highPriority as 5th argument (dueDate is 4th, pass null)
      addTask(task.text, task.completed, false, null, task.highPriority);
    }
  }

  // Update empty state visibility
  if (tasksData.length > 0) {
    hideEmptyState();
  } else {
    showEmptyState();
  }

}
// ==========================================
// 💬 FEEDBACK MODAL SYSTEM (ES5 Compatible)
// ==========================================

// ✅ FIXED setupFeedbackModal function - handle button click instead of form submit
function setupFeedbackModal() {
  var openFeedbackBtn = document.getElementById('open-feedback-modal');
  var feedbackModal = document.getElementById('feedback-modal');
  var closeFeedbackBtns = document.querySelectorAll('.close-feedback-modal');
  var submitButton = document.getElementById('submit-feedback'); // ✅ Get submit button directly
  var thankYouMessage = document.getElementById('thank-you-message');
  
  if (!openFeedbackBtn || !feedbackModal) {
    return;
  }
  
  // ✅ Open feedback modal
  openFeedbackBtn.addEventListener('click', function() {
    openFeedbackModal();
    closeMenu(); // Close main menu if open
  });
  
  // ✅ Close feedback modal handlers
  for (var i = 0; i < closeFeedbackBtns.length; i++) {
    closeFeedbackBtns[i].addEventListener('click', function() {
      closeFeedbackModal();
    });
  }
  
  // ✅ Close on background click
  feedbackModal.addEventListener('click', function(e) {
    if (e.target === feedbackModal) {
      closeFeedbackModal();
    }
  });
  
  // ✅ Close on Escape key
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' || e.keyCode === 27) {
      if (feedbackModal.style.display === 'flex') {
        closeFeedbackModal();
      }
    }
  });
  
  // ✅ FIXED: Handle submit button click instead of form submit
  if (submitButton) {
    submitButton.addEventListener('click', function(e) {
      e.preventDefault();
      handleFeedbackSubmission(e);
    });
  }
  
}

// ✅ Open feedback modal function
function openFeedbackModal() {
  var feedbackModal = document.getElementById('feedback-modal');
  var feedbackText = document.getElementById('feedback-text');
  var thankYouMessage = document.getElementById('thank-you-message');
  var feedbackForm = document.getElementById('feedback-form');
  
  if (feedbackModal) {
    // ✅ Reset modal state
    if (thankYouMessage) thankYouMessage.style.display = 'none';
    if (feedbackForm) feedbackForm.style.display = 'block';
    
    // ✅ Show modal
    _feedbackPreviousFocus = document.activeElement;
    feedbackModal.style.display = 'flex';
    
    // ✅ Focus on textarea for better UX
    if (feedbackText) {
      setTimeout(function() {
        try {
          feedbackText.focus();
        } catch (e) { /* focus refused: carry on */ }
      }, 100);
    }
    
  }
}

var _feedbackPreviousFocus = null;

// ✅ Close feedback modal function
function closeFeedbackModal() {
  var feedbackModal = document.getElementById('feedback-modal');
  
  if (feedbackModal) {
    var wasOpen = feedbackModal.style.display === 'flex';
    feedbackModal.style.display = 'none';
    if (wasOpen) restoreFocusTo(_feedbackPreviousFocus, document.getElementById('menu-button'));
    _feedbackPreviousFocus = null;
  }
}

// ✅ ENHANCED handleFeedbackSubmission to handle button clicks
function handleFeedbackSubmission(e) {
  if (e && e.preventDefault) {
    e.preventDefault();
  }
  
  var feedbackForm = document.getElementById('feedback-form');
  var submitButton = document.getElementById('submit-feedback');
  var thankYouMessage = document.getElementById('thank-you-message');
  var feedbackText = document.getElementById('feedback-text');
  
  if (!feedbackForm) {
    console.error('Feedback form not found');
    return;
  }
  
  
  // ✅ Validate input
  var messageText = feedbackText ? feedbackText.value.trim() : '';
  if (!messageText) {
    showNotification('Please enter your feedback before submitting', 'warning');
    return;
  }
  
  // ✅ Show loading state
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = 'Submitting...';
  }
  
  // ✅ Create form data (ES5 compatible)
  var formData;
  try {
    formData = new FormData(feedbackForm);
  } catch (fdError) {
    console.error('❌ Failed to create form data:', fdError);
    handleFeedbackError();
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = 'Submit';
    }
    return;
  }

  // ✅ Add additional data to match full version
  formData.append('subject', 'miniCycle Lite Feedback');
  formData.append('user_agent', navigator.userAgent);
  formData.append('timestamp', new Date().toISOString());
  formData.append('app_version', 'miniCycle Lite v1.0');


  // ✅ Submit using XMLHttpRequest (ES5 compatible)
  var xhr = new XMLHttpRequest();
  xhr.open('POST', feedbackForm.action, true);
  
  xhr.onreadystatechange = function() {
    try {

      if (xhr.readyState === 4) {
        // ✅ Reset button state
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = 'Submit';
        }

        if (xhr.status === 200) {
          // ✅ Success - hide form and show thank you message
          if (feedbackForm) feedbackForm.style.display = 'none';
          if (thankYouMessage) {
            thankYouMessage.style.display = 'block';
            thankYouMessage.textContent = 'Thank you for your feedback!';
          }

          // ✅ Clear the form for next time
          if (feedbackText) feedbackText.value = '';
          var emailInput = document.querySelector('input[name="email"]');
          if (emailInput) emailInput.value = '';


          // ✅ Auto-close modal after 3 seconds
          setTimeout(function() {
            closeFeedbackModal();
            // Reset form display for next time
            if (feedbackForm) feedbackForm.style.display = 'block';
            if (thankYouMessage) thankYouMessage.style.display = 'none';
          }, 3000);
        } else {
          console.error('❌ Feedback submission failed with status:', xhr.status);
          // ✅ Error
          handleFeedbackError();
        }
      }
    } catch (xhrError) {
      console.error('❌ Error in XHR callback:', xhrError);
      handleFeedbackError();
    }
  };
  
  xhr.onerror = function() {
    console.error('❌ Network error during feedback submission');
    // ✅ Network error
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = 'Submit';
    }
    handleFeedbackError();
  };
  
  // ✅ Send the form data
  try {
    xhr.send(formData);
  } catch (error) {
    console.error('❌ Failed to submit feedback:', error);
    handleFeedbackError();
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = 'Submit';
    }
  }
}

// ✅ Handle successful feedback submission
function handleFeedbackSuccess() {
  var feedbackForm = document.getElementById('feedback-form');
  var thankYouMessage = document.getElementById('thank-you-message');
  var feedbackText = document.getElementById('feedback-text');
  
  // ✅ Hide form and show thank you message
  if (feedbackForm) feedbackForm.style.display = 'none';
  if (thankYouMessage) {
    thankYouMessage.style.display = 'block';
    thankYouMessage.textContent = '';
    thankYouMessage.appendChild(document.createTextNode('Thank you for your feedback!'));
    thankYouMessage.appendChild(document.createElement('br'));
    thankYouMessage.appendChild(document.createTextNode('We appreciate your input.'));
  }
  
  // ✅ Clear the form for next time
  if (feedbackText) feedbackText.value = '';
  
  // ✅ Show success notification
  showNotification('Feedback sent successfully! Thank you!', 'success');
  
  // ✅ Auto-close modal after 3 seconds
  setTimeout(function() {
    closeFeedbackModal();
  }, 3000);
  
}

// ✅ Handle feedback submission error
function handleFeedbackError() {
  showNotification('Failed to send feedback. Please try again later.', 'error');

  var feedbackForm = document.getElementById('feedback-form');
  var thankYouMessage = document.getElementById('thank-you-message');

  // Hide the form so the error block has its own space (mirrors success path).
  // Same handler as the Chrome Edition.
  if (feedbackForm) feedbackForm.style.display = 'none';

  if (thankYouMessage) {
    thankYouMessage.className = 'feedback-error-block';
    thankYouMessage.style.display = 'block';
    thankYouMessage.style.color = ''; // clear any prior inline color
    thankYouMessage.innerHTML =
      '<div class="feedback-error-icon">' + LITE_ICONS.warning + '</div>' +
      '<div class="feedback-error-title">Failed to send feedback</div>' +
      '<div class="feedback-error-body">Please try again later or contact support.</div>';
  }

  console.error('❌ Failed to submit feedback');
}

// ✅ Add keyboard support for feedback modal
function setupFeedbackKeyboardSupport() {
  var feedbackText = document.getElementById('feedback-text');
  
  if (feedbackText) {
    // ✅ Ctrl+Enter to submit (like many apps)
    feedbackText.addEventListener('keydown', function(e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'Enter' || e.keyCode === 13)) {
        e.preventDefault();
        var submitButton = document.getElementById('submit-feedback');
        if (submitButton && !submitButton.disabled) {
          submitButton.click();
        }
      }
    });
  }
}

// ==========================================
// 📊 STATS PANEL FUNCTIONS
// ==========================================





// ✅ Enhanced navigation setup function (ES5 compliant):
function setupEnhancedNavigation() {
  var slideLeft = document.getElementById('slide-left');
  var slideRight = document.getElementById('slide-right');
  var dots = document.querySelectorAll('.navigation-dots .dot');
  
  // ✅ Slide arrow handlers
  if (slideRight) {
    slideRight.addEventListener('click', function() {
      showStatsPanel();
      updateNavigationState();
    });
    
    // ✅ ES5-compatible keyboard support
    slideRight.addEventListener('keydown', function(e) {
      var keyCode = e.keyCode || e.which;
      if (keyCode === 13 || keyCode === 32) { // Enter or Space
        e.preventDefault();
        showStatsPanel();
        updateNavigationState();
      }
    });
  }
  
  if (slideLeft) {
    slideLeft.addEventListener('click', function() {
      showTaskView();
      updateNavigationState();
    });
    
    // ✅ ES5-compatible keyboard support
    slideLeft.addEventListener('keydown', function(e) {
      var keyCode = e.keyCode || e.which;
      if (keyCode === 13 || keyCode === 32) { // Enter or Space
        e.preventDefault();
        showTaskView();
        updateNavigationState();
      }
    });
  }
  
  // ✅ Navigation dots handlers (ES5 compliant)
  for (var i = 0; i < dots.length; i++) {
    // ✅ Use IIFE to capture dot variable properly
    (function(dot) {
      dot.addEventListener('click', function() {
        var view = dot.getAttribute('data-view');
        if (view === 'tasks') {
          showTaskView();
        } else if (view === 'stats') {
          showStatsPanel();
        }
        updateNavigationState();
      });
      
      // ✅ ES5-compatible keyboard support for dots
      dot.addEventListener('keydown', function(e) {
        var keyCode = e.keyCode || e.which;
        if (keyCode === 13 || keyCode === 32) { // Enter or Space
          e.preventDefault();
          var view = dot.getAttribute('data-view');
          if (view === 'tasks') {
            showTaskView();
          } else if (view === 'stats') {
            showStatsPanel();
          }
          updateNavigationState();
        }
      });
    })(dots[i]);
  }
  
}

// ✅ ENHANCED updateNavigationState function with better mobile detection
function updateNavigationState() {
  var statsPanel = document.getElementById("stats-panel");
  var taskView = document.getElementById("task-view");
  var slideLeft = document.getElementById('slide-left');
  var slideRight = document.getElementById('slide-right');
  var dots = document.querySelectorAll('.navigation-dots .dot');
  
  // ✅ IMPROVED: Use multiple methods to determine current view
  var isStatsView = false;
  var isTaskView = false;
  
  if (statsPanel && taskView) {
    // ✅ Method 1: Check computed styles (more reliable)
    var statsDisplay = window.getComputedStyle ? 
      window.getComputedStyle(statsPanel).display : 
      statsPanel.currentStyle.display;
      
    var taskDisplay = window.getComputedStyle ? 
      window.getComputedStyle(taskView).display : 
      taskView.currentStyle.display;
    
    // ✅ Method 2: Check classes
    var statsHasShow = hasClass(statsPanel, 'show');
    var taskHasShow = hasClass(taskView, 'show');
    
    // ✅ Method 3: Check visibility and opacity
    var statsVisible = statsPanel.style.display !== 'none' && 
      statsPanel.offsetWidth > 0 && 
      statsPanel.offsetHeight > 0;
    var taskVisible = taskView.style.display !== 'none' && 
      taskView.offsetWidth > 0 && 
      taskView.offsetHeight > 0;
    
    // ✅ Method 4: Check z-index or position for mobile
    var statsZIndex = parseInt(window.getComputedStyle ? 
      window.getComputedStyle(statsPanel).zIndex : 
      statsPanel.currentStyle.zIndex) || 0;
    var taskZIndex = parseInt(window.getComputedStyle ? 
      window.getComputedStyle(taskView).zIndex : 
      taskView.currentStyle.zIndex) || 0;
    
    // ✅ COMBINED LOGIC: Use multiple indicators to determine active view
    isStatsView = (
      statsHasShow || 
      (statsVisible && !hasClass(statsPanel, 'hide')) ||
      (statsDisplay !== 'none' && !hasClass(statsPanel, 'hide'))
    ) && !hasClass(statsPanel, 'hide');
    
    isTaskView = (
      taskHasShow || 
      (taskVisible && !hasClass(taskView, 'hide')) ||
      (taskDisplay !== 'none' && !hasClass(taskView, 'hide'))
    ) && !hasClass(taskView, 'hide');
    
    // ✅ FALLBACK: If both or neither are detected as active, default to task view
    if ((!isStatsView && !isTaskView) || (isStatsView && isTaskView)) {
      
      // Check transform positions as final fallback
      var statsTransform = window.getComputedStyle ? 
        window.getComputedStyle(statsPanel).transform : '';
      var taskTransform = window.getComputedStyle ? 
        window.getComputedStyle(taskView).transform : '';
      
      // If stats panel is translated off-screen to the right, task view is active
      if (statsTransform.indexOf('translate') !== -1 && statsTransform.indexOf('200%') !== -1) {
        isTaskView = true;
        isStatsView = false;
      }
      // If task view is translated off-screen to the left, stats view is active  
      else if (taskTransform.indexOf('translate') !== -1 && taskTransform.indexOf('-200%') !== -1) {
        isStatsView = true;
        isTaskView = false;
      }
      // Default to task view
      else {
        isTaskView = true;
        isStatsView = false;
      }
    }
  }
  
  // ✅ DEBUG: Log the detection results
  
  // ✅ Update slide arrows visibility and states
  if (slideLeft && slideRight) {
    if (isStatsView) {
      // On stats view - show slideLeft (now on RIGHT side), hide slideRight
      slideLeft.style.display = 'block';
      slideRight.style.display = 'none';
      slideLeft.setAttribute('aria-pressed', 'false');
      slideLeft.setAttribute('aria-label', 'Go back to tasks');
    } else {
      // On task view - show slideRight (now on LEFT side), hide slideLeft
      slideRight.style.display = 'block';
      slideLeft.style.display = 'none';
      slideRight.setAttribute('aria-pressed', 'false');
      slideRight.setAttribute('aria-label', 'View statistics');
    }
  }
  
  // ✅ ENHANCED: Update navigation dots with better mobile handling
  for (var i = 0; i < dots.length; i++) {
    var dot = dots[i];
    var view = dot.getAttribute('data-view');
    
    // ✅ Clear all existing states first
    removeClass(dot, 'active');
    removeClass(dot, 'inactive');
    
    if ((view === 'stats' && isStatsView) || (view === 'tasks' && isTaskView)) {
      // ✅ Active dot
      addClass(dot, 'active');
      dot.setAttribute('aria-selected', 'true');
      dot.setAttribute('tabindex', '0');
      dot.setAttribute('aria-label', view + ' view - currently active');
      
      // ✅ MOBILE: Force visual update
    } else {
      // ✅ Inactive dot
      addClass(dot, 'inactive');
      dot.setAttribute('aria-selected', 'false');
      dot.setAttribute('tabindex', '-1');
      dot.setAttribute('aria-label', view + ' view - click to activate');
      
      // ✅ MOBILE: Force visual reset
    }
  }
  
  // ✅ MOBILE-SPECIFIC: Force a repaint
  if (window.innerWidth <= 768) {
    setTimeout(function() {
      // Force browser repaint by accessing offsetHeight
      for (var i = 0; i < dots.length; i++) {
        dots[i].offsetHeight;
      }
    }, 10);
  }
  
}
// ✅ ENHANCED forceNavigationUpdate function
function forceNavigationUpdate() {
  setTimeout(function() {
    updateNavigationState();
    
    // ✅ MOBILE: Force visual updates by directly manipulating styles
    if (window.innerWidth <= 768) {
      var dots = document.querySelectorAll('.navigation-dots .dot');
      for (var i = 0; i < dots.length; i++) {
        var dot = dots[i];
        var view = dot.getAttribute('data-view');
        
        // ✅ Force remove all classes first
        removeClass(dot, 'active');
        removeClass(dot, 'inactive');
        
        // ✅ Determine if this dot should be active
        var shouldBeActive = false;
        if (view === 'stats') {
          var statsPanel = document.getElementById("stats-panel");
          shouldBeActive = statsPanel && hasClass(statsPanel, 'show');
        } else if (view === 'tasks') {
          var taskView = document.getElementById("task-view");
          shouldBeActive = taskView && hasClass(taskView, 'show');
        }
        
        // ✅ Apply the correct state with forced styles
        if (shouldBeActive) {
          addClass(dot, 'active');
          // ✅ FORCE the visual update
        } else {
          addClass(dot, 'inactive');
          // ✅ FORCE the visual reset
        }
      }
      
      // ✅ Triple-check with extra delay on mobile
      setTimeout(function() {
        updateNavigationState();
      }, 100);
    }
  }, 50);
}


// ✅ showStatsPanel function:
function showStatsPanel() {
  var statsPanel = document.getElementById("stats-panel");
  var taskView = document.getElementById("task-view");
  
  if (statsPanel && taskView) {
    // ✅ IE-compatible class management
    removeClass(statsPanel, 'hide');
    addClass(statsPanel, 'show');
    removeClass(taskView, 'show');
    addClass(taskView, 'hide');
    addClass(document.body, 'stats-view');
    closeModeMenu(false);
    syncTopSpace();
    window.scrollTo(0, 0); // each view starts at its top
    var statsRoutineTitle = document.getElementById('stats-routine-title');
    var routineTitle = document.getElementById('mini-cycle-title');
    if (statsRoutineTitle && routineTitle) {
      statsRoutineTitle.textContent = routineTitle.textContent || 'My Tasks';
    }
    
    updateStats();
    
    // ✅ Use the enhanced update function
    forceNavigationUpdate();
    
  }
}

// ==========================================
// 🔧 UTILITY FUNCTIONS
// ==========================================

// IE-compatible closest() polyfill
function closestParent(element, selector) {
  if (element.closest) return element.closest(selector);
  var el = element;
  while (el && el !== document) {
    var matches = el.matches || el.msMatchesSelector || el.webkitMatchesSelector;
    if (matches && matches.call(el, selector)) return el;
    el = el.parentElement || el.parentNode;
  }
  return null;
}

// IE-compatible classList toggle
function toggleClass(element, className) {
  if (hasClass(element, className)) {
    removeClass(element, className);
  } else {
    addClass(element, className);
  }
}

// IE-compatible classList methods
function addClass(element, className) {
  if (element.classList) {
    element.classList.add(className);
  } else {
    element.className += ' ' + className;
  }
}

function removeClass(element, className) {
  if (element.classList) {
    element.classList.remove(className);
  } else {
    element.className = element.className.replace(new RegExp('(^|\\b)' + className.split(' ').join('|') + '(\\b|$)', 'gi'), ' ');
  }
}

function hasClass(element, className) {
  if (element.classList) {
    return element.classList.contains(className);
  } else {
    return new RegExp('(^| )' + className + '( |$)', 'gi').test(element.className);
  }
}

// ==========================================
// 🚀 ENHANCED ERROR HANDLING
// ==========================================

window.addEventListener('error', function(e) {
  console.error('💥 JavaScript Error:', e.error);
  showNotification('An error occurred. Please refresh the page.', 'error');
});

// ==========================================
// 📱 BACK BUTTON HANDLER
// ==========================================


// ✅ ADD this function to show enhanced empty state
// What the empty list says depends on the mode: only Auto Cycle resets by
// itself, and a To-Do list is not a routine at all.
var EMPTY_STATE_TEXT = {
  'auto-cycle': 'Add the steps of a routine you repeat. Check them all off, and the list resets by itself for next time.',
  'manual-cycle': 'Add the steps of a routine you repeat. Check them off, then press Start New Cycle to reset the list.',
  'todo-mode': 'Add the things you need to do. Check them off, then press Clear Completed to remove them.'
};

function updateEmptyStateForMode() {
  var subtitle = document.getElementById('empty-state-subtitle');
  if (!subtitle) return;
  var selector = document.getElementById('mode-selector');
  var mode = selector ? selector.value : 'auto-cycle';
  subtitle.textContent = EMPTY_STATE_TEXT[mode] || EMPTY_STATE_TEXT['auto-cycle'];
}

function showEmptyState() {
  if (!taskList) return;

  // ✅ Only show empty state if there are truly no tasks
  if (taskList.children.length > 0) return;

  // ✅ Check if empty state already exists - prevent duplicates
  var existingEmptyState = document.getElementById('empty-state');
  if (existingEmptyState) {
    return;
  }

  // ✅ Create empty state container
  var emptyState = document.createElement('div');
  emptyState.id = 'empty-state';
  emptyState.className = 'empty-state';
  
  emptyState.innerHTML = [
    '<div class="empty-state-content">',
      // The header above already says "No tasks yet": this says what to do.
      '<h2 class="empty-state-title">Start your list</h2>',
      '<p id="empty-state-subtitle" class="empty-state-subtitle"></p>',
      // The way in, right here: on a wide screen the dock's Add task button
      // is a long way off. (Tips on dragging and Stats are in Help; someone
      // with no tasks has no use for them yet.)
      '<button type="button" id="empty-state-add" class="done-adding-btn empty-state-add">Add your first task</button>',
      '<p class="lite-info-text">',
        'This is the Lite version: one list, built for speed on any device.',
      '</p>',
    '</div>'
  ].join('');
  
  // ✅ Insert empty state before the task list
  if (!taskList.parentNode) return;
  taskList.parentNode.insertBefore(emptyState, taskList);
  updateEmptyStateForMode();
  var firstTaskBtn = document.getElementById('empty-state-add');
  var dockAddBtn = document.getElementById('open-add-task-modal');
  if (firstTaskBtn && dockAddBtn) {
    firstTaskBtn.addEventListener('click', function() { dockAddBtn.click(); });
  }
  
}

// ✅ ADD function to hide empty state
function hideEmptyState() {
  // ✅ Remove ALL empty states (in case duplicates exist)
  var emptyStates = document.querySelectorAll('#empty-state, .empty-state');
  for (var i = 0; i < emptyStates.length; i++) {
    if (emptyStates[i] && emptyStates[i].parentNode) {
      emptyStates[i].parentNode.removeChild(emptyStates[i]);
    }
  }
}

setTimeout(function() {
  try { showEmptyState(); } catch (e) { console.warn('⚠️ Empty state error:', e); }
}, 1000);

// ============================================
// LOADING SPINNER CONTROL
// ============================================

// Hide initial app loader when app is ready
setTimeout(function() {
  try {
    var appLoader = document.getElementById('app-loader');
    if (appLoader) {
      addClass(appLoader, 'fade-out');
      setTimeout(function() {
        if (appLoader) appLoader.style.display = 'none';
      }, 500);
    }
  } catch (e) { console.warn('⚠️ App loader error:', e); }
}, 500);

/**
 * Shows the loading overlay with optional custom message (ES5 compatible)
 * @param {string} message - Custom loading message (optional)
 */
window.showLoader = function(message) {
  var msg = message || 'Processing...';
  var overlay = document.getElementById('loading-overlay');
  var textElement = overlay ? overlay.querySelector('.loading-spinner-text') : null;

  if (overlay) {
    if (textElement && msg) {
      textElement.textContent = msg;
    }
    addClass(overlay, 'active');
  }
};

/**
 * Hides the loading overlay (ES5 compatible)
 */
window.hideLoader = function() {
  var overlay = document.getElementById('loading-overlay');
  if (overlay) {
    removeClass(overlay, 'active');
  }
};

/**
 * Wraps an operation with loading indicator (ES5 compatible, no async/await)
 * @param {Function} callback - Function to execute
 * @param {string} message - Loading message to display
 */
window.withLoader = function(callback, message) {
  var msg = message || 'Processing...';
  try {
    window.showLoader(msg);
    var result = callback();
    return result;
  } finally {
    window.hideLoader();
  }
};


// ==========================================
// ➕ ADD TASK MODAL SYSTEM
// ==========================================

var pendingModalTasks = [];

function setupAddTaskModal() {
  var openModalBtn = document.getElementById('open-add-task-modal');
  var modal = document.getElementById('add-task-modal');
  var closeModalBtn = document.getElementById('close-add-task-modal');
  var overlay = modal ? modal.querySelector('.add-task-modal-overlay') : null;
  var modalInput = document.getElementById('modalTaskInput');
  var modalAddBtn = document.getElementById('modalAddTask');
  var doneBtn = document.getElementById('done-adding-tasks');
  var addedTasksList = document.getElementById('added-tasks-list');
  var tasksAddedCount = document.getElementById('tasks-added-count');

  if (!openModalBtn || !modal) {
    return;
  }


  // ✅ Open modal
  openModalBtn.addEventListener('click', function() {
    openAddTaskModal();
  });

  // ✅ Close modal - X button: backs out (see dismissAddTaskModal)
  if (closeModalBtn) {
    closeModalBtn.addEventListener('click', function() {
      dismissAddTaskModal();
    });
  }

  // ✅ Close modal - overlay click: backs out too
  if (overlay) {
    overlay.addEventListener('click', function() {
      dismissAddTaskModal();
    });
  }

  // ✅ Done button - close and add tasks
  if (doneBtn) {
    doneBtn.addEventListener('click', function() {
      closeAddTaskModal(true);
    });
  }

  // ✅ Add task button in modal
  if (modalAddBtn) {
    modalAddBtn.addEventListener('click', function() {
      addTaskToModalList();
    });
  }

  // ✅ Enter key to add task in modal
  if (modalInput) {
    // The Done button counts what is in the box as well: keep it current.
    modalInput.addEventListener('input', updateModalTaskCount);
    modalInput.addEventListener('keyup', updateModalTaskCount);

    modalInput.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' || e.keyCode === 13) {
        e.preventDefault();
        addTaskToModalList();
      }
      // Escape is handled once, on the window (below).
    });
  }

  // ✅ Focus trap for accessibility — Tab/Shift+Tab stays inside modal
  modal.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' || e.keyCode === 27) {
      e.preventDefault();
      dismissAddTaskModal();
      return;
    }
    if (e.key === 'Tab' || e.keyCode === 9) {
      var focusable = modal.querySelectorAll('input:not([type="hidden"]), button:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (focusable.length === 0) return;
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
  });
}

var _addTaskModalPreviousFocus = null;

function openAddTaskModal() {
  var modal = document.getElementById('add-task-modal');
  var modalInput = document.getElementById('modalTaskInput');
  var addedTasksList = document.getElementById('added-tasks-list');
  var tasksAddedCount = document.getElementById('tasks-added-count');

  if (!modal) return;

  // ✅ Save current focus for restoration on close
  _addTaskModalPreviousFocus = document.activeElement;

  // ✅ Reset state
  pendingModalTasks = [];
  if (addedTasksList) addedTasksList.innerHTML = '';
  if (tasksAddedCount) tasksAddedCount.textContent = '';
  if (modalInput) modalInput.value = '';
  updateModalTaskCount();

  // ✅ Show modal
  modal.style.display = 'flex';

  // ✅ Focus input after animation
  setTimeout(function() {
    if (modalInput) {
      try { modalInput.focus(); } catch (e) {}
    }
  }, 100);

  // ✅ Prevent body scroll
  document.body.style.overflow = 'hidden';

}

// Backing out of Add Tasks: Escape, the X, or a press outside. Nothing is
// added. (All three used to SAVE, so Escape put a half-typed task on the
// list: Dec 2026 review.) With something entered it asks first, so a slip
// does not throw away a list just typed. Only the bottom button adds.
function dismissAddTaskModal() {
  var modal = document.getElementById('add-task-modal');
  var modalInput = document.getElementById('modalTaskInput');
  if (!modal || !isShown(modal)) return;
  var total = getModalTaskTotal();
  if (total === 0) {
    closeAddTaskModal(false);
    return;
  }
  // "Keep editing" gives focus back to where it was: make that the window.
  if (modalInput && !modal.contains(document.activeElement)) {
    try { modalInput.focus(); } catch (e) {}
  }
  showConfirmModal({
    title: total === 1 ? 'Discard this task?' : 'Discard ' + total + ' tasks?',
    message: total === 1 ? 'It has not been added to your list.' : 'They have not been added to your list.',
    confirmText: 'Discard',
    cancelText: 'Keep editing',
    danger: true
  }, function() {
    closeAddTaskModal(false);
  });
}

function closeAddTaskModal(addTasks) {
  var modal = document.getElementById('add-task-modal');
  var modalInput = document.getElementById('modalTaskInput');

  if (!modal) return;

  // A task still in the box is added too. Closing used to throw it away without
  // a word: type a task, press Done, and it was gone. (Press Add to enter
  // several; the last one does not need it.)
  if (addTasks && modalInput && modalInput.value.replace(/^\s+|\s+$/g, '')) {
    addTaskToModalList();
  }

  // ✅ Add pending tasks to the actual task list
  if (addTasks && pendingModalTasks.length > 0) {
    takeOtherTabsListNow(); // add to the list as another tab last saved it
    saveUndoState('add');

    for (var i = 0; i < pendingModalTasks.length; i++) {
      addTask(pendingModalTasks[i], false, false);
    }

    // ✅ Save after all tasks added
    autoSave();

    // ✅ Hide empty state if it was showing
    hideEmptyState();

    // Added from the Stats page: go to the list, where the new tasks are.
    if (hasClass(document.body, 'stats-view')) showTaskView();
  }

  // ✅ Reset state
  pendingModalTasks = [];

  // ✅ Hide modal
  modal.style.display = 'none';

  // ✅ Restore body scroll
  document.body.style.overflow = '';

  // ✅ Clear input
  if (modalInput) modalInput.value = '';

  // ✅ Restore focus to the element that opened the modal (the empty state's
  // button is gone once a task exists: then the dock's Add task button)
  restoreFocusTo(_addTaskModalPreviousFocus, document.getElementById('open-add-task-modal'));
  _addTaskModalPreviousFocus = null;

}

function addTaskToModalList() {
  var modalInput = document.getElementById('modalTaskInput');
  var addedTasksList = document.getElementById('added-tasks-list');
  var tasksAddedCount = document.getElementById('tasks-added-count');

  if (!modalInput) return;

  var taskText = modalInput.value.trim();

  if (!taskText) {
    showNotification('Please enter a task', 'warning');
    return;
  }

  // ✅ Check task limit
  var currentTasks = taskList ? taskList.children.length : 0;
  if (currentTasks + pendingModalTasks.length >= TASK_LIMIT) {
    showNotification('Maximum ' + TASK_LIMIT + ' tasks allowed', 'warning');
    return;
  }

  // ✅ Clean the text
  var cleanText = taskText.replace(/\s+/g, ' ').substring(0, 100);

  // ✅ Check for duplicates in pending list
  for (var i = 0; i < pendingModalTasks.length; i++) {
    if (pendingModalTasks[i].toLowerCase() === cleanText.toLowerCase()) {
      showNotification('Task already in list', 'warning');
      return;
    }
  }

  // ✅ Add to pending list
  pendingModalTasks.push(cleanText);

  // ✅ Create visual item in modal
  if (addedTasksList) {
    var taskItem = document.createElement('div');
    taskItem.className = 'modal-added-task-item';
    taskItem.setAttribute('role', 'listitem');

    var taskSpan = document.createElement('span');
    taskSpan.className = 'modal-task-text';
    taskSpan.textContent = cleanText;

    var removeBtn = document.createElement('button');
    removeBtn.className = 'modal-task-remove';
    removeBtn.innerHTML = LITE_ICONS.close;
    removeBtn.setAttribute('aria-label', 'Remove task');
    removeBtn.setAttribute('data-index', pendingModalTasks.length - 1);

    removeBtn.addEventListener('click', function() {
      var index = parseInt(this.getAttribute('data-index'), 10);
      removeTaskFromModalList(index, this.parentNode);
    });

    taskItem.appendChild(taskSpan);
    taskItem.appendChild(removeBtn);
    addedTasksList.appendChild(taskItem);

    // ✅ Scroll to bottom of list
    addedTasksList.scrollTop = addedTasksList.scrollHeight;
  }

  // ✅ Clear input and refocus. Before the count: the count includes what is
  // in the box, so counting first counted the task just added twice (two
  // added, box empty, and the button said "Add 3 tasks").
  modalInput.value = '';
  modalInput.focus();

  // ✅ Update count
  updateModalTaskCount();

}

function removeTaskFromModalList(index, element) {
  // ✅ Remove from array
  if (index >= 0 && index < pendingModalTasks.length) {
    pendingModalTasks.splice(index, 1);
  }

  // ✅ Remove visual element
  if (element && element.parentNode) {
    element.parentNode.removeChild(element);
  }

  // ✅ Reindex remaining remove buttons
  var addedTasksList = document.getElementById('added-tasks-list');
  if (addedTasksList) {
    var items = addedTasksList.querySelectorAll('.modal-task-remove');
    for (var i = 0; i < items.length; i++) {
      items[i].setAttribute('data-index', i);
    }
  }

  // ✅ Update count
  updateModalTaskCount();

}

// Add Tasks counts what closing it will add: the tasks on its list plus one
// still in the box. The line and the button use the same number. ("1 task
// ready to add" beside "Add 2 tasks" was two counts of two different things.)
function getModalTaskTotal() {
  var modalInput = document.getElementById('modalTaskInput');
  var typed = modalInput && modalInput.value.replace(/^\s+|\s+$/g, '') ? 1 : 0;
  return pendingModalTasks.length + typed;
}

// A task can be 100 characters. The box stops there without a word, so the
// count appears for the last twenty, and turns red for the last ten as the
// Edit Task window's does. Not before: most tasks are a few words.
var ADD_TASK_MAX_LENGTH = 100;
var ADD_TASK_COUNT_FROM = 80;

function updateAddTaskCharCount() {
  var input = document.getElementById('modalTaskInput');
  var counter = document.getElementById('add-task-char-count');
  if (!input || !counter) return;
  var length = input.value.length;
  if (length < ADD_TASK_COUNT_FROM) {
    counter.style.display = 'none';
    counter.textContent = '';
    removeClass(counter, 'edit-task-char-count-warn');
    return;
  }
  counter.textContent = length + ' / ' + ADD_TASK_MAX_LENGTH;
  counter.style.display = 'block';
  if (length >= ADD_TASK_MAX_LENGTH - 10) {
    addClass(counter, 'edit-task-char-count-warn');
  } else {
    removeClass(counter, 'edit-task-char-count-warn');
  }
}

function updateModalTaskCount() {
  updateAddTaskCharCount();
  var tasksAddedCount = document.getElementById('tasks-added-count');
  var total = getModalTaskTotal();
  if (tasksAddedCount) {
    tasksAddedCount.textContent = total === 0 ? '' : total + ' task' + (total === 1 ? '' : 's') + ' ready to add';
  }
  updateDoneButtonLabel();
}

// The button that closes Add Tasks says what it will do: "Add 3 tasks", or
// "Done" when there is nothing to add. (Enter and Add put a task on the list
// above; this button saves them.)
function updateDoneButtonLabel() {
  var doneBtn = document.getElementById('done-adding-tasks');
  if (!doneBtn) return;
  var total = getModalTaskTotal();
  doneBtn.textContent = total === 0 ? 'Done' : 'Add ' + total + ' task' + (total === 1 ? '' : 's');
}

// End of miniCycle-lite-scripts.js