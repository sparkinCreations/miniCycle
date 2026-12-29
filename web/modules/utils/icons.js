/**
 * @file icons.js
 * @description SVG icon registry — inline SVGs replacing Font Awesome for better performance.
 * Icons are based on Font Awesome 6 Free (CC BY 4.0).
 * @module utils/icons
 */

/**
 * SVG icon registry — maps icon names to SVG markup strings.
 * Used via innerHTML for trusted static content (never with user data).
 * xmlns attribute is required for innerHTML insertion to work properly.
 * @type {Object<string, string>}
 */
const ICONS = {
    // Info circle - used for info buttons
    'info-circle': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M256 512A256 256 0 1 0 256 0a256 256 0 1 0 0 512zM216 336h24V272H216c-13.3 0-24-10.7-24-24s10.7-24 24-24h48c13.3 0 24 10.7 24 24v88h8c13.3 0 24 10.7 24 24s-10.7 24-24 24H216c-13.3 0-24-10.7-24-24s10.7-24 24-24zm40-208a32 32 0 1 1 0 64 32 32 0 1 1 0-64z"/></svg>',

    // Door ajar - the Welcome Screen entry. A threshold you pass through, which
    // is what that surface is: you enter it and leave through one of its actions.
    //
    // Three parts, and it needs all three. Drop any one and it stops reading as a
    // door at the size it ACTUALLY renders (22px in the menu row - measured, not
    // assumed; judging these at 16px sends you to the wrong answer):
    //
    //   1. FRAME - the second path is a hollow rectangle (fill-rule evenodd), an
    //      opening the panel is hinged into. Without it the panel is just a
    //      tapered blob beside a bar; earlier versions shipped exactly that and
    //      read as a flag, or as a pause button when the taper was weak.
    //   2. PERSPECTIVE TAPER - the panel's free edge (left) is taller than its
    //      hinge edge (right), so the silhouette is non-rectangular and the panel
    //      reads as swung toward the viewer. Deliberately hard for that reason.
    //   3. KNOB - punched as a CUTOUT in the panel path via fill-rule evenodd,
    //      not drawn as a filled circle. A filled knob would need its own colour
    //      and these icons are currentColor-only, so it would break on any theme
    //      whose menu background is not the one it was picked against. As a hole
    //      it inherits the background for free. It lands ~2px wide at 22px, which
    //      is enough - a knob on a bare rectangle was unreadable, but a knob on a
    //      tapered panel inside a frame survives.
    //
    // No arrow, on purpose: the arrow is what turns a door into "sign out". This
    // means threshold, not exit.
    'door-ajar': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path fill-rule="evenodd" d="M56 24 L272 96 V416 L56 488 Z M108 236 a26 26 0 1 0 0 52 a26 26 0 1 0 0 -52 Z"/><path fill-rule="evenodd" d="M272 72 H448 V440 H272 Z M312 112 H408 V440 H312 Z"/></svg>',

    // Lightbulb - the Tips entry. Built from primitives (circle + two rounded
    // base bands) rather than a traced glyph, same approach as play/pause below:
    // exact at any size, nothing to get subtly wrong from memory. The app already
    // brands tips with a bulb (the boot strip's "Tip" header), so the metaphor is
    // established. fa-info-circle was used here first and collided with the
    // About trigger, which is the same icon.
    'lightbulb': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><circle cx="256" cy="196" r="124"/><rect x="192" y="300" width="128" height="44" rx="14"/><rect x="210" y="358" width="92" height="40" rx="18"/></svg>',

    // Play / Pause - tip archive carousel transport controls.
    // Plain geometry rather than a traced Font Awesome glyph: both shapes are
    // exact at any size and there is no path to get subtly wrong. Bars and
    // triangle are centred on the 512 box (pause pair spans 152-360; the play
    // triangle's centroid sits slightly left of centre, the usual optical
    // correction for a right-pointing triangle).
    'play': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M144 96 L144 416 L400 256 Z"/></svg>',
    'pause': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><rect x="152" y="96" width="72" height="320" rx="16"/><rect x="288" y="96" width="72" height="320" rx="16"/></svg>',

    // Plus - used for add buttons
    'plus': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" fill="currentColor"><path d="M256 80c0-17.7-14.3-32-32-32s-32 14.3-32 32V224H48c-17.7 0-32 14.3-32 32s14.3 32 32 32H192V432c0 17.7 14.3 32 32 32s32-14.3 32-32V288H400c17.7 0 32-14.3 32-32s-14.3-32-32-32H256V80z"/></svg>',

    // Times/X - used for close/cancel buttons
    'times': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 512" fill="currentColor"><path d="M342.6 150.6c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L192 210.7 86.6 105.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3L146.7 256 41.4 361.4c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L192 301.3 297.4 406.6c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3L237.3 256 342.6 150.6z"/></svg>',

    // Star - solid star icon
    'star': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 576 512" fill="currentColor"><path d="M316.9 18C311.6 7 300.4 0 288.1 0s-23.4 7-28.8 18L195 150.3 51.4 171.5c-12 1.8-22 10.2-25.7 21.7s-.7 24.2 7.9 32.7L137.8 329 113.2 474.7c-2 12 3 24.2 12.9 31.3s23 8 33.8 2.3l128.3-68.5 128.3 68.5c10.8 5.7 23.9 4.9 33.8-2.3s14.9-19.3 12.9-31.3L438.5 329 542.7 225.9c8.6-8.5 11.7-21.2 7.9-32.7s-13.7-19.9-25.7-21.7L381.2 150.3 316.9 18z"/></svg>',

    // Sparkles - used for new routine
    'sparkles': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4M22 5h-4M4 17v2M5 18H3"/></svg>',

    // Folder and Cards - the two ways to open routines, so they are never
    // confused: 'folder' is the Open Routine LIST (the routine button's icon
    // since it shipped), 'cards' is BROWSE ROUTINES: one card in front with
    // one peeking each side, as its Cards layout shows them (the user's drawing,
    // Oct 2026 — the old stacked pair read as "copy"). Fill-only on purpose: `.routine-switcher-btn svg` sets
    // `fill`, which would fill in a stroked outline.
    'folder': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
    'cards': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M9 2h6a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zm.5 2A1.5 1.5 0 0 0 8 5.5v13A1.5 1.5 0 0 0 9.5 20h5a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 14.5 4z"/><path fill-rule="evenodd" d="M6 6H4.5A3 3 0 0 0 1.5 9v6a3 3 0 0 0 3 3H6v-2H4.5a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1H6zm12 0h1.5a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H18v-2h1.5a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H18z"/></svg>',

    // Search (magnifying glass) - Browse Routines' search
    'search': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor" aria-hidden="true"><path d="M416 208c0 45.9-14.9 88.3-40 122.7L502.6 457.4c12.5 12.5 12.5 32.8 0 45.3s-32.8 12.5-45.3 0L330.7 376c-34.4 25.2-76.8 40-122.7 40C93.1 416 0 322.9 0 208S93.1 0 208 0S416 93.1 416 208zM208 352a144 144 0 1 0 0-288 144 144 0 1 0 0 288z"/></svg>',

    // Grid - Browse Routines' grid layout (beside 'cards' for its card layout)
    'grid': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.8"/><rect x="13" y="3" width="8" height="8" rx="1.8"/><rect x="3" y="13" width="8" height="8" rx="1.8"/><rect x="13" y="13" width="8" height="8" rx="1.8"/></svg>',

    // Folder open - used for open routine
    'folder-open': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 576 512" fill="currentColor"><path d="M88.7 223.8L0 375.8V96C0 60.7 28.7 32 64 32H181.5c17 0 33.3 6.7 45.3 18.7l26.5 26.5c12 12 28.3 18.7 45.3 18.7H416c35.3 0 64 28.7 64 64v32H144c-22.8 0-43.8 12.1-55.3 31.8zM534.7 272.8c8.8 15.5 8.2 34.5-1.4 49.4S508.4 352 490.7 352H64c-17.7 0-32-14.3-32-32V379.8L123.3 256H490.7c11.5 0 22.2 6.2 27.9 16.3l16.1 .5z"/></svg>',

    // Copy - used for duplicate
    'copy': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" fill="currentColor"><path d="M208 0H332.1c12.7 0 24.9 5.1 33.9 14.1l67.9 67.9c9 9 14.1 21.2 14.1 33.9V336c0 26.5-21.5 48-48 48H208c-26.5 0-48-21.5-48-48V48c0-26.5 21.5-48 48-48zM48 128h80v64H64V448H256V416h64v48c0 26.5-21.5 48-48 48H48c-26.5 0-48-21.5-48-48V176c0-26.5 21.5-48 48-48z"/></svg>',

    // File download - used for download routine
    'file-download': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 512" fill="currentColor"><path d="M64 0C28.7 0 0 28.7 0 64V448c0 35.3 28.7 64 64 64H320c35.3 0 64-28.7 64-64V160H256c-17.7 0-32-14.3-32-32V0H64zM256 0V128H384L256 0zM216 232V334.1l31-31c9.4-9.4 24.6-9.4 33.9 0s9.4 24.6 0 33.9l-72 72c-9.4 9.4-24.6 9.4-33.9 0l-72-72c-9.4-9.4-9.4-24.6 0-33.9s24.6-9.4 33.9 0l31 31V232c0-13.3 10.7-24 24-24s24 10.7 24 24z"/></svg>',

    // File upload - used for import routine
    'file-upload': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 512" fill="currentColor"><path d="M64 0C28.7 0 0 28.7 0 64V448c0 35.3 28.7 64 64 64H320c35.3 0 64-28.7 64-64V160H256c-17.7 0-32-14.3-32-32V0H64zM256 0V128H384L256 0zM216 408c0 13.3-10.7 24-24 24s-24-10.7-24-24V305.9l-31 31c-9.4 9.4-24.6 9.4-33.9 0s-9.4-24.6 0-33.9l72-72c9.4-9.4 24.6-9.4 33.9 0l72 72c9.4 9.4 9.4 24.6 0 33.9s-24.6 9.4-33.9 0l-31-31V408z"/></svg>',

    // Eraser - used for uncheck all
    'eraser': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 576 512" fill="currentColor"><path d="M290.7 57.4L57.4 290.7c-25 25-25 65.5 0 90.5l80 80c12 12 28.3 18.7 45.3 18.7H288h9.4H512c17.7 0 32-14.3 32-32s-14.3-32-32-32H387.9L518.6 285.3c25-25 25-65.5 0-90.5L381.3 57.4c-25-25-65.5-25-90.5 0zM297.4 416H288l-105.4 0-80-80L227.3 211.3 364.7 348.7 297.4 416z"/></svg>',

    // Trash - used for delete
    'trash': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" fill="currentColor"><path d="M135.2 17.7L128 32H32C14.3 32 0 46.3 0 64S14.3 96 32 96H416c17.7 0 32-14.3 32-32s-14.3-32-32-32H320l-7.2-14.3C307.4 6.8 296.3 0 284.2 0H163.8c-12.1 0-23.2 6.8-28.6 17.7zM416 128H32L53.2 467c1.6 25.3 22.6 45 47.9 45H346.9c25.3 0 46.3-19.7 47.9-45L416 128z"/></svg>',

    // Bell - used for reminders
    'bell': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" fill="currentColor"><path d="M224 0c-17.7 0-32 14.3-32 32V51.2C119 66 64 130.6 64 208v18.8c0 47-17.3 92.4-48.5 127.6l-7.4 8.3c-8.4 9.4-10.4 22.9-5.3 34.4S19.4 416 32 416H416c12.6 0 24-7.4 29.2-18.9s3.1-25-5.3-34.4l-7.4-8.3C401.3 319.2 384 273.9 384 226.8V208c0-77.4-55-142-128-156.8V32c0-17.7-14.3-32-32-32zm45.3 493.3c12-12 18.7-28.3 18.7-45.3H224 160c0 17 6.7 33.3 18.7 45.3s28.3 18.7 45.3 18.7s33.3-6.7 45.3-18.7z"/></svg>',

    // Comment - used for feedback
    'comment': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M512 240c0 114.9-114.6 208-256 208c-37.1 0-72.3-6.4-104.1-17.9c-11.9 8.7-31.3 20.6-54.3 30.6C73.6 471.1 44.7 480 16 480c-6.5 0-12.3-3.9-14.8-9.9c-2.5-6-1.1-12.8 3.4-17.4l0 0 0 0 0 0 0 0 .3-.3c.3-.3 .7-.7 1.3-1.4c1.1-1.2 2.8-3.1 4.9-5.7c4.1-5 9.6-12.4 15.2-21.6c10-16.6 19.5-38.4 21.4-62.9C17.7 326.8 0 285.1 0 240C0 125.1 114.6 32 256 32s256 93.1 256 208z"/></svg>',

    // Book - used for user manual
    'book': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" fill="currentColor"><path d="M96 0C43 0 0 43 0 96V416c0 53 43 96 96 96H384h32c17.7 0 32-14.3 32-32s-14.3-32-32-32V384c17.7 0 32-14.3 32-32V32c0-17.7-14.3-32-32-32H384 96zm0 384H352v64H96c-17.7 0-32-14.3-32-32s14.3-32 32-32zm32-240c0-8.8 7.2-16 16-16H336c8.8 0 16 7.2 16 16s-7.2 16-16 16H144c-8.8 0-16-7.2-16-16zm16 48H336c8.8 0 16 7.2 16 16s-7.2 16-16 16H144c-8.8 0-16-7.2-16-16s7.2-16 16-16z"/></svg>',
    'keyboard': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M18 13h.01M10 13h4M7 16h10"/></svg>',

    // Cog/Gear - used for settings
    'cog': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M495.9 166.6c3.2 8.7 .5 18.4-6.4 24.6l-43.3 39.4c1.1 8.3 1.7 16.8 1.7 25.4s-.6 17.1-1.7 25.4l43.3 39.4c6.9 6.2 9.6 15.9 6.4 24.6c-4.4 11.9-9.7 23.3-15.8 34.3l-4.7 8.1c-6.6 11-14 21.4-22.1 31.2c-5.9 7.2-15.7 9.6-24.5 6.8l-55.7-17.7c-13.4 10.3-28.2 18.9-44 25.4l-12.5 57.1c-2 9.1-9 16.3-18.2 17.8c-13.8 2.3-28 3.5-42.5 3.5s-28.7-1.2-42.5-3.5c-9.2-1.5-16.2-8.7-18.2-17.8l-12.5-57.1c-15.8-6.5-30.6-15.1-44-25.4L83.1 425.9c-8.8 2.8-18.6 .3-24.5-6.8c-8.1-9.8-15.5-20.2-22.1-31.2l-4.7-8.1c-6.1-11-11.4-22.4-15.8-34.3c-3.2-8.7-.5-18.4 6.4-24.6l43.3-39.4C64.6 273.1 64 264.6 64 256s.6-17.1 1.7-25.4L22.4 191.2c-6.9-6.2-9.6-15.9-6.4-24.6c4.4-11.9 9.7-23.3 15.8-34.3l4.7-8.1c6.6-11 14-21.4 22.1-31.2c5.9-7.2 15.7-9.6 24.5-6.8l55.7 17.7c13.4-10.3 28.2-18.9 44-25.4l12.5-57.1c2-9.1 9-16.3 18.2-17.8C227.3 1.2 241.5 0 256 0s28.7 1.2 42.5 3.5c9.2 1.5 16.2 8.7 18.2 17.8l12.5 57.1c15.8 6.5 30.6 15.1 44 25.4l55.7-17.7c8.8-2.8 18.6-.3 24.5 6.8c8.1 9.8 15.5 20.2 22.1 31.2l4.7 8.1c6.1 11 11.4 22.4 15.8 34.3zM256 336a80 80 0 1 0 0-160 80 80 0 1 0 0 160z"/></svg>',

    // Palette - used for themes
    'palette': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M512 256c0 .9 0 1.8 0 2.7c-.4 36.5-33.6 61.3-70.1 61.3H344c-26.5 0-48 21.5-48 48c0 3.4 .4 6.7 1 9.9c2.1 10.2 6.5 20 10.8 29.9c6.1 13.8 12.1 27.5 12.1 42c0 31.8-21.6 60.7-53.4 62c-3.5 .1-7 .2-10.6 .2C114.6 512 0 397.4 0 256S114.6 0 256 0S512 114.6 512 256zM128 288a32 32 0 1 0 -64 0 32 32 0 1 0 64 0zm0-96a32 32 0 1 0 0-64 32 32 0 1 0 0 64zM288 96a32 32 0 1 0 -64 0 32 32 0 1 0 64 0zm96 96a32 32 0 1 0 0-64 32 32 0 1 0 0 64z"/></svg>',

    // Gamepad - used for games
    'puzzle-piece': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M192 104.8c0-9.2-5.8-17.3-13.2-22.8C167.2 73.3 160 61.3 160 48c0-26.5 28.7-48 64-48s64 21.5 64 48c0 13.3-7.2 25.3-18.8 34c-7.4 5.5-13.2 13.6-13.2 22.8c0 12.8 10.4 23.2 23.2 23.2H336c26.5 0 48 21.5 48 48v56.8c0 12.8 10.4 23.2 23.2 23.2c9.2 0 17.3-5.8 22.8-13.2c8.7-11.6 20.7-18.8 34-18.8c26.5 0 48 28.7 48 64s-21.5 64-48 64c-13.3 0-25.3-7.2-34-18.8c-5.5-7.4-13.6-13.2-22.8-13.2c-12.8 0-23.2 10.4-23.2 23.2V464c0 26.5-21.5 48-48 48H279.2c-12.8 0-23.2-10.4-23.2-23.2c0-9.2 5.8-17.3 13.2-22.8c11.6-8.7 18.8-20.7 18.8-34c0-26.5-28.7-48-64-48s-64 21.5-64 48c0 13.3 7.2 25.3 18.8 34c7.4 5.5 13.2 13.6 13.2 22.8c0 12.8-10.4 23.2-23.2 23.2H48c-26.5 0-48-21.5-48-48V343.2C0 330.4 10.4 320 23.2 320c9.2 0 17.3 5.8 22.8 13.2C54.7 344.8 66.7 352 80 352c26.5 0 48-28.7 48-64s-21.5-64-48-64c-13.3 0-25.3 7.2-34 18.8C40.5 250.2 32.4 256 23.2 256C10.4 256 0 245.6 0 232.8V176c0-26.5 21.5-48 48-48H168.8c12.8 0 23.2-10.4 23.2-23.2z"/></svg>',
    // The Quick Actions view arrows (were the text characters ◀ ▶, which some
    // devices draw as emoji; Dec 2026).
    'caret-left': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 512" fill="currentColor"><path d="M9.4 278.6c-12.5-12.5-12.5-32.8 0-45.3l128-128c9.2-9.2 22.9-11.9 34.9-6.9s19.8 16.6 19.8 29.6l0 256c0 12.9-7.8 24.6-19.8 29.6s-25.7 2.2-34.9-6.9l-128-128z"/></svg>',
    'caret-right': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 512" fill="currentColor"><path d="M246.6 278.6c12.5-12.5 12.5-32.8 0-45.3l-128-128c-9.2-9.2-22.9-11.9-34.9-6.9s-19.8 16.6-19.8 29.6l0 256c0 12.9 7.8 24.6 19.8 29.6s25.7 2.2 34.9-6.9l128-128z"/></svg>',
    'gamepad': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 512" fill="currentColor"><path d="M192 64C86 64 0 150 0 256S86 448 192 448H448c106 0 192-86 192-192s-86-192-192-192H192zM496 168a40 40 0 1 1 0 80 40 40 0 1 1 0-80zM392 304a40 40 0 1 1 80 0 40 40 0 1 1 -80 0zM168 200c0-13.3 10.7-24 24-24s24 10.7 24 24v32h32c13.3 0 24 10.7 24 24s-10.7 24-24 24H216v32c0 13.3-10.7 24-24 24s-24-10.7-24-24V280H136c-13.3 0-24-10.7-24-24s10.7-24 24-24h32V200z"/></svg>',

    // Repeat - used for recurring
    'repeat': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M0 224c0 17.7 14.3 32 32 32s32-14.3 32-32c0-53 43-96 96-96H320v32c0 12.9 7.8 24.6 19.8 29.6s25.7 2.2 34.9-6.9l64-64c12.5-12.5 12.5-32.8 0-45.3l-64-64c-9.2-9.2-22.9-11.9-34.9-6.9S320 19.1 320 32V64H160C71.6 64 0 135.6 0 224zm512 64c0-17.7-14.3-32-32-32s-32 14.3-32 32c0 53-43 96-96 96H192V352c0-12.9-7.8-24.6-19.8-29.6s-25.7-2.2-34.9 6.9l-64 64c-12.5 12.5-12.5 32.8 0 45.3l64 64c9.2 9.2 22.9 11.9 34.9 6.9s19.8-16.6 19.8-29.6V448H352c88.4 0 160-71.6 160-160z"/></svg>',

    // Edit/Pen - used for rename
    'edit': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M471.6 21.7c-21.9-21.9-57.3-21.9-79.2 0L362.3 51.7l97.9 97.9 30.1-30.1c21.9-21.9 21.9-57.3 0-79.2L471.6 21.7zm-299.2 220c-6.1 6.1-10.8 13.6-13.5 21.9l-29.6 88.8c-2.9 8.6-.6 18.1 5.8 24.6s15.9 8.7 24.6 5.8l88.8-29.6c8.2-2.7 15.7-7.4 21.9-13.5L437.7 172.3 339.7 74.3 172.4 241.7zM96 64C43 64 0 107 0 160V416c0 53 43 96 96 96H352c53 0 96-43 96-96V320c0-17.7-14.3-32-32-32s-32 14.3-32 32v96c0 17.7-14.3 32-32 32H96c-17.7 0-32-14.3-32-32V160c0-17.7 14.3-32 32-32h96c17.7 0 32-14.3 32-32s-14.3-32-32-32H96z"/></svg>',

    // Sync/Refresh - used for sync (thin/light stroke style)
    'sync-alt': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2v6h-6"/><path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M3 22v-6h6"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/></svg>',

    // Exclamation triangle - used for priority
    'exclamation-triangle': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M256 32c14.2 0 27.3 7.5 34.5 19.8l216 368c7.3 12.4 7.3 27.7 .2 40.1S480.9 480 466.7 480H45.3c-14.2 0-27.3-7.5-34.5-19.8s-7.3-27.7-.2-40.1l216-368C233.9 39.5 241.8 32 256 32zm0 128c-13.3 0-24 10.7-24 24V296c0 13.3 10.7 24 24 24s24-10.7 24-24V184c0-13.3-10.7-24-24-24zm32 224a32 32 0 1 0 -64 0 32 32 0 1 0 64 0z"/></svg>',

    // Calendar - used for due date
    'calendar-alt': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" fill="currentColor"><path d="M152 24c0-13.3-10.7-24-24-24s-24 10.7-24 24V64H64C28.7 64 0 92.7 0 128v16 48V448c0 35.3 28.7 64 64 64H384c35.3 0 64-28.7 64-64V192 144 128c0-35.3-28.7-64-64-64H344V24c0-13.3-10.7-24-24-24s-24 10.7-24 24V64H152V24zM48 192H400V448c0 8.8-7.2 16-16 16H64c-8.8 0-16-7.2-16-16V192z"/></svg>',

    // Chevron down - used for collapsible sections
    'chevron-down': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M233.4 406.6c12.5 12.5 32.8 12.5 45.3 0l192-192c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L256 338.7 86.6 169.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l192 192z"/></svg>',

    // Sliders - used for task options customizer
    'sliders-h': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M0 416c0 17.7 14.3 32 32 32l54.7 0c12.3 28.3 40.5 48 73.3 48s61-19.7 73.3-48L480 448c17.7 0 32-14.3 32-32s-14.3-32-32-32l-246.7 0c-12.3-28.3-40.5-48-73.3-48s-61 19.7-73.3 48L32 384c-17.7 0-32 14.3-32 32zm128 0a32 32 0 1 1 64 0 32 32 0 1 1 -64 0zM320 256a32 32 0 1 1 64 0 32 32 0 1 1 -64 0zm32-80c-32.8 0-61 19.7-73.3 48L32 224c-17.7 0-32 14.3-32 32s14.3 32 32 32l246.7 0c12.3 28.3 40.5 48 73.3 48s61-19.7 73.3-48l54.7 0c17.7 0 32-14.3 32-32s-14.3-32-32-32l-54.7 0c-12.3-28.3-40.5-48-73.3-48zM192 128a32 32 0 1 1 0-64 32 32 0 1 1 0 64zm73.3-64C253 35.7 224.8 16 192 16s-61 19.7-73.3 48L32 64C14.3 64 0 78.3 0 96s14.3 32 32 32l86.7 0c12.3 28.3 40.5 48 73.3 48s61-19.7 73.3-48L480 128c17.7 0 32-14.3 32-32s-14.3-32-32-32L265.3 64z"/></svg>',

    // Eyedropper (eye-dropper) - Preferences → Buttons & Progress, the section
    // that picks the colour of the buttons and progress bar. Its own icon since
    // Dec 2026: palette (Quick Themes), droplet (pattern opacity) and the brush
    // (the window's title) are taken in that window. FA 6.7.2 Free.
    'eye-dropper': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M341.6 29.2L240.1 130.8l-9.4-9.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l160 160c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3l-9.4-9.4L482.8 170.4c39-39 39-102.2 0-141.1s-102.2-39-141.1 0zM55.4 323.3c-15 15-23.4 35.4-23.4 56.6l0 42.4L5.4 462.2c-8.5 12.7-6.8 29.6 4 40.4s27.7 12.5 40.4 4L89.7 480l42.4 0c21.2 0 41.6-8.4 56.6-23.4L309.4 335.9l-45.3-45.3L143.4 411.3c-3 3-7.1 4.7-11.3 4.7L96 416l0-36.1c0-4.2 1.7-8.3 4.7-11.3L221.4 247.9l-45.3-45.3L55.4 323.3z"/></svg>',

    // Toggle switch (toggle-on) - Settings → Behavior, a section of on/off
    // switches. It shared the sliders icon with Global and Buttons & Progress
    // until Dec 2026. FA 6.7.2 Free.
    'toggle-on': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 576 512" fill="currentColor"><path d="M192 64C86 64 0 150 0 256S86 448 192 448l192 0c106 0 192-86 192-192s-86-192-192-192L192 64zm192 96a96 96 0 1 1 0 192 96 96 0 1 1 0-192z"/></svg>',

    // Plus, slash, minus ("+/−") - Add or Remove Task Buttons: the Settings →
    // Display button, the Task Options window's title and its Quick Action. Plus
    // comes first everywhere this feature is named, like the "+/-" on every task
    // and in the main menu. Moved here from quickActionsManager's own map
    // (Dec 2026), which drew it minus-first.
    'plus-minus': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="1" y1="9" x2="7" y2="9"/><line x1="4" y1="6" x2="4" y2="12"/><line x1="9" y1="18" x2="15" y2="6"/><line x1="17" y1="15" x2="23" y2="15"/></svg>',

    // ── Personalization row icons (Dec 2026). A row shows what it changes; text
    // colour (font), solid-vs-glass and opacity (droplet) share one icon each
    // wherever they appear. All FA 6.7.2 Free.

    // Paint bucket (fill) - Personalization → App Background: the colour that fills
    // the app behind everything.
    'fill': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M86.6 9.4C74.1-3.1 53.9-3.1 41.4 9.4s-12.5 32.8 0 45.3L122.7 136 30.6 228.1c-37.5 37.5-37.5 98.3 0 135.8L148.1 481.4c37.5 37.5 98.3 37.5 135.8 0L474.3 290.9c28.1-28.1 28.1-73.7 0-101.8L322.9 37.7c-28.1-28.1-73.7-28.1-101.8 0L168 90.7 86.6 9.4zM168 181.3l49.4 49.4c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3L213.3 136l53.1-53.1c3.1-3.1 8.2-3.1 11.3 0L429.1 234.3c3.1 3.1 3.1 8.2 0 11.3L386.7 288 67.5 288c1.4-5.4 4.2-10.4 8.4-14.6L168 181.3z"/></svg>',

    // Half-filled circle - Personalization: every "Solid …" switch (solid colour
    // instead of see-through glass): Solid Background ×2, Solid Buttons.
    'circle-half-stroke': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M448 256c0-106-86-192-192-192l0 384c106 0 192-86 192-192zM0 256a256 256 0 1 1 512 0A256 256 0 1 1 0 256z"/></svg>',

    // Shapes - Personalization → Checkmark Style.
    'shapes': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M315.4 15.5C309.7 5.9 299.2 0 288 0s-21.7 5.9-27.4 15.5l-96 160c-5.9 9.9-6.1 22.2-.4 32.2s16.3 16.2 27.8 16.2l192 0c11.5 0 22.2-6.2 27.8-16.2s5.5-22.3-.4-32.2l-96-160zM288 312l0 144c0 22.1 17.9 40 40 40l144 0c22.1 0 40-17.9 40-40l0-144c0-22.1-17.9-40-40-40l-144 0c-22.1 0-40 17.9-40 40zM128 512a128 128 0 1 0 0-256 128 128 0 1 0 0 256z"/></svg>',

    // Tag - Personalization → Corner Button Labels (the captions under them).
    'tag': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" fill="currentColor"><path d="M0 80L0 229.5c0 17 6.7 33.3 18.7 45.3l176 176c25 25 65.5 25 90.5 0L418.7 317.3c25-25 25-65.5 0-90.5l-176-176c-12-12-28.3-18.7-45.3-18.7L48 32C21.5 32 0 53.5 0 80zm112 32a32 32 0 1 1 0 64 32 32 0 1 1 0-64z"/></svg>',

    // Progress bars - Personalization: both Progress Bar colours (Buttons &
    // Progress, Stats Panel). chart-bar stays the Stats Panel section's own.
    'bars-progress': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M448 160l-128 0 0-32 128 0 0 32zM48 64C21.5 64 0 85.5 0 112l0 64c0 26.5 21.5 48 48 48l416 0c26.5 0 48-21.5 48-48l0-64c0-26.5-21.5-48-48-48L48 64zM448 352l0 32-256 0 0-32 256 0zM48 288c-26.5 0-48 21.5-48 48l0 64c0 26.5 21.5 48 48 48l416 0c26.5 0 48-21.5 48-48l0-64c0-26.5-21.5-48-48-48L48 288z"/></svg>',

    // Award ribbon - Personalization → Celebration and Celebration Color (the
    // cycle-complete pop-up).
    'award': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 512" fill="currentColor"><path d="M173.8 5.5c11-7.3 25.4-7.3 36.4 0L228 17.2c6 3.9 13 5.8 20.1 5.4l21.3-1.3c13.2-.8 25.6 6.4 31.5 18.2l9.6 19.1c3.2 6.4 8.4 11.5 14.7 14.7L344.5 83c11.8 5.9 19 18.3 18.2 31.5l-1.3 21.3c-.4 7.1 1.5 14.2 5.4 20.1l11.8 17.8c7.3 11 7.3 25.4 0 36.4L366.8 228c-3.9 6-5.8 13-5.4 20.1l1.3 21.3c.8 13.2-6.4 25.6-18.2 31.5l-19.1 9.6c-6.4 3.2-11.5 8.4-14.7 14.7L301 344.5c-5.9 11.8-18.3 19-31.5 18.2l-21.3-1.3c-7.1-.4-14.2 1.5-20.1 5.4l-17.8 11.8c-11 7.3-25.4 7.3-36.4 0L156 366.8c-6-3.9-13-5.8-20.1-5.4l-21.3 1.3c-13.2 .8-25.6-6.4-31.5-18.2l-9.6-19.1c-3.2-6.4-8.4-11.5-14.7-14.7L39.5 301c-11.8-5.9-19-18.3-18.2-31.5l1.3-21.3c.4-7.1-1.5-14.2-5.4-20.1L5.5 210.2c-7.3-11-7.3-25.4 0-36.4L17.2 156c3.9-6 5.8-13 5.4-20.1l-1.3-21.3c-.8-13.2 6.4-25.6 18.2-31.5l19.1-9.6C65 70.2 70.2 65 73.4 58.6L83 39.5c5.9-11.8 18.3-19 31.5-18.2l21.3 1.3c7.1 .4 14.2-1.5 20.1-5.4L173.8 5.5zM272 192a80 80 0 1 0 -160 0 80 80 0 1 0 160 0zM1.3 441.8L44.4 339.3c.2 .1 .3 .2 .4 .4l9.6 19.1c11.7 23.2 36 37.3 62 35.8l21.3-1.3c.2 0 .5 0 .7 .2l17.8 11.8c5.1 3.3 10.5 5.9 16.1 7.7l-37.6 89.3c-2.3 5.5-7.4 9.2-13.3 9.7s-11.6-2.2-14.8-7.2L74.4 455.5l-56.1 8.3c-5.7 .8-11.4-1.5-15-6s-4.3-10.7-2.1-16zm248 60.4L211.7 413c5.6-1.8 11-4.3 16.1-7.7l17.8-11.8c.2-.1 .4-.2 .7-.2l21.3 1.3c26 1.5 50.3-12.6 62-35.8l9.6-19.1c.1-.2 .2-.3 .4-.4l43.2 102.5c2.2 5.3 1.4 11.4-2.1 16s-9.3 6.9-15 6l-56.1-8.3-32.2 49.2c-3.2 5-8.9 7.7-14.8 7.2s-11-4.3-13.3-9.7z"/></svg>',

    // Framed bar chart - Personalization → Stats Background (the panel's colour).
    'square-poll-vertical': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" fill="currentColor"><path d="M64 32C28.7 32 0 60.7 0 96L0 416c0 35.3 28.7 64 64 64l320 0c35.3 0 64-28.7 64-64l0-320c0-35.3-28.7-64-64-64L64 32zm64 192c17.7 0 32 14.3 32 32l0 96c0 17.7-14.3 32-32 32s-32-14.3-32-32l0-96c0-17.7 14.3-32 32-32zm64-64c0-17.7 14.3-32 32-32s32 14.3 32 32l0 192c0 17.7-14.3 32-32 32s-32-14.3-32-32l0-192zM320 288c17.7 0 32 14.3 32 32l0 32c0 17.7-14.3 32-32 32s-32-14.3-32-32l0-32c0-17.7 14.3-32 32-32z"/></svg>',

    // Circle with a dot - Personalization → Corner Button Color and Corner Button
    // Style: the round buttons in the bottom corners, one icon for both their rows
    // (the user's pick, Dec 2026).
    'circle-dot': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M256 512A256 256 0 1 0 256 0a256 256 0 1 0 0 512zm0-352a96 96 0 1 1 0 192 96 96 0 1 1 0-192z"/></svg>',

    // Paint brush - used for preferences
    'paint-brush': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 576 512" fill="currentColor"><path d="M339.3 367.1c27.3-3.9 51.9-19.4 67.2-42.9L568.2 74.1c12.6-19.5 9.4-45.3-7.6-61.2S517.7-4.4 499.1 9.6L262.4 187.2c-24 18-37.3 44.8-37.9 73.9L339.3 367.1zm-19.6 25.4l-116-104.4C143.9 290.3 96 339.6 96 400c0 3.9 .2 7.8 .6 11.6C98.4 429.1 86.4 448 68.8 448H64c-17.7 0-32 14.3-32 32s14.3 32 32 32H208c61.9 0 112-50.1 112-112c0-2.5-.1-5-.2-7.5z"/></svg>',

    // Mobile - used for lite version
    'mobile-alt': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 512" fill="currentColor"><path d="M16 64C16 28.7 44.7 0 80 0H304c35.3 0 64 28.7 64 64V448c0 35.3-28.7 64-64 64H80c-35.3 0-64-28.7-64-64V64zM224 448a32 32 0 1 0 -64 0 32 32 0 1 0 64 0zM304 64H80V384H304V64z"/></svg>',

    // Shield - used for privacy policy
    'shield-alt': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M256 0c4.6 0 9.2 1 13.4 2.9L457.7 82.8c22 9.3 38.4 31 38.3 57.2c-.5 99.2-41.3 280.7-213.6 363.2c-16.7 8-36.1 8-52.8 0C57.3 420.7 16.5 239.2 16 140c-.1-26.2 16.3-47.9 38.3-57.2L242.7 2.9C246.8 1 251.4 0 256 0z"/></svg>',

    // File alt - used for terms of service
    'file-alt': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 512" fill="currentColor"><path d="M64 0C28.7 0 0 28.7 0 64V448c0 35.3 28.7 64 64 64H320c35.3 0 64-28.7 64-64V160H256c-17.7 0-32-14.3-32-32V0H64zM256 0V128H384L256 0zM112 256H272c8.8 0 16 7.2 16 16s-7.2 16-16 16H112c-8.8 0-16-7.2-16-16s7.2-16 16-16zm0 64H272c8.8 0 16 7.2 16 16s-7.2 16-16 16H112c-8.8 0-16-7.2-16-16s7.2-16 16-16zm0 64H272c8.8 0 16 7.2 16 16s-7.2 16-16 16H112c-8.8 0-16-7.2-16-16s7.2-16 16-16z"/></svg>',

    // Universal access - used for accessibility
    'universal-access': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M0 256a256 256 0 1 1 512 0A256 256 0 1 1 0 256zm161.5-86.1c-12.2-5.2-26.3 .4-31.5 12.6s.4 26.3 12.6 31.5l11.9 5.1c17.3 7.4 35.2 12.9 53.6 16.3v50.1c0 4.3-.7 8.6-2.1 12.6l-28.7 86.1c-4.2 12.6 2.6 26.2 15.2 30.4s26.2-2.6 30.4-15.2l24.4-73.2c1.3-3.8 4.8-6.4 8.8-6.4s7.6 2.5 8.8 6.4l24.4 73.2c4.2 12.6 17.8 19.4 30.4 15.2s19.4-17.8 15.2-30.4l-28.7-86.1c-1.4-4.1-2.1-8.3-2.1-12.6V235.5c18.4-3.5 36.3-8.9 53.6-16.3l11.9-5.1c12.2-5.2 17.8-19.3 12.6-31.5s-19.3-17.8-31.5-12.6L338.7 175c-26.1 11.2-54.2 17-82.7 17s-56.5-5.8-82.7-17l-11.9-5.1zM256 160a40 40 0 1 0 0-80 40 40 0 1 0 0 80z"/></svg>',

    // Lock - used for security
    'lock': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" fill="currentColor"><path d="M144 144v48H304V144c0-44.2-35.8-80-80-80s-80 35.8-80 80zM80 192V144C80 64.5 144.5 0 224 0s144 64.5 144 144v48h16c35.3 0 64 28.7 64 64V448c0 35.3-28.7 64-64 64H64c-35.3 0-64-28.7-64-64V256c0-35.3 28.7-64 64-64H80z"/></svg>',

    // Share nodes - used for sharing routines/app
    'share-nodes': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" fill="currentColor"><path d="M352 224c53 0 96-43 96-96s-43-96-96-96s-96 43-96 96c0 4 .2 8 .7 11.9l-94.1 47C145.4 170.2 121.9 160 96 160c-53 0-96 43-96 96s43 96 96 96c25.9 0 49.4-10.2 66.6-26.9l94.1 47c-.5 3.9-.7 7.8-.7 11.9c0 53 43 96 96 96s96-43 96-96s-43-96-96-96c-25.9 0-49.4 10.2-66.6 26.9l-94.1-47c.5-3.9 .7-7.8 .7-11.9s-.2-8-.7-11.9l94.1-47C302.6 213.8 326.1 224 352 224z"/></svg>',

    // Expand (4 corner brackets) — enter focus mode. Stroke-based on a 16x16
    // viewBox so it scales cleanly at small sizes; matches the SVG used in
    // the main-menu "Enter Focus View" button for visual consistency.
    'expand': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg>',
    // Focus View entry: the expand brackets with an eye inside. Reads "look at
    // this, framed" rather than "make bigger" — the Chrome side panel also carries
    // an open-in-tab glyph, and two expand-shaped icons in one panel invited
    // mis-taps (Oct 2026). Drawn in the same 16-grid; rendered larger by CSS.
    'focusEye': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2 5.5V2h3.5M14 5.5V2h-3.5M2 10.5V14h3.5M14 10.5V14h-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/><path d="M3.6 8c1.3-2 2.8-3 4.4-3s3.1 1 4.4 3c-1.3 2-2.8 3-4.4 3S4.9 10 3.6 8z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><circle cx="8" cy="8" r="1.3" fill="currentColor"/></svg>',

    // Compress (inward-pointing brackets) — exit focus mode. Mirrors the
    // expand glyph: corners pulled inward to read as "collapse" / "exit".
    'ellipsis': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/></svg>',
    'compress': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg>',

    // Drag handle — 6-dot grip used by Task View Layout customization
    'drag-handle': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',

    // Route — used for reset/retake tours
    'route': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M512 96c0 50.2-59.1 125.1-84.6 155c-3.8 4.4-9.4 6.1-14.5 5L320 256c-17.7 0-32 14.3-32 32s14.3 32 32 32l96 0c53 0 96 43 96 96s-43 96-96 96l-276.4 0c8.7-9.9 19.3-22.6 30-36.8c6.3-8.4 12.8-17.6 19-27.2L416 448c17.7 0 32-14.3 32-32s-14.3-32-32-32l-96 0c-53 0-96-43-96-96s43-96 96-96l39.8 0c-21-31.5-39.8-67.7-39.8-96c0-53 43-96 96-96s96 43 96 96zM117.1 489.1c-3.8 4.3-7.2 8.1-10.1 11.3l-1.8 2-.2-.2c-6 4.6-14.6 4-20-1.8C59.8 473 0 402.5 0 352c0-53 43-96 96-96s96 43 96 96c0 30-21.1 67-43.5 97.9c-10.7 14.7-21.7 28-30.8 38.5l-.6 .7zM128 352a32 32 0 1 0 -64 0 32 32 0 1 0 64 0zM416 128a32 32 0 1 0 0-64 32 32 0 1 0 0 64z"/></svg>',

    // Compass — navigation/exploration icon
    'compass': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M256 512A256 256 0 1 0 256 0a256 256 0 1 0 0 512zm50.7-186.9L162.4 380.6c-19.4 7.5-38.5-11.6-31-31l55.5-144.3c3.3-8.5 9.9-15.1 18.4-18.4l144.3-55.5c19.4-7.5 38.5 11.6 31 31L325.1 306.7c-3.2 8.5-9.9 15.1-18.4 18.4zM288 256a32 32 0 1 0 -64 0 32 32 0 1 0 64 0z"/></svg>',

    // Flag — used for high priority tasks
    'flag': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" fill="currentColor"><path d="M64 32C64 14.3 49.7 0 32 0S0 14.3 0 32L0 64 0 368 0 480c0 17.7 14.3 32 32 32s32-14.3 32-32l0-128 64.3-16.1c41.1-10.3 84.6-5.5 122.5 13.4c44.2 22.1 95.5 24.8 141.7 7.4l34.7-13c12.5-4.7 20.8-16.6 20.8-30l0-247.7c0-23-24.2-38-44.8-27.7l-9.6 4.8c-46.3 23.2-100.8 23.2-147.1 0c-35.1-17.6-75.4-22-113.5-12.5L64 48l0-16z"/></svg>',

    // List — used for Routine Actions menu section header
    'list': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M40 48C26.7 48 16 58.7 16 72v48c0 13.3 10.7 24 24 24H88c13.3 0 24-10.7 24-24V72c0-13.3-10.7-24-24-24H40zM192 64c-17.7 0-32 14.3-32 32s14.3 32 32 32H480c17.7 0 32-14.3 32-32s-14.3-32-32-32H192zm0 160c-17.7 0-32 14.3-32 32s14.3 32 32 32H480c17.7 0 32-14.3 32-32s-14.3-32-32-32H192zm0 160c-17.7 0-32 14.3-32 32s14.3 32 32 32H480c17.7 0 32-14.3 32-32s-14.3-32-32-32H192zM16 232v48c0 13.3 10.7 24 24 24H88c13.3 0 24-10.7 24-24V232c0-13.3-10.7-24-24-24H40c-13.3 0-24 10.7-24 24zM40 368c-13.3 0-24 10.7-24 24v48c0 13.3 10.7 24 24 24H88c13.3 0 24-10.7 24-24V392c0-13.3-10.7-24-24-24H40z"/></svg>',

    // Check circle — used for Task Actions & Features menu section header
    'check-circle': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M256 512A256 256 0 1 0 256 0a256 256 0 1 0 0 512zM369 209L241 337c-9.4 9.4-24.6 9.4-33.9 0l-64-64c-9.4-9.4-9.4-24.6 0-33.9s24.6-9.4 33.9 0l47 47L335 175c9.4-9.4 24.6-9.4 33.9 0s9.4 24.6 0 33.9z"/></svg>',

    // Trophy — used for Rewards & Extras menu section header
    'trophy': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 576 512" fill="currentColor"><path d="M400 0H176c-26.5 0-48.1 21.8-47.1 48.2c.2 5.3 .4 10.6 .7 15.8H24C10.7 64 0 74.7 0 88c0 92.6 33.5 157 78.5 200.7c44.3 43.1 98.3 64.8 138.1 75.8c23.4 6.5 39.4 26 39.4 45.6c0 20.9-17 37.9-37.9 37.9H192c-17.7 0-32 14.3-32 32s14.3 32 32 32H384c17.7 0 32-14.3 32-32s-14.3-32-32-32H357.9C337 480 320 463 320 442.1c0-19.6 15.9-39.2 39.4-45.6c39.9-11 93.9-32.7 138.2-75.8C542.5 277 576 212.6 576 120c0-13.3-10.7-24-24-24H446.4c.4-5.2 .6-10.5 .7-15.8C448.1 21.8 426.5 0 400 0zM48.9 112h84.4c9.1 90.1 29.2 150.3 51.9 190.6c-24.9-11-50.8-26.5-73.2-48.3c-32-31.1-58-76-63-142.3zM464.1 254.3c-22.4 21.8-48.3 37.3-73.2 48.3c22.7-40.3 42.8-100.5 51.9-190.6h84.4c-5.1 66.3-31.1 111.2-63 142.3z"/></svg>',

    // Question circle — used for Help & Support menu section header
    'question-circle': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M464 256A208 208 0 1 1 48 256a208 208 0 1 1 416 0zM0 256a256 256 0 1 0 512 0A256 256 0 1 0 0 256zm169.8-90.7c7.9-22.3 29.1-37.3 52.8-37.3h58.3c34.9 0 63.1 28.3 63.1 63.1c0 22.6-12.1 43.5-31.7 54.8L280 264.4c-.2 13-10.9 23.6-24 23.6c-13.3 0-24-10.7-24-24V250.5c0-8.6 4.6-16.5 12.1-20.8l44.3-25.4c4.7-2.7 7.6-7.7 7.6-13.1c0-8.4-6.8-15.1-15.1-15.1H222.6c-3.4 0-6.4 2.1-7.5 5.3l-.4 1.2c-4.4 12.5-18.2 19-30.6 14.6s-19-18.2-14.6-30.6l.4-1.2zM224 352a32 32 0 1 1 64 0 32 32 0 1 1 -64 0z"/></svg>',

    // Balance scale — used for Legal & Info menu section header
    'balance-scale': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 512" fill="currentColor"><path d="M384 32H512c17.7 0 32 14.3 32 32s-14.3 32-32 32H398.4c-5.2 25.8-22.9 47.1-46.4 57.3V448H544c17.7 0 32 14.3 32 32s-14.3 32-32 32H352 320 96c-17.7 0-32-14.3-32-32s14.3-32 32-32H288V153.3c-23.5-10.3-41.2-31.6-46.4-57.3H128c-17.7 0-32-14.3-32-32s14.3-32 32-32H256c14.6-19.4 37.8-32 64-32s49.4 12.6 64 32zm55.6 288l-43.6-91.6L308.4 320H439.6zM496 384c-62.8 0-115.7-37.4-126.9-86.6c-2.6-11.4 1-22.8 6.7-32.9l59.7-125.4c5.1-10.7 15.8-17.1 27.6-17.1s22.5 6.4 27.6 17.1l59.7 125.4c5.7 10.1 9.2 21.5 6.7 32.9C611.7 346.6 558.8 384 496 384zM86.4 195.6L42.8 320H173.6L130 195.6zM126.7 124.5c5-10.6 15.6-17.4 27.4-17.4s22.4 6.8 27.4 17.4l66.4 138.7c4.7 10 7.6 21.1 4.6 32.5C242.5 343.7 191.6 384 144 384s-98.5-40.3-115.5-88.4c-3-11.4-.1-22.5 4.6-32.5L126.7 124.5z"/></svg>',

    // Scroll — used for Mode Info toggle in main menu (info about the current mode)
    // FA 6 Free Solid scroll path. Constructed from two rolls (left and right
    // ends of a horizontal scroll) connected by paper with two text lines.
    'scroll': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 576 512" fill="currentColor"><path d="M0 80c0 26.5 21.5 48 48 48l16 0V80c0-26.5-21.5-48-48-48S0 53.5 0 80zm112-48c10 13.4 16 30 16 48v304c0 35.3 28.7 64 64 64H448c0 35.3 28.7 64 64 64s64-28.7 64-64v-48c0-17.7-14.3-32-32-32H448V96c0-35.3-28.7-64-64-64H112zm272 96V384c0 17.7 14.3 32 32 32V160c-17.7 0-32-14.3-32-32zM192 192h160c8.8 0 16 7.2 16 16s-7.2 16-16 16H192c-8.8 0-16-7.2-16-16s7.2-16 16-16zm-16 96c0-8.8 7.2-16 16-16H320c8.8 0 16 7.2 16 16s-7.2 16-16 16H192c-8.8 0-16-7.2-16-16z"/></svg>',

    // ── Settings / diagnostics modal icons (completes the FA→SVG migration;
    //    these were the last 8 fa-* classes with no inline-SVG entry). FA 6 Free Solid.
    'clock': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M256 0a256 256 0 1 0 0 512A256 256 0 1 0 256 0zM232 120c0-13.3 10.7-24 24-24s24 10.7 24 24V243.2l81.7 54.4c11 7.4 14 22.3 6.7 33.3s-22.3 14-33.3 6.7l-92.4-61.6c-6.7-4.5-10.7-12-10.7-20V120z"/></svg>',
    // Hourglass — Task Timer's countdown (the Timer button and its time). FA 6 Free Solid hourglass-half.
    'hourglass': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 512" fill="currentColor"><path d="M32 0C14.3 0 0 14.3 0 32S14.3 64 32 64V75c0 42.4 16.9 83.1 46.9 113.1L146.7 256 78.9 323.9C48.9 353.9 32 394.6 32 437v11c-17.7 0-32 14.3-32 32s14.3 32 32 32H352c17.7 0 32-14.3 32-32s-14.3-32-32-32V437c0-42.4-16.9-83.1-46.9-113.1L237.3 256l67.9-67.9c30-30 46.9-70.7 46.9-113.1V64c17.7 0 32-14.3 32-32S369.7 0 352 0H32zM96 75V64H288V75c0 19-5.6 37.4-16 53H112c-10.3-15.6-16-34-16-53zm16 309c3.5-5.3 7.6-10.3 12.1-14.9L192 301.3l67.9 67.9c4.6 4.6 8.6 9.6 12.1 14.9H112z"/></svg>',
    'download': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M288 32c0-17.7-14.3-32-32-32s-32 14.3-32 32V274.7l-73.4-73.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l128 128c12.5 12.5 32.8 12.5 45.3 0l128-128c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L288 274.7V32zM64 352c-35.3 0-64 28.7-64 64v32c0 35.3 28.7 64 64 64H448c35.3 0 64-28.7 64-64V416c0-35.3-28.7-64-64-64H346.5l-45.3 45.3c-25 25-65.5 25-90.5 0L165.5 352H64zM432 456a24 24 0 1 1 0-48 24 24 0 1 1 0 48z"/></svg>',
    'upload': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M288 109.3L288 352c0 17.7-14.3 32-32 32s-32-14.3-32-32l0-242.7-73.4 73.4c-12.5 12.5-32.8 12.5-45.3 0s-12.5-32.8 0-45.3l128-128c12.5-12.5 32.8-12.5 45.3 0l128 128c12.5 12.5 12.5 32.8 0 45.3s-32.8 12.5-45.3 0L288 109.3zM64 352l128 0c0 35.3 28.7 64 64 64s64-28.7 64-64l128 0c35.3 0 64 28.7 64 64l0 32c0 35.3-28.7 64-64 64L64 512c-35.3 0-64-28.7-64-64l0-32c0-35.3 28.7-64 64-64zm368 56a24 24 0 1 0 -48 0 24 24 0 1 0 48 0z"/></svg>',
    'redo': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M463.5 224H472c13.3 0 24-10.7 24-24V72c0-9.7-5.8-18.5-14.8-22.2s-19.3-1.7-26.2 5.2L413.4 96.6c-87.6-86.5-228.7-86.2-315.8 1c-87.5 87.5-87.5 229.3 0 316.8s229.3 87.5 316.8 0c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0c-62.5 62.5-163.8 62.5-226.3 0s-62.5-163.8 0-226.3c62.2-62.2 162.7-62.5 225.3-1L327 183c-6.9 6.9-8.9 17.2-5.2 26.2s12.5 14.8 22.2 14.8H463.5z"/></svg>',
    'arrows-alt': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M278.6 9.4c-12.5-12.5-32.8-12.5-45.3 0l-64 64c-9.2 9.2-11.9 22.9-6.9 34.9s16.6 19.8 29.6 19.8h32v96H128V192c0-12.9-7.8-24.6-19.8-29.6s-25.7-2.2-34.9 6.9l-64 64c-12.5 12.5-12.5 32.8 0 45.3l64 64c9.2 9.2 22.9 11.9 34.9 6.9s19.8-16.6 19.8-29.6V288h96v96H192c-12.9 0-24.6 7.8-29.6 19.8s-2.2 25.7 6.9 34.9l64 64c12.5 12.5 32.8 12.5 45.3 0l64-64c9.2-9.2 11.9-22.9 6.9-34.9s-16.6-19.8-29.6-19.8H288V288h96v32c0 12.9 7.8 24.6 19.8 29.6s25.7 2.2 34.9-6.9l64-64c12.5-12.5 12.5-32.8 0-45.3l-64-64c-9.2-9.2-22.9-11.9-34.9-6.9s-19.8 16.6-19.8 29.6v32H288V128h32c12.9 0 24.6-7.8 29.6-19.8s2.2-25.7-6.9-34.9l-64-64z"/></svg>',
    'sync': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M105.1 202.6c7.7-21.8 20.2-42.3 37.8-59.8c62.5-62.5 163.8-62.5 226.3 0L386.3 160H336c-17.7 0-32 14.3-32 32s14.3 32 32 32H463.5c0 0 0 0 0 0h.4c17.7 0 32-14.3 32-32V64c0-17.7-14.3-32-32-32s-32 14.3-32 32v51.2L414.4 97.6c-87.5-87.5-229.3-87.5-316.8 0C73.2 122 55.6 150.7 44.8 181.4c-5.9 16.7 2.9 34.9 19.5 40.8s34.9-2.9 40.8-19.5zM39 289.3c-5 1.5-9.8 4.2-13.7 8.2c-4 4-6.7 8.8-8.1 14c-.3 1.2-.6 2.5-.8 3.8c-.3 1.7-.4 3.4-.4 5.1V448c0 17.7 14.3 32 32 32s32-14.3 32-32V396.9l17.6 17.5 0 0c87.5 87.4 229.3 87.4 316.7 0c24.4-24.4 42.1-53.1 52.9-83.7c5.9-16.7-2.9-34.9-19.5-40.8s-34.9 2.9-40.8 19.5c-7.7 21.8-20.2 42.3-37.8 59.8c-62.5 62.5-163.8 62.5-226.3 0l-.1-.1L125.6 352H176c17.7 0 32-14.3 32-32s-14.3-32-32-32H48.4c-1.6 0-3.2 .1-4.8 .3s-3.1 .5-4.6 1z"/></svg>',
    // Arrow rotating left - Undo (Personalization's Undo button). An SVG, not the
    // U+21A9 arrow it replaced: iOS draws that character as a blue emoji tile.
    'rotate-left': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M125.7 160H176c17.7 0 32 14.3 32 32s-14.3 32-32 32H48c-17.7 0-32-14.3-32-32V64c0-17.7 14.3-32 32-32s32 14.3 32 32v51.2L97.6 97.6c87.5-87.5 229.3-87.5 316.8 0s87.5 229.3 0 316.8s-229.3 87.5-316.8 0c-12.5-12.5-12.5-32.8 0-45.3s32.8-12.5 45.3 0c62.5 62.5 163.8 62.5 226.3 0s62.5-163.8 0-226.3s-163.8-62.5-226.3 0L125.7 160z"/></svg>',
    'history': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M75 75L41 41C25.9 25.9 0 36.6 0 57.9V168c0 13.3 10.7 24 24 24H134.1c21.4 0 32.1-25.9 17-41l-30.8-30.8C155 85.5 203 64 256 64c106 0 192 86 192 192s-86 192-192 192c-40.8 0-78.6-12.7-109.7-34.4c-14.5-10.1-34.4-6.6-44.6 7.9s-6.6 34.4 7.9 44.6C151.2 495 201.7 512 256 512c141.4 0 256-114.6 256-256S397.4 0 256 0C185.3 0 121.3 28.7 75 75zm181 53c-13.3 0-24 10.7-24 24V256c0 6.4 2.5 12.5 7 17l72 72c9.4 9.4 24.6 9.4 33.9 0s9.4-24.6 0-33.9l-65-65V152c0-13.3-10.7-24-24-24z"/></svg>',
    'flask': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" fill="currentColor"><path d="M288 0H160 128C110.3 0 96 14.3 96 32s14.3 32 32 32V196.8c0 11.8-3.3 23.5-9.5 33.5L10.3 406.2c-7.1 11.5-10.3 25-9.1 38.5C4.3 479 33.7 512 70.9 512H377.1c37.1 0 66.6-33 69.7-67.3c1.2-13.5-2-27-9.1-38.5L329.5 230.4c-6.2-10.1-9.5-21.7-9.5-33.5V64c17.7 0 32-14.3 32-32s-14.3-32-32-32H288zM192 196.8V64h64V196.8c0 23.7 6.6 46.9 19 67.1L309.5 320h-171L173 263.9c12.4-20.2 19-43.4 19-67.1z"/></svg>',
    'chart-bar': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M32 448h448v32H32zM64 288h64v144H64zm112-128h64v272h-64zm112 64h64v208h-64zm112-128h64v336h-64z"/></svg>',
    'chart-donut': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path fill-rule="evenodd" d="M256 48a208 208 0 1 1 0 416a208 208 0 1 1 0-416zm0 96a112 112 0 1 0 0 224a112 112 0 1 0 0-224z"/></svg>',
    'desktop': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path fill-rule="evenodd" d="M64 48h384a32 32 0 0 1 32 32v256a32 32 0 0 1-32 32H64a32 32 0 0 1-32-32V80a32 32 0 0 1 32-32zm8 40v240h368V88z"/><path d="M224 368h64v64h-64zm-64 64h192a16 16 0 0 1 0 32H160a16 16 0 0 1 0-32z"/></svg>',
    'save': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path fill-rule="evenodd" d="M64 32h320l96 96v320a32 32 0 0 1-32 32H64a32 32 0 0 1-32-32V64a32 32 0 0 1 32-32zm32 48v96h224V80zm160 176a64 64 0 1 0 0 128a64 64 0 1 0 0-128z"/></svg>',
    'bolt': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M304 16L80 288h144l-32 208 240-288H288z"/></svg>',
    'font': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path fill-rule="evenodd" d="M216 48h80l160 416h-80l-36-96H172l-36 96H56zm40 122l-50 134h100z"/></svg>',
    'droplet': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M256 32s-160 200-160 304a160 160 0 0 0 320 0C416 232 256 32 256 32z"/></svg>',
    'image': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path fill-rule="evenodd" d="M64 64h384a32 32 0 0 1 32 32v320a32 32 0 0 1-32 32H64a32 32 0 0 1-32-32V96a32 32 0 0 1 32-32zm16 48v288h352V112z"/><path d="M112 368l96-128 64 80 48-56 80 104zm64-216a40 40 0 1 1 0 80a40 40 0 1 1 0-80z"/></svg>',
    'eye': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path fill-rule="evenodd" d="M256 96C144 96 64 176 24 256c40 80 120 160 232 160s192-80 232-160C448 176 368 96 256 96zm0 64a96 96 0 1 0 0 192a96 96 0 1 0 0-192zm0 48a48 48 0 1 1 0 96a48 48 0 1 1 0-96z"/></svg>',
    'square': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M96 64h320a32 32 0 0 1 32 32v320a32 32 0 0 1-32 32H96a32 32 0 0 1-32-32V96a32 32 0 0 1 32-32z"/></svg>',
    'bookmark': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M112 32h288a16 16 0 0 1 16 16v432L256 384 96 480V48a16 16 0 0 1 16-16z"/></svg>',
    'check': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path d="M190 410L40 260l45-45 105 105 237-237 45 45z"/></svg>',
    'ban': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor"><path fill-rule="evenodd" d="M256 32a224 224 0 1 1 0 448a224 224 0 1 1 0-448zm0 64a160 160 0 1 0 0 320a160 160 0 1 0 0-320z"/><path d="M142 187l45-45 183 183-45 45z"/></svg>',
    // Routine modes (Nov 2026) — drawn for miniCycle; the manual hand is one outline.
    'mode-auto': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="currentColor"><g transform="rotate(100 32 32)"><path d="M38.8 13.2A20 20 0 1 1 19.1 16.7" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><path d="M14.6 11.6L23.4 22L26.3 10.9Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></g></svg>',
    'mode-manual': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="currentColor"><path transform="translate(-9 -1) scale(1.21875)" d="M20.4 36.4V23.3a2.3 2.3 0 0 1 4.6 0v7.2q.45.7.9 0V19.8a2.3 2.3 0 0 1 4.6 0v10.7q.45.7.9 0v-9.2a2.3 2.3 0 0 1 4.6 0v9.2q.45.7.9 0v-5.2a2.3 2.3 0 0 1 4.6 0v14.2c0 6-4.5 10.5-10 10.5h-1.5c-5 0-9.4-3-10.4-5.7l-7.5-10.6a2.3 2.3 0 0 1 3.8-2.6l3.9 5.6q.6.8.6-.1z"/><path d="M44.7 9.3A10 10 0 1 1 41.6 19" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M37.6 20.4L44.4 21.8L42.3 15Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    'mode-todo': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="currentColor"><rect x="14" y="11" width="36" height="47" rx="5" fill="none" stroke="currentColor" stroke-width="4.5"/><rect x="23" y="6" width="18" height="11" rx="3"/><path d="M20.5 28l3 3 5-5.5M20.5 39l3 3 5-5.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M33 28.5h11M33 39.5h11M21.5 49.5h22.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>',
    // The two bottom-corner buttons' moon / sun (Nov 2026): monochrome in
    // currentColor like the rest of the set; the brush is 'paint-brush'.
    'moon': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="currentColor"><path d="M28.73 11.03A23 23 0 1 0 52.79 37.11A18 18 0 0 1 28.73 11.03Z"/></svg>',
    'sun': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="currentColor"><path d="M32 21a11 11 0 1 1 0 22a11 11 0 1 1 0-22z"/><path fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" d="M32 6v6M32 52v6M6 32h6M52 32h6M13.6 13.6l4.2 4.2M46.2 46.2l4.2 4.2M13.6 50.4l4.2-4.2M46.2 17.8l4.2-4.2"/></svg>',
    // Clearing (Nov 2026): the help window's cleared count and flash
    'broom': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="currentColor"><g transform="rotate(35 32 32)"><path d="M32 4v29" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><rect x="23" y="31" width="18" height="7" rx="2"/><path d="M23 40h18l8 19-4 3-4-3-4 3-4-3-4 3-4-3-4 3-4-3-4 3-3-3z"/></g></svg>',
    // Full-colour broom and soap (Dec 2026), in place of the 🧹 and 🧼 emoji:
    // those are Emoji 11 (2018), and devices the app runs on that predate it
    // (Android 8, Windows 10 before its 2018 update) drew an empty box. These
    // two carry their own colours, unlike the rest of the set, as the emoji
    // did. Flat fills, no gradients: a gradient is an id, and an id repeated
    // on one page (every task's button) resolves to the first copy, which may
    // be hidden. data-full-color keeps icons.css from painting their paths in
    // currentColor. styles/components/task-list.css and focus-mode.css draw the
    // same broom as a data: URI; icons.tests.js keeps those copies identical.
    'broom-color': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" data-full-color=""><g transform="rotate(38 32 34)"><rect x="29" y="1" width="6" height="32" rx="3" fill="#9a5b2a"/><rect x="29" y="1" width="2.6" height="31" rx="1.3" fill="#c98a4b"/><path d="M22 38h20l7 20.5c-2.4 2.2-5.2 2.3-7.4.4-2.2 2-5.4 2-7.6 0-2.2 2-5.4 2-7.6 0-2.2 1.9-5 1.8-7.4-.4z" fill="#f4c542"/><path d="M27.5 38.5l-6.6 20.2c1 .4 2 .5 3 .3l5.6-20.5zM34.5 38.5l3 21c1 .3 2 .3 3 0l-3-21z" fill="#d9a226"/><path d="M22 38h20l1.6 4.6H20.4z" fill="#e3ad2f"/><rect x="21" y="31" width="22" height="8.5" rx="2.6" fill="#d8443b"/><rect x="21" y="31" width="22" height="3" rx="1.5" fill="#ef6a5f"/><rect x="21" y="36.6" width="22" height="1.6" fill="#a82e27"/></g></svg>',
    'soap-color': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" data-full-color=""><circle cx="47" cy="13" r="8" fill="#bfe6ff" stroke="#7cc4f0" stroke-width="2"/><circle cx="44.5" cy="10.5" r="2.2" fill="#ffffff"/><circle cx="56" cy="27" r="4.5" fill="#d6efff" stroke="#7cc4f0" stroke-width="1.6"/><circle cx="34" cy="16" r="3.4" fill="#d6efff" stroke="#7cc4f0" stroke-width="1.4"/><rect x="6" y="28" width="46" height="28" rx="10" fill="#e98ab3"/><rect x="6" y="28" width="46" height="21" rx="10" fill="#f6b3cf"/><rect x="13" y="33" width="20" height="5" rx="2.5" fill="#fde0ec"/><path d="M14 47h30" stroke="#d76d9c" stroke-width="2.4" stroke-linecap="round" opacity=".7"/></svg>',
    // The five milestone badges (Dec 2026), drawn in place of 🔥 💪 📚 🧹 👑:
    // the Stats panel's badge row, the badge coin, the Achievements cards, and
    // the vocab themes they unlock (MILESTONES.TIERS[].icon, themes.js
    // icons.iconName). Original drawings, data-full-color. Bold shapes, because
    // the badge row draws them at ~22px; the gradients, highlights, page edges,
    // straw strands and gem facets are for the coin and the cards, where they
    // are 48px and more. Lit like objects, not drawn like cartoons: soft
    // shading and highlights (blurred shapes clipped inside each one, light
    // from the top left), contact shadows, no outlines or sparkles (Dec 2026:
    // the first flat drawings, then the first shaded ones, read too cartoonish).
    // Unlike the broom and soap above they use gradients, filters and clip
    // paths, so they have ids:
    // each is prefixed by its badge (bh- bf- bs- bc- bk-), and getIcon /
    // createIconElement give every drawing its own (withOwnIds).
    'badge-habit': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" data-full-color=""><defs><filter id="bh-s1" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.3"/></filter><filter id="bh-s2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter><filter id="bh-s3" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3.6"/></filter><radialGradient id="bh-outer" cx="32" cy="54" r="44" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffb43a"/><stop offset=".3" stop-color="#ff8a24"/><stop offset=".55" stop-color="#f8611f"/><stop offset=".8" stop-color="#e5401b"/><stop offset="1" stop-color="#c92a17"/></radialGradient><linearGradient id="bh-mid" x1="32" y1="18" x2="32" y2="58" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ff9a2a" stop-opacity=".0"/><stop offset=".25" stop-color="#ffa02c"/><stop offset=".7" stop-color="#ffbe3a"/><stop offset="1" stop-color="#ffd257"/></linearGradient><linearGradient id="bh-core" x1="32" y1="32" x2="32" y2="58" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffd457" stop-opacity=".2"/><stop offset=".45" stop-color="#ffe27a"/><stop offset="1" stop-color="#fff1b0"/></linearGradient><clipPath id="bh-clip"><path id="bh-shape" d="M32 60C20.6 60 11.4 51.6 11.4 40.6c0-7.4 3.4-12.8 7-17 .4 4.4 2.2 7.6 5 9.2-1-8.6 2.6-18.2 10.4-27.8.8 7.2 4.8 12 9.2 17.4 1.4-2 2.2-4.8 2.2-7.8 4.8 5 7.4 11.4 7.4 18.8 0 16-8.6 26.6-20.6 26.6z"/></clipPath></defs><use href="#bh-shape" fill="#ff6a1a" opacity=".35" filter="url(#bh-s3)"/><use href="#bh-shape" fill="url(#bh-outer)"/><g clip-path="url(#bh-clip)"><ellipse cx="50" cy="40" rx="7" ry="22" fill="#b0200f" opacity=".35" filter="url(#bh-s3)"/><ellipse cx="13" cy="46" rx="4" ry="12" fill="#b0200f" opacity=".25" filter="url(#bh-s2)"/><path d="M32 58c-8 0-14-6-14-13.4 0-5.2 2.6-9.4 6-12.2.4 3.2 1.8 5.4 4 6.6-.6-6.6 2.4-13.8 7.4-19.4 1.2 6 5.2 9.8 7.8 14.4 1.8 3.2 2.8 6.6 2.8 10.4 0 7.6-6.2 13.6-14 13.6z" fill="url(#bh-mid)" filter="url(#bh-s1)"/><path d="M32 57.4c-4.8 0-8.4-3.6-8.4-8.2 0-4.2 2.6-7.4 5.2-9.8.4 2.4 1.6 3.8 3 4.4 0-4.4 2.2-8.6 5.2-11.6 1.2 4.2 3.6 7.6 3.6 12.8 0 7-3.2 12.4-8.6 12.4z" fill="url(#bh-core)" filter="url(#bh-s2)"/><path d="M20.4 38.6c-.6-5 1.6-9.6 4.8-12.6" fill="none" stroke="#ffd08a" stroke-width="2.6" stroke-linecap="round" opacity=".35" filter="url(#bh-s1)"/><path d="M33 10.4c-1 3.6-2.8 6.6-5 9" fill="none" stroke="#ffc27a" stroke-width="2" stroke-linecap="round" opacity=".4" filter="url(#bh-s1)"/></g></svg>',
    'badge-fitness': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" data-full-color=""><defs><filter id="bf-s1" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation=".8"/></filter><filter id="bf-s2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.8"/></filter><filter id="bf-s3" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3"/></filter><linearGradient id="bf-skin" x1="12" y1="8" x2="50" y2="60" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffe490"/><stop offset=".45" stop-color="#fcc845"/><stop offset=".8" stop-color="#f2a92a"/><stop offset="1" stop-color="#e0921a"/></linearGradient><clipPath id="bf-clip"><path id="bf-shape" d="M4 60V47C4 39.4 9.4 32 18.4 30.8C25.2 29.9 30.6 32.4 34 37c.6.8 1.3 1.4 2 1.6L37.6 25.4C34.6 24 33 20.8 33.8 17.6l1.6-6C36.4 7.8 40 5.4 44 5.8l8 .8c4.4.4 7.2 4.4 6.4 8.6l-1 5.2c-.6 3-2.6 5-5 5.8l2 19.8c.6 7.8-5 14-12.4 14z"/></clipPath></defs><use href="#bf-shape" fill="url(#bf-skin)"/><g clip-path="url(#bf-clip)"><path d="M0 52c12 5 34 6 56-3v15H0z" fill="#b8700a" opacity=".5" filter="url(#bf-s3)"/><ellipse cx="57" cy="38" rx="4.4" ry="22" fill="#b8700a" opacity=".5" filter="url(#bf-s3)"/><ellipse cx="36.4" cy="44" rx="2.4" ry="6" fill="#b8700a" opacity=".45" filter="url(#bf-s2)"/><ellipse cx="18.6" cy="37.4" rx="10.4" ry="4.6" transform="rotate(-14 18.6 37.4)" fill="#fffbe9" opacity=".85" filter="url(#bf-s2)"/><ellipse cx="44.6" cy="35" rx="2.6" ry="8.6" transform="rotate(5 44.6 35)" fill="#fff6d6" opacity=".4" filter="url(#bf-s2)"/><ellipse cx="45" cy="9.6" rx="6.4" ry="2.6" transform="rotate(-8 45 9.6)" fill="#fffbe9" opacity=".75" filter="url(#bf-s1)"/></g><g fill="none" stroke="#b5770f" stroke-linecap="round" stroke-linejoin="round"><path d="M35.6 12.4c2.8.8 5.6.9 8.2.4M34.8 17c2.9.9 5.9 1 8.7.4M35.8 21.6c2.6.8 5.2.9 7.6.3" stroke-width="1.3"/><path d="M43.2 21.4c.2-2.6 2.4-4.4 5-4.4h5c2 0 3.4 1.6 3.2 3.6" stroke-width="1.4"/><path d="M38.6 25.8c4.4 1.3 9.2 1.3 13.6.3" stroke-width="1.2" opacity=".75"/><path d="M9.4 49c7.6 2 16.8 1.8 24.8-1" stroke-width="1.5" opacity=".7"/><path d="M26.6 33.2c2.8 1.6 4.8 4 5.6 6.8" stroke-width="1.1" opacity=".4"/><path d="M36.2 39c.6 2.6.2 5-1.2 7" stroke-width="1.3" opacity=".8"/><path d="M51 30.6c1 5.6 1 11-.4 16.4" stroke-width="1.1" opacity=".45"/><path d="M46.6 57.6c3-.8 5.2-3 6-6" stroke-width="1.2" opacity=".6"/></g><path d="M44 19.4c2.2-.9 5.6-1 8.6-.2" fill="none" stroke="#fff4c8" stroke-width="1" stroke-linecap="round" opacity=".8"/><path d="M4 47C4 39.4 9.4 32 18.4 30.8C25.2 29.9 30.6 32.4 34 37c.6.8 1.3 1.4 2 1.6L37.6 25.4C34.6 24 33 20.8 33.8 17.6l1.6-6C36.4 7.8 40 5.4 44 5.8l8 .8c4.4.4 7.2 4.4 6.4 8.6l-1 5.2c-.6 3-2.6 5-5 5.8l2 19.8c.6 7.8-5 14-12.4 14" fill="none" stroke="#a8670b" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    'badge-scholar': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" data-full-color=""><defs><filter id="bs-s1" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation=".9"/></filter><filter id="bs-s2" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="1.8"/></filter><linearGradient id="bs-page" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e8dcc0"/><stop offset=".5" stop-color="#fbf6ea"/><stop offset="1" stop-color="#efe5cf"/></linearGradient><linearGradient id="bs-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0a8"/><stop offset=".5" stop-color="#e8b93a"/><stop offset="1" stop-color="#a87412"/></linearGradient><linearGradient id="bs-blue-spine" x1="0" y1="47.4" x2="0" y2="57" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6aa6f7"/><stop offset=".45" stop-color="#2f6fd6"/><stop offset="1" stop-color="#1b4799"/></linearGradient><linearGradient id="bs-blue-top" x1="4.5" y1="47.4" x2="55.5" y2="41.4" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#2f6fd6"/><stop offset="1" stop-color="#6aa6f7"/></linearGradient><linearGradient id="bs-green-spine" x1="0" y1="37.8" x2="0" y2="47.4" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6fd394"/><stop offset=".45" stop-color="#2a9d58"/><stop offset="1" stop-color="#176b39"/></linearGradient><linearGradient id="bs-green-top" x1="8.5" y1="37.8" x2="58.5" y2="31.8" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#2a9d58"/><stop offset="1" stop-color="#6fd394"/></linearGradient><linearGradient id="bs-red-spine" x1="0" y1="28.2" x2="0" y2="37.8" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f58a72"/><stop offset=".45" stop-color="#dc4637"/><stop offset="1" stop-color="#9b231b"/></linearGradient><linearGradient id="bs-red-top" x1="6" y1="28.2" x2="54.5" y2="22.2" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#dc4637"/><stop offset="1" stop-color="#f58a72"/></linearGradient></defs><ellipse cx="33" cy="58.6" rx="27" ry="2.6" fill="#000" opacity=".28" filter="url(#bs-s2)"/><g><path d="M5.5 57.4H46.5l9 -6" fill="none" stroke="#000" stroke-width="2" opacity=".28" filter="url(#bs-s1)"/><path d="M4.5 47.4H46.5l9 -6H13.5z" fill="url(#bs-blue-top)"/><path d="M6.5 46.8H45.5" stroke="#fff" stroke-width="1" opacity=".45" stroke-linecap="round"/><path d="M46.5 47.4l9 -6v9.6l-9 6z" fill="#1b4799"/><path d="M46.7 48.6l7.6 -5v7l-7.6 5z" fill="url(#bs-page)"/><path d="M47.3 50.4l6.6 -4.4" stroke="#cdbd98" stroke-width=".45"/><path d="M47.3 52.2l6.6 -4.4" stroke="#cdbd98" stroke-width=".45"/><path d="M47.3 54l6.6 -4.4" stroke="#cdbd98" stroke-width=".45"/><rect x="4.5" y="47.4" width="42" height="9.6" rx="1.6" fill="url(#bs-blue-spine)"/><rect x="8.5" y="47.4" width="2" height="9.6" fill="url(#bs-gold)" opacity=".95"/><rect x="40.5" y="47.4" width="2" height="9.6" fill="url(#bs-gold)" opacity=".95"/><rect x="17.94" y="50" width="15.12" height="4.4" rx=".8" fill="#fff8e4" opacity=".85"/><path d="M5.7 48.8H45.3" stroke="#fff" stroke-width="1.2" opacity=".35" stroke-linecap="round" filter="url(#bs-s1)"/></g><g><path d="M9.5 47.8H49.5l9 -6" fill="none" stroke="#000" stroke-width="2" opacity=".28" filter="url(#bs-s1)"/><path d="M8.5 37.8H49.5l9 -6H17.5z" fill="url(#bs-green-top)"/><path d="M10.5 37.2H48.5" stroke="#fff" stroke-width="1" opacity=".45" stroke-linecap="round"/><path d="M49.5 37.8l9 -6v9.6l-9 6z" fill="#176b39"/><path d="M49.7 39l7.6 -5v7l-7.6 5z" fill="url(#bs-page)"/><path d="M50.3 40.8l6.6 -4.4" stroke="#cdbd98" stroke-width=".45"/><path d="M50.3 42.6l6.6 -4.4" stroke="#cdbd98" stroke-width=".45"/><path d="M50.3 44.4l6.6 -4.4" stroke="#cdbd98" stroke-width=".45"/><rect x="8.5" y="37.8" width="41" height="9.6" rx="1.6" fill="url(#bs-green-spine)"/><rect x="12.5" y="37.8" width="2" height="9.6" fill="url(#bs-gold)" opacity=".95"/><rect x="43.5" y="37.8" width="2" height="9.6" fill="url(#bs-gold)" opacity=".95"/><rect x="21.62" y="40.4" width="14.76" height="4.4" rx=".8" fill="#fff8e4" opacity=".85"/><path d="M9.7 39.2H48.3" stroke="#fff" stroke-width="1.2" opacity=".35" stroke-linecap="round" filter="url(#bs-s1)"/></g><g transform="rotate(-5 25.75 28.2)"><path d="M7 38.2H45.5l9 -6" fill="none" stroke="#000" stroke-width="2" opacity=".28" filter="url(#bs-s1)"/><path d="M6 28.2H45.5l9 -6H15z" fill="url(#bs-red-top)"/><path d="M8 27.6H44.5" stroke="#fff" stroke-width="1" opacity=".45" stroke-linecap="round"/><path d="M45.5 28.2l9 -6v9.6l-9 6z" fill="#9b231b"/><path d="M45.7 29.4l7.6 -5v7l-7.6 5z" fill="url(#bs-page)"/><path d="M46.3 31.2l6.6 -4.4" stroke="#cdbd98" stroke-width=".45"/><path d="M46.3 33l6.6 -4.4" stroke="#cdbd98" stroke-width=".45"/><path d="M46.3 34.8l6.6 -4.4" stroke="#cdbd98" stroke-width=".45"/><rect x="6" y="28.2" width="39.5" height="9.6" rx="1.6" fill="url(#bs-red-spine)"/><rect x="10" y="28.2" width="2" height="9.6" fill="url(#bs-gold)" opacity=".95"/><rect x="39.5" y="28.2" width="2" height="9.6" fill="url(#bs-gold)" opacity=".95"/><rect x="18.64" y="30.8" width="14.22" height="4.4" rx=".8" fill="#fff8e4" opacity=".85"/><path d="M7.2 29.6H44.3" stroke="#fff" stroke-width="1.2" opacity=".35" stroke-linecap="round" filter="url(#bs-s1)"/></g><path d="M33.6 36.6v7l1.8-1.6 1.8 1.6v-7z" fill="#6b3fc4" transform="rotate(-5 25.75 28.2)"/></svg>',
    'badge-cleaning': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" data-full-color=""><defs><filter id="bc-b1" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation=".8"/></filter><filter id="bc-b2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2"/></filter><linearGradient id="bc-wood" x1="29" y1="0" x2="35" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#e2ab70"/><stop offset=".4" stop-color="#b87439"/><stop offset=".8" stop-color="#83481d"/><stop offset="1" stop-color="#5f3110"/></linearGradient><linearGradient id="bc-straw" x1="20" y1="0" x2="48" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#c99232"/><stop offset=".3" stop-color="#f1cf74"/><stop offset=".55" stop-color="#f7dc8c"/><stop offset=".85" stop-color="#d9a648"/><stop offset="1" stop-color="#a87428"/></linearGradient><linearGradient id="bc-twine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d3644a"/><stop offset=".5" stop-color="#a83b26"/><stop offset="1" stop-color="#6e2414"/></linearGradient><clipPath id="bc-clip"><path d="M22 37h20l7.6 21.4c-2.4 2.2-5.2 2.3-7.4.4-2.2 2-5.4 2-7.6 0-2.2 2-5.4 2-7.6 0-2.2 1.9-5 1.8-7.4-.4z"/></clipPath></defs><ellipse cx="22" cy="58" rx="14" ry="2.4" fill="#000000" opacity=".25" filter="url(#bc-b2)"/><g transform="rotate(38 32 34)"><rect x="29" y="0" width="6" height="34" rx="3" fill="url(#bc-wood)"/><path d="M30.6 2.4v29" stroke="#f4c890" stroke-width="1.1" stroke-linecap="round" opacity=".8" filter="url(#bc-b1)"/><path d="M33.2 4v5M33.6 12v3M32.8 18v6M33.4 27v3" stroke="#5a2d0e" stroke-width=".6" stroke-linecap="round" opacity=".55"/><path d="M22 37h20l7.6 21.4c-2.4 2.2-5.2 2.3-7.4.4-2.2 2-5.4 2-7.6 0-2.2 2-5.4 2-7.6 0-2.2 1.9-5 1.8-7.4-.4z" fill="url(#bc-straw)"/><g clip-path="url(#bc-clip)"><path d="M23.4 39l-7 20M25 39l-5 21M26.6 39l-3.2 21M28.2 39l-1.6 21M29.8 39l-.2 21M31.4 39l1 21M33 39l2.2 21M34.6 39l3.4 21M36.2 39l4.6 20.6M37.8 39l5.8 20M39.4 39l6.8 19.4M41 39l7.6 18" stroke="#a87428" stroke-width=".5" opacity=".7"/><path d="M24.2 39l-6 20.4M27.4 39l-2.4 21M30.6 39l.4 21M33.8 39l2.8 21M37 39l5.2 20.4M40.2 39l7.2 18.8" stroke="#fff1bf" stroke-width=".45" opacity=".75"/><ellipse cx="32" cy="45" rx="7" ry="9" fill="#fff4c8" opacity=".35" filter="url(#bc-b2)"/><path d="M20 39h24v5H20z" fill="#7a5014" opacity=".45" filter="url(#bc-b2)"/></g><rect x="20.6" y="30.6" width="22.8" height="7.6" rx="2.6" fill="url(#bc-twine)"/><path d="M22.6 31.2l2.6 6.6M25.6 31l2.6 6.8M28.6 31l2.6 6.8M31.6 31l2.6 6.8M34.6 31l2.6 6.8M37.6 31l2.6 6.8M40.6 31.4l1.8 5.6" stroke="#4f170c" stroke-width=".7" opacity=".55"/><rect x="22" y="31.2" width="20" height="1.6" rx=".8" fill="#ffd2c4" opacity=".55" filter="url(#bc-b1)"/></g></svg>',
    'badge-crowned': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" data-full-color=""><defs><filter id="bk-b1" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation=".8"/></filter><filter id="bk-b2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2"/></filter><filter id="bk-b3" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter><linearGradient id="bk-gold" x1="10" y1="14" x2="52" y2="52" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff3b4"/><stop offset=".25" stop-color="#ffd34c"/><stop offset=".6" stop-color="#eaa618"/><stop offset="1" stop-color="#a96a04"/></linearGradient><linearGradient id="bk-band" x1="0" y1="46" x2="0" y2="59" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffe684"/><stop offset=".35" stop-color="#f2b425"/><stop offset=".75" stop-color="#c78408"/><stop offset="1" stop-color="#8f5600"/></linearGradient><radialGradient id="bk-pearl" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#efe8da"/><stop offset="1" stop-color="#b9ad93"/></radialGradient><linearGradient id="bk-ruby" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff8f9c"/><stop offset=".5" stop-color="#e3233d"/><stop offset="1" stop-color="#7a0718"/></linearGradient><radialGradient id="bk-sapph" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#d6e8ff"/><stop offset=".35" stop-color="#4d92f2"/><stop offset="1" stop-color="#0c3175"/></radialGradient><radialGradient id="bk-emer" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#d4ffea"/><stop offset=".35" stop-color="#2fbe78"/><stop offset="1" stop-color="#084a29"/></radialGradient><clipPath id="bk-clip"><path d="M8 22l10.6 9.4L24 14l8 13.6L40 14l5.4 17.4L56 22l-4.6 26H12.6z"/></clipPath></defs><ellipse cx="32" cy="59.4" rx="22" ry="2.6" fill="#000000" opacity=".3" filter="url(#bk-b2)"/><path d="M8 22l10.6 9.4L24 14l8 13.6L40 14l5.4 17.4L56 22l-4.6 26H12.6z" fill="url(#bk-gold)"/><g clip-path="url(#bk-clip)"><path d="M32 26L40 13l6 19L57 21l-5 28H32z" fill="#7c4a00" opacity=".35" filter="url(#bk-b3)"/><ellipse cx="18" cy="32" rx="5" ry="14" fill="#fffbe0" opacity=".55" filter="url(#bk-b3)"/><path d="M10 44.6h44" stroke="#7c4a00" stroke-width="3" opacity=".35" filter="url(#bk-b2)"/></g><path d="M12.6 47h38.8v8.4c0 1.8-1.4 3.2-3.2 3.2H15.8c-1.8 0-3.2-1.4-3.2-3.2z" fill="url(#bk-band)"/><rect x="13.6" y="47.6" width="36.8" height="1.8" rx=".9" fill="#fffbe0" opacity=".8" filter="url(#bk-b1)"/><path d="M14 57.2h36" stroke="#6b3e00" stroke-width="1" opacity=".5" filter="url(#bk-b1)"/><circle cx="8" cy="22" r="3.9" fill="url(#bk-pearl)"/><circle cx="24" cy="14" r="3.9" fill="url(#bk-pearl)"/><circle cx="40" cy="14" r="3.9" fill="url(#bk-pearl)"/><circle cx="56" cy="22" r="3.9" fill="url(#bk-pearl)"/><circle cx="6.8" cy="20.8" r="1.1" fill="#ffffff" filter="url(#bk-b1)"/><circle cx="22.8" cy="12.8" r="1.1" fill="#ffffff" filter="url(#bk-b1)"/><circle cx="38.8" cy="12.8" r="1.1" fill="#ffffff" filter="url(#bk-b1)"/><circle cx="54.8" cy="20.8" r="1.1" fill="#ffffff" filter="url(#bk-b1)"/><ellipse cx="32" cy="40" rx="7" ry="5" fill="#000000" opacity=".25" filter="url(#bk-b2)"/><path d="M32 31.4l6.2 8-6.2 8.6-6.2-8.6z" fill="url(#bk-ruby)"/><path d="M32 31.4l6.2 8H25.8z" fill="#ffffff" opacity=".25"/><path d="M32 34.4l3 5-3 4.4-3-4.4z" fill="#ff5a6e" opacity=".7"/><path d="M28.4 38.2l2.8-3.8" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" filter="url(#bk-b1)"/><circle cx="19.4" cy="40.4" r="3.6" fill="url(#bk-sapph)"/><circle cx="44.6" cy="40.4" r="3.6" fill="url(#bk-emer)"/><circle cx="18.3" cy="39.2" r="1" fill="#ffffff" opacity=".9" filter="url(#bk-b1)"/><circle cx="43.5" cy="39.2" r="1" fill="#ffffff" opacity=".9" filter="url(#bk-b1)"/><circle cx="21" cy="52.8" r="1.9" fill="url(#bk-sapph)"/><circle cx="32" cy="52.8" r="2.1" fill="url(#bk-ruby)"/><circle cx="43" cy="52.8" r="1.9" fill="url(#bk-emer)"/><circle cx="26.5" cy="52.8" r="1.2" fill="url(#bk-pearl)"/><circle cx="37.5" cy="52.8" r="1.2" fill="url(#bk-pearl)"/></svg>',
    // Debugging (Nov 2026): App Diagnostics' Debug tab — head, body, six legs
    'bug': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="currentColor"><circle cx="32" cy="16" r="8"/><path d="M21 26h22a5 5 0 0 1 5 5v9a16 16 0 0 1-32 0v-9a5 5 0 0 1 5-5z"/><path d="M7 33h9M48 33h9M9 50l8-5M55 50l-8-5M10 18l8 6M54 18l-8 6" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>'
};

// Each drawing of an icon with ids (the badges' gradients) gets its own: an
// id repeated on one page resolves to the FIRST element that has it, so every
// later copy would paint with the first copy's gradient, and with none at all
// while that first copy is hidden (display: none). Counted per page load.
let _idSerial = 0;

/**
 * The SVG with its ids (and every reference to them) made unique to this
 * drawing. Icons without ids come back as they are.
 * @param {string} svg
 * @returns {string}
 */
function withOwnIds(svg) {
    if (svg.indexOf(' id="') === -1) return svg;
    const suffix = `-d${++_idSerial}`;
    return svg
        .replace(/\sid="([^"]+)"/g, ` id="$1${suffix}"`)
        .replace(/url\(#([^)]+)\)/g, `url(#$1${suffix})`)
        .replace(/href="#([^"]+)"/g, `href="#$1${suffix}"`);
}

/**
 * Get an SVG icon by name
 * @param {string} name - Icon name (without 'fa-' prefix)
 * @param {string} [className] - Optional CSS class to add
 * @returns {string} SVG HTML string
 */
export function getIcon(name, className = '') {
    const stored = ICONS[name];
    if (!stored) {
        console.warn(`Icon not found: ${name}`);
        return '';
    }
    const svg = withOwnIds(stored);

    // Add class to SVG if provided
    if (className) {
        const safeClass = className.replace(/[^a-zA-Z0-9\s\-_]/g, '');
        return svg.replace('<svg', `<svg class="${safeClass}"`);
    }
    return svg;
}

/**
 * Parse SVG string and return the SVG element
 * Uses DOMParser for proper namespace handling
 * @param {string} svgString - SVG markup string
 * @returns {SVGElement|null} Parsed SVG element or null on error
 */
function parseSVG(svgString) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgString, 'image/svg+xml');
    const svg = doc.documentElement;

    // Check for parsing errors
    if (svg.tagName === 'parsererror') {
        console.warn('SVG parsing error');
        return null;
    }

    return svg;
}

/**
 * Create an icon element
 * @param {string} name - Icon name (without 'fa-' prefix)
 * @param {string} [className] - Optional CSS class
 * @returns {HTMLElement} Span wrapper with SVG element
 */
/**
 * Set an element's content to a decorative icon followed by text — a modal
 * title, for instance ("<brush> Personalization"). For any title JS writes:
 * writing it with textContent would wipe the icon.
 * @param {Element|null} el
 * @param {string} name - ICONS name
 * @param {string} text - already through getLabel()
 */
export function setIconText(el, name, text) {
    if (!el) return;
    el.replaceChildren(createIconElement(name), ` ${text}`);
}

export function createIconElement(name, className = '') {
    const wrapper = document.createElement('span');
    wrapper.className = `icon ${className}`.trim();
    wrapper.setAttribute('aria-hidden', 'true');

    const svgString = ICONS[name] ? withOwnIds(ICONS[name]) : '';
    if (svgString) {
        const svgElement = parseSVG(svgString);
        if (svgElement) {
            wrapper.appendChild(svgElement);
        }
    }

    return wrapper;
}

/**
 * Replace a Font Awesome <i> element with an SVG icon
 * @param {HTMLElement} element - The <i> element to replace
 */
export function replaceFA(element) {
    if (!element || !element.className) return;

    // Extract icon name from Font Awesome classes
    const classes = element.className.split(' ');
    let iconName = null;

    for (const cls of classes) {
        if (cls.startsWith('fa-') && cls !== 'fa-solid' && cls !== 'fa-regular' && cls !== 'fa-brands') {
            iconName = cls.replace('fa-', '');
            break;
        }
    }

    if (iconName && ICONS[iconName]) {
        const span = document.createElement('span');
        span.className = 'icon';
        span.setAttribute('aria-hidden', 'true');

        const svgElement = parseSVG(ICONS[iconName]);
        if (svgElement) {
            span.appendChild(svgElement);
        }

        element.replaceWith(span);
    }
}

/**
 * Map of Font Awesome class names to icon registry names.
 * Used for backwards compatibility when migrating from FA to inline SVGs.
 * @type {Object<string, string>}
 */
export const FA_MAP = {
    'fa-door-ajar': 'door-ajar',
    'fa-lightbulb': 'lightbulb',
    'fa-play': 'play',
    'fa-pause': 'pause',
    'fa-info-circle': 'info-circle',
    'fa-plus': 'plus',
    'fa-times': 'times',
    'fa-star': 'star',
    'fa-sparkles': 'sparkles',
    'fa-folder-open': 'folder-open',
    'fa-folder': 'folder',
    'fa-copy': 'copy',
    'fa-file-download': 'file-download',
    'fa-file-upload': 'file-upload',
    'fa-eraser': 'eraser',
    'fa-trash': 'trash',
    'fa-bell': 'bell',
    'fa-comment': 'comment',
    'fa-book': 'book',
    'fa-keyboard': 'keyboard',
    'fa-cog': 'cog',
    'fa-palette': 'palette',
    'fa-gamepad': 'gamepad',
    'fa-caret-left': 'caret-left',
    'fa-caret-right': 'caret-right',
    'fa-puzzle-piece': 'puzzle-piece',
    'fa-repeat': 'repeat',
    'fa-edit': 'edit',
    'fa-sync-alt': 'sync-alt',
    'fa-exclamation-triangle': 'exclamation-triangle',
    'fa-calendar-alt': 'calendar-alt',
    'fa-chevron-down': 'chevron-down',
    'fa-sliders-h': 'sliders-h',
    'fa-paint-brush': 'paint-brush',
    'fa-mobile-alt': 'mobile-alt',
    'fa-shield-alt': 'shield-alt',
    'fa-file-alt': 'file-alt',
    'fa-universal-access': 'universal-access',
    'fa-lock': 'lock',
    'fa-share-nodes': 'share-nodes',
    'fa-expand': 'expand',
    'fa-compress': 'compress',
    'fa-route': 'route',
    'fa-list': 'list',
    'fa-check-circle': 'check-circle',
    'fa-trophy': 'trophy',
    'fa-question-circle': 'question-circle',
    'fa-balance-scale': 'balance-scale',
    'fa-scroll': 'scroll',
    'fa-compass': 'compass',
    'fa-flag': 'flag',
    'fa-clock': 'clock',
    'fa-download': 'download',
    'fa-upload': 'upload',
    'fa-redo': 'redo',
    'fa-arrows-alt': 'arrows-alt',
    'fa-sync': 'sync',
    'fa-history': 'history',
    'fa-flask': 'flask',
    'fa-chart-bar': 'chart-bar',
    'fa-bug': 'bug',
    'fa-desktop': 'desktop',
    'fa-save': 'save',
    'fa-bolt': 'bolt'
};

export { ICONS };
