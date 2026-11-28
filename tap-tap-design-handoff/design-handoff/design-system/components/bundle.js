/* @ds-bundle: {"format":4,"namespace":"TapTap","components":[{"name":"Wordmark"},{"name":"Icon"},{"name":"Button"},{"name":"IconButton"},{"name":"NavBar"},{"name":"AppShell"},{"name":"Tour"},{"name":"AppFooter"},{"name":"PageHeader"},{"name":"SegmentedControl"},{"name":"Switch"},{"name":"Badge"},{"name":"TextField"},{"name":"Dialog"},{"name":"Toast"},{"name":"KeyHint"},{"name":"ShortcutBar"},{"name":"PlayButton"},{"name":"BeatIndicator"},{"name":"MetronomeArt"},{"name":"Metronome"},{"name":"SheetCard"},{"name":"SheetLibrary"},{"name":"DrumPadGrid"},{"name":"DrumStaff"},{"name":"DrumKit"},{"name":"SheetEditor"}]} */
(function () {
  var React = window.React;
  var h = React.createElement;
  var useState = React.useState, useEffect = React.useEffect, useRef = React.useRef, useCallback = React.useCallback, useLayoutEffect = React.useLayoutEffect;

  function cx() {
    var out = [];
    for (var i = 0; i < arguments.length; i++) { if (arguments[i]) out.push(arguments[i]); }
    return out.join(' ');
  }
  function omit(obj, keys) {
    var o = {};
    for (var k in obj) { if (Object.prototype.hasOwnProperty.call(obj, k) && keys.indexOf(k) < 0) o[k] = obj[k]; }
    return o;
  }
  /* controlled-or-uncontrolled state */
  function useControlled(value, defaultValue, onChange) {
    var st = useState(defaultValue);
    var isCtl = value !== undefined;
    var cur = isCtl ? value : st[0];
    var set = function (v) { if (!isCtl) st[1](v); if (onChange) onChange(v); };
    return [cur, set];
  }
  /* Default UI language: the browser's, Vietnamese or English; anything else falls back to English. */
  function detectLang() {
    try {
      var l = (navigator.languages && navigator.languages[0]) || navigator.language || 'en';
      return /^vi\b/i.test(l) ? 'vi' : 'en';
    } catch (e) { return 'en'; }
  }
  var IS_MAC = (function () { try { return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent); } catch (e) { return false; } })();
  var KEY_UNDO = IS_MAC ? '⌘Z' : 'Ctrl Z', KEY_REDO = IS_MAC ? '⌘⇧Z' : 'Ctrl Y';
  /* overlays escape transformed parents (the AppShell page track) by rendering into <body> */
  function toBody(node, inline) {
    var RD = window.ReactDOM;
    if (inline || !RD || !RD.createPortal || typeof document === 'undefined') return node;
    return RD.createPortal(node, document.body);
  }
  /* true while focus is in a text field, so global shortcuts stay out of the way */
  function isTyping(t) {
    if (!t) return false;
    var tag = t.tagName || '';
    if (tag === 'INPUT') return !/^(range|checkbox|radio|button|submit|reset|file|color)$/i.test(t.type || 'text');
    return /TEXTAREA|SELECT/.test(tag) || !!t.isContentEditable;
  }
  var AUDIO = { ctx: null };
  function audioCtx() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!AUDIO.ctx) AUDIO.ctx = new AC();
    if (AUDIO.ctx.state === 'suspended' && AUDIO.ctx.resume) AUDIO.ctx.resume();
    return AUDIO.ctx;
  }
  /* Tooltips for buttons (data-tip): one floating label in <body>, placed below the control (above if there is no room below)
     and kept inside the window, so it is never cut by the screen edge, a sticky bar or a card. Hover shows it after 350 ms,
     keyboard focus at once; pointer down or Esc hide it, scrolling moves it with its control. This covers every data-tip in the app, including the explanations on metronome setting rows. */
  function installTips() {
    if (typeof document === 'undefined' || document.documentElement.classList.contains('tt-tips-js')) return;
    document.documentElement.classList.add('tt-tips-js');
    var tip = null, cur = null, timer = null;
    function el() { if (!tip) { tip = document.createElement('div'); tip.className = 'tt-tip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); } return tip; }
    function target(n) { return n && n.closest ? n.closest('[data-tip]') : null; }
    function place(t) {
      var e = el(), text = t.getAttribute('data-tip'); if (!text) return hide();
      e.textContent = text; e.classList.add('is-on');
      var r = t.getBoundingClientRect(), w = e.offsetWidth, hh = e.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, gap = 8;
      var below = r.bottom + gap + hh <= vh - 6, y = below ? r.bottom + gap : r.top - gap - hh;
      if (!below && y < 6) y = Math.min(vh - hh - 6, r.bottom + gap);
      var x = Math.max(6, Math.min(vw - w - 6, r.left + r.width / 2 - w / 2));
      e.style.left = Math.round(x) + 'px'; e.style.top = Math.round(y) + 'px';
      e.classList.toggle('is-above', !below);
    }
    function show(t, now) { clearTimeout(timer); cur = t; timer = setTimeout(function () { if (cur === t && document.body.contains(t)) place(t); }, now ? 0 : 350); }
    function hide() { clearTimeout(timer); cur = null; if (tip) tip.classList.remove('is-on'); }
    document.addEventListener('pointerover', function (e) { if (e.pointerType === 'touch') return; var t = target(e.target); if (t && t !== cur) show(t); else if (!t && cur) hide(); }, true);
    document.addEventListener('pointerout', function (e) { var t = target(e.target); if (t && t === cur && !t.contains(e.relatedTarget)) hide(); }, true);
    document.addEventListener('focusin', function (e) { var t = target(e.target); if (t && t.matches(':focus-visible')) show(t, true); }, true);
    document.addEventListener('focusout', function () { hide(); }, true);
    document.addEventListener('pointerdown', hide, true);
    /* scrolling only moves the label with its control (it hides once the control leaves the window) */
    document.addEventListener('scroll', function () {
      if (!cur || !tip || !tip.classList.contains('is-on')) return;
      var r = cur.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth || !document.body.contains(cur)) hide(); else place(cur);
    }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); }, true);
  }
  if (typeof window !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installTips); else installTips(); }

  /* resolves when the audio clock is running (the first Play creates the context, which starts suspended) */
  function audioReady() {
    var ctx = audioCtx(); if (!ctx) return Promise.resolve(null);
    if (ctx.state === 'running') return Promise.resolve(ctx);
    return new Promise(function (res) {
      var done = false;
      function fin() { if (!done) { done = true; res(ctx); } }
      try { var p = ctx.resume && ctx.resume(); if (p && p.then) p.then(fin, fin); } catch (e) { fin(); }
      ctx.onstatechange = function () { if (ctx.state === 'running') fin(); };
      setTimeout(fin, 400); /* never wait forever (e.g. no audio device) */
    });
  }
  /* warm the audio up on the first tap or key anywhere, so Play starts on a running clock */
  if (typeof window !== 'undefined') {
    var warm = function () { audioReady().then(function (c) { if (c && typeof loadDrumSamples === 'function') loadDrumSamples(c); if (c && typeof loadVoices === 'function') loadVoices(c); }); window.removeEventListener('pointerdown', warm, true); window.removeEventListener('keydown', warm, true); };
    window.addEventListener('pointerdown', warm, true); window.addEventListener('keydown', warm, true);
  }
  /* Beat clock. Sounds are scheduled on the audio clock a little ahead of time, so tempo stays exact even when the tab is
     in the background (where the browser slows timers to about once a second): while hidden we schedule ~1.6 s ahead.
     startClock(stepSec, onStep) calls onStep(i, when) for every step i at audio time `when` (re-reading stepSec each step);
     the returned stop() ends it. ui(when, fn) runs fn when that moment is heard (for the beat display). */
  function startClock(getStepSec, onStep) {
    var ctx = audioCtx(), stopped = false, i = 0, next = ctx ? ctx.currentTime + 0.14 : 0, t0 = performance.now(), timer = null;
    var doc = typeof document !== 'undefined' ? document : null;
    function ahead() { return doc && doc.hidden ? 1.6 : 0.12; }
    function pump() {
      if (stopped) return;
      if (!ctx) { onStep(i++, 0); timer = setTimeout(pump, getStepSec() * 1000); return; }
      while (next < ctx.currentTime + ahead()) { onStep(i, next); i++; next += getStepSec(); }
      timer = setTimeout(pump, 25);
    }
    function vis() { if (!stopped) { clearTimeout(timer); pump(); } }
    if (doc) doc.addEventListener('visibilitychange', vis);
    pump();
    return function () { stopped = true; clearTimeout(timer); if (doc) doc.removeEventListener('visibilitychange', vis); };
  }
  function atAudioTime(when, fn) {
    var ctx = AUDIO.ctx, delay = ctx && when ? Math.max(0, (when - ctx.currentTime) * 1000) : 0;
    return setTimeout(fn, delay);
  }
  function tone(spec, vol, at) {
    if (Array.isArray(spec)) { spec.forEach(function (s) { tone(s, vol, at); }); return; }
    try {
      var ctx = audioCtx(); if (!ctx) return;
      var t = at || ctx.currentTime + 0.005;
      var g = ctx.createGain();
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + spec.d);
      g.connect(ctx.destination);
      if (spec.noise) {
        var len = Math.floor(ctx.sampleRate * spec.d), buf = ctx.createBuffer(1, len, ctx.sampleRate), data = buf.getChannelData(0);
        for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        var src = ctx.createBufferSource(); src.buffer = buf;
        var f = ctx.createBiquadFilter(); f.type = spec.filter || 'highpass'; f.frequency.value = spec.f;
        src.connect(f); f.connect(g); src.start(t); src.stop(t + spec.d + 0.02);
      } else {
        var o = ctx.createOscillator(); o.type = spec.type; o.frequency.setValueAtTime(spec.f, t);
        if (spec.drop) o.frequency.exponentialRampToValueAtTime(spec.drop, t + spec.d);
        o.connect(g); o.start(t); o.stop(t + spec.d + 0.02);
      }
    } catch (e) { /* audio unavailable */ }
  }

  /* ---------------- Icon ---------------- */
  var ICONS = {
    tostart: [['path', { d: 'M6.5 5v14' }], ['path', { d: 'M19 5.5v13l-10-6.5z', fill: 'currentColor', stroke: 'none' }]],
    play: [['path', { d: 'M7 4.5v15l12.5-7.5z', fill: 'currentColor', stroke: 'none' }]],
    stop: [['rect', { x: 6, y: 6, width: 12, height: 12, rx: 2, fill: 'currentColor', stroke: 'none' }]],
    pause: [['rect', { x: 6, y: 5, width: 4, height: 14, rx: 1, fill: 'currentColor', stroke: 'none' }], ['rect', { x: 14, y: 5, width: 4, height: 14, rx: 1, fill: 'currentColor', stroke: 'none' }]],
    plus: [['path', { d: 'M12 5v14M5 12h14' }]],
    minus: [['path', { d: 'M5 12h14' }]],
    'arrow-right': [['path', { d: 'M5 12h14M13 6l6 6-6 6' }]],
    'arrow-left': [['path', { d: 'M19 12H5M11 6l-6 6 6 6' }]],
    check: [['path', { d: 'M5 12.5l4.5 4.5L19 7.5' }]],
    x: [['path', { d: 'M6 6l12 12M18 6L6 18' }]],
    record: [['circle', { cx: 12, cy: 12, r: 6.5, fill: 'currentColor', stroke: 'none' }]],
    restore: [['path', { d: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3' }], ['path', { d: 'M4.5 4.5v4h4' }]],
    help: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M9.6 9.4a2.5 2.5 0 0 1 4.8 1c0 1.7-2.4 2.1-2.4 3.6' }], ['circle', { cx: 12, cy: 17.2, r: 1.1, fill: 'currentColor', stroke: 'none' }]],
    list: [['path', { d: 'M8.5 6.5h11M8.5 12h11M8.5 17.5h11' }], ['circle', { cx: 4.8, cy: 6.5, r: 1.1, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 4.8, cy: 12, r: 1.1, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 4.8, cy: 17.5, r: 1.1, fill: 'currentColor', stroke: 'none' }]],
    grid: [['rect', { x: 4, y: 4, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 13, y: 4, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 4, y: 13, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 13, y: 13, width: 7, height: 7, rx: 1.5 }]],
    pencil: [['path', { d: 'M15.5 4.5l4 4L8 20H4v-4z' }], ['path', { d: 'M13 7l4 4' }]],
    copy: [['rect', { x: 9, y: 9, width: 11, height: 11, rx: 2 }], ['path', { d: 'M5 15V6a2 2 0 0 1 2-2h8' }]],
    download: [['path', { d: 'M12 4v11M7 10.5l5 5 5-5M5 20h14' }]],
    upload: [['path', { d: 'M12 16V5M7 9.5l5-5 5 5M5 20h14' }]],
    printer: [['path', { d: 'M7 9V4h10v5' }], ['rect', { x: 4, y: 9, width: 16, height: 8, rx: 2 }], ['path', { d: 'M7 14h10v6H7z' }]],
    trash: [['path', { d: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13' }], ['path', { d: 'M10.5 11v5M13.5 11v5' }]],
    undo: [['path', { d: 'M9 14L4.5 9.5 9 5' }], ['path', { d: 'M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3' }]],
    redo: [['path', { d: 'M15 14l4.5-4.5L15 5' }], ['path', { d: 'M19.5 9.5H10a5.5 5.5 0 0 0 0 11h3' }]],
    repeat: [['path', { d: 'M17 3.5l3 3-3 3' }], ['path', { d: 'M4 11.5v-1a4 4 0 0 1 4-4h12' }], ['path', { d: 'M7 20.5l-3-3 3-3' }], ['path', { d: 'M20 12.5v1a4 4 0 0 1-4 4H4' }]],
    save: [['path', { d: 'M5 4h11l3 3v13H5z' }], ['path', { d: 'M8 4v5h7V4M8 20v-6h8v6' }]],
    globe: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M3 12h18M12 3c2.5 2.7 3.5 5.7 3.5 9s-1 6.3-3.5 9c-2.5-2.7-3.5-5.7-3.5-9s1-6.3 3.5-9z' }]],
    metronome: [['path', { d: 'M9 3.5h6L19 20.5H5z' }], ['path', { d: 'M12 16l5-9' }], ['path', { d: 'M7.5 16h9' }]],
    sheet: [['path', { d: 'M9 17.5V5.5l11-2v12' }], ['circle', { cx: 6.5, cy: 17.5, r: 2.5 }], ['circle', { cx: 17.5, cy: 15.5, r: 2.5 }]],
    pads: [['rect', { x: 4, y: 4, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 13, y: 4, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 4, y: 13, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 13, y: 13, width: 7, height: 7, rx: 1.5, fill: 'currentColor' }]],
    palette: [['path', { d: 'M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2-.9 2-1.9 0-1.2-1-1.6-1-2.6 0-.9.7-1.5 1.7-1.5H17a3.5 3.5 0 0 0 3.5-3.5c0-4.1-3.8-7.5-8.5-7.5z' }], ['circle', { cx: 7.5, cy: 11, r: 1.2, fill: 'currentColor' }], ['circle', { cx: 10.5, cy: 7.5, r: 1.2, fill: 'currentColor' }], ['circle', { cx: 15, cy: 7.8, r: 1.2, fill: 'currentColor' }]],
    branch: [['circle', { cx: 6, cy: 6, r: 2.2 }], ['circle', { cx: 6, cy: 18, r: 2.2 }], ['circle', { cx: 18, cy: 7, r: 2.2 }], ['path', { d: 'M6 8.2v7.6M18 9.2c0 4.5-6 3.6-11.2 6.9' }]],
    briefcase: [['rect', { x: 3, y: 7, width: 18, height: 13, rx: 2.5 }], ['path', { d: 'M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18' }]],
    bug: [['rect', { x: 7, y: 7, width: 10, height: 13, rx: 5 }], ['path', { d: 'M12 11v9M7 12H3.5M20.5 12H17M7.5 17l-3 2M16.5 17l3 2M7.5 8.5 5 6M16.5 8.5 19 6M9.5 7a2.5 2.5 0 0 1 5 0' }]],
    keyboard: [['rect', { x: 2.5, y: 6, width: 19, height: 12, rx: 2 }], ['path', { d: 'M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M8 14h8' }]],
    clock: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 7v5l3 2' }]],
    tap: [['circle', { cx: 12, cy: 12, r: 3 }], ['path', { d: 'M12 3.5a8.5 8.5 0 0 1 8.5 8.5M12 20.5A8.5 8.5 0 0 1 3.5 12' }]],
    'eye-off': [['path', { d: 'M3 3l18 18' }], ['path', { d: 'M10.6 5.7A10.6 10.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17.6 17.6 0 0 1-3.2 4M6.6 6.7C3.9 8.4 2.5 12 2.5 12S6 18.5 12 18.5c1.8 0 3.4-.6 4.7-1.4' }], ['path', { d: 'M9.9 9.9a3 3 0 0 0 4.2 4.2' }]],
    'chevron-left': [['path', { d: 'M15 6l-6 6 6 6' }]],
    'chevron-right': [['path', { d: 'M9 6l6 6-6 6' }]],
    'chevron-up': [['path', { d: 'M6 15l6-6 6 6' }]],
    'chevron-down': [['path', { d: 'M6 9l6 6 6-6' }]],
    grip: [['circle', { cx: 9, cy: 6, r: 1.3, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 15, cy: 6, r: 1.3, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 9, cy: 12, r: 1.3, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 15, cy: 12, r: 1.3, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 9, cy: 18, r: 1.3, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 15, cy: 18, r: 1.3, fill: 'currentColor', stroke: 'none' }]],
    eye: [['path', { d: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z' }], ['circle', { cx: 12, cy: 12, r: 3 }]],
    info: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 11v6M12 7.5h.01' }]],
    alert: [['path', { d: 'M12 3.5l9.5 16.5h-19z' }], ['path', { d: 'M12 10v4.5M12 17.5h.01' }]]
  };
  function Icon(props) {
    var name = props.name, size = props.size || 20;
    var parts = ICONS[name] || ICONS.info;
    var rest = omit(props, ['name', 'size', 'label', 'className']);
    return h('svg', Object.assign({
      className: cx('tt-icon', props.className), width: size, height: size, viewBox: '0 0 24 24',
      fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
      role: props.label ? 'img' : undefined, 'aria-label': props.label, 'aria-hidden': props.label ? undefined : true, focusable: 'false'
    }, rest), parts.map(function (p, i) { return h(p[0], Object.assign({ key: i }, p[1])); }));
  }
  Icon.names = Object.keys(ICONS);

  /* ---------------- Wordmark ---------------- */
  function Wordmark(props) {
    var size = props.size || 'md';
    var inner = [h('span', { key: 'a' }, 'tap'), h('span', { key: 'b', className: 'tt-wordmark__amp' }, '&'), h('span', { key: 'c' }, 'tap')];
    var cls = cx('tt-wordmark', 'tt-wordmark--' + size, props.className);
    if (props.href) return h('a', { className: cls, href: props.href, 'aria-label': props.label || 'tap&tap — home', title: props.title }, inner);
    if (props.onClick) return h('button', { type: 'button', className: cx(cls, 'tt-wordmark--btn'), onClick: props.onClick, 'aria-label': props.label || 'tap&tap', title: props.title }, inner);
    return h('span', { className: cls, 'aria-label': 'tap&tap' }, inner);
  }

  /* ---------------- Button ---------------- */
  function Button(props) {
    var variant = props.variant || 'secondary', size = props.size || 'md';
    var rest = omit(props, ['variant', 'size', 'icon', 'iconRight', 'children', 'className', 'block', 'as']);
    var tag = props.as || (props.href ? 'a' : 'button');
    if (tag === 'button' && !rest.type) rest.type = 'button';
    var isz = size === 'lg' ? 22 : size === 'sm' ? 16 : 18;
    return h(tag, Object.assign({ className: cx('tt-btn', 'tt-btn--' + variant, 'tt-btn--' + size, props.block && 'tt-btn--block', props.className) }, rest),
      props.icon ? h(Icon, { name: props.icon, size: isz }) : null,
      props.children != null ? h('span', { className: 'tt-btn__label' }, props.children) : null,
      props.iconRight ? h(Icon, { name: props.iconRight, size: isz }) : null);
  }

  function IconButton(props) {
    var rest = omit(props, ['icon', 'label', 'variant', 'size', 'active', 'className', 'shortcut']);
    return h('button', Object.assign({
      type: 'button', 'aria-label': props.label, 'data-tip': props.label + (props.shortcut ? ' · ' + props.shortcut : ''), 'aria-keyshortcuts': props.shortcut || undefined,
      className: cx('tt-iconbtn', 'tt-iconbtn--' + (props.variant || 'ghost'), 'tt-iconbtn--' + (props.size || 'md'), props.active && 'is-active', props.className)
    }, rest), h(Icon, { name: props.icon, size: props.size === 'sm' ? 18 : 20 }), props.shortcut ? h('kbd', { className: 'tt-kbadge', 'aria-hidden': true }, props.shortcut) : null);
  }

  /* ---------------- SegmentedControl ---------------- */
  function SegmentedControl(props) {
    var opts = props.options || [];
    var s = useControlled(props.value, props.defaultValue !== undefined ? props.defaultValue : (opts[0] && opts[0].value), props.onChange);
    var ref = useRef(null);
    var showKeys = props.showKeys !== false;
    function onKey(e) {
      if (props.disabled) return;
      var idx = opts.findIndex(function (o) { return o.value === s[0]; });
      var d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!d) return;
      e.preventDefault(); e.stopPropagation();
      var n = (idx + d + opts.length) % opts.length;
      s[1](opts[n].value);
      var btns = ref.current && ref.current.querySelectorAll('[role=radio]');
      if (btns && btns[n]) btns[n].focus();
    }
    return h('div', { ref: ref, role: 'radiogroup', 'aria-label': props.label, 'aria-disabled': props.disabled || undefined, className: cx('tt-seg', 'tt-seg--' + (props.size || 'md'), props.block && 'tt-seg--block', props.disabled && 'is-disabled', props.className), onKeyDown: onKey },
      opts.map(function (o) {
        var on = o.value === s[0];
        return h('button', {
          key: String(o.value), type: 'button', role: 'radio', 'aria-checked': on, tabIndex: on ? 0 : -1, disabled: props.disabled || o.disabled,
          'aria-keyshortcuts': o.key || undefined,
          className: cx('tt-seg__opt', on && 'is-on'), onClick: function () { s[1](o.value); }, title: o.title
        }, o.icon ? h(Icon, { name: o.icon, size: 16 }) : null, o.label != null ? h('span', { className: 'tt-seg__label' }, o.label) : null,
          showKeys && o.key ? h('kbd', { className: 'tt-seg__key', 'aria-hidden': true }, o.key) : null);
      }));
  }

  /* ---------------- Switch ---------------- */
  function Switch(props) {
    var s = useControlled(props.checked, !!props.defaultChecked, props.onChange);
    return h('label', { className: cx('tt-switch', props.disabled && 'is-disabled', props.className) },
      h('button', { type: 'button', role: 'switch', 'aria-checked': !!s[0], className: 'tt-switch__track', onClick: function () { s[1](!s[0]); }, disabled: props.disabled },
        h('span', { className: 'tt-switch__thumb' })),
      props.label ? h('span', { className: 'tt-switch__label' }, props.label) : null);
  }

  /* ---------------- Badge ---------------- */
  function Badge(props) {
    return h('span', { className: cx('tt-badge', 'tt-badge--' + (props.tone || 'neutral'), props.className) },
      props.icon ? h(Icon, { name: props.icon, size: 14 }) : null, h('span', null, props.children));
  }

  /* ---------------- TextField ---------------- */
  var fid = 0;
  function TextField(props) {
    var idRef = useRef(props.id || ('tt-f-' + (++fid)));
    var id = idRef.current;
    var rest = omit(props, ['label', 'hint', 'error', 'icon', 'className', 'id', 'action']);
    var describedBy = (props.error || props.hint) ? id + '-d' : undefined;
    return h('div', { className: cx('tt-field', props.error && 'is-error', props.disabled && 'is-disabled', props.className) },
      props.label ? h('label', { className: 'tt-field__label', htmlFor: id }, props.label) : null,
      h('div', { className: 'tt-field__box' },
        props.icon ? h(Icon, { name: props.icon, size: 18, className: 'tt-field__icon' }) : null,
        h('input', Object.assign({ id: id, className: 'tt-field__input', 'aria-invalid': props.error ? true : undefined, 'aria-describedby': describedBy }, rest)),
        props.action || null),
      (props.error || props.hint) ? h('p', { id: describedBy, className: 'tt-field__note' },
        props.error ? h(Icon, { name: 'alert', size: 14 }) : null, props.error || props.hint) : null);
  }

  /* ---------------- Dialog ---------------- */
  function Dialog(props) {
    var titleId = useRef('tt-dlg-' + (++fid)).current;
    var cardRef = useRef(null);
    useEffect(function () {
      if (!props.open) return;
      var prev = document.activeElement;
      var first = cardRef.current && cardRef.current.querySelector('button, input');
      if (first) first.focus();
      function onKey(e) { if (e.key === 'Escape' && props.onCancel) { e.preventDefault(); props.onCancel(); } }
      window.addEventListener('keydown', onKey);
      return function () { window.removeEventListener('keydown', onKey); if (prev && prev.focus) prev.focus(); };
    }, [props.open]);
    if (!props.open) return null;
    return toBody(h('div', { className: cx('tt-dialog', props.inline && 'tt-dialog--inline', props.className) },
      h('div', { className: 'tt-dialog__scrim', onClick: props.onCancel }),
      h('div', { ref: cardRef, className: 'tt-dialog__card', role: props.tone === 'danger' ? 'alertdialog' : 'dialog', 'aria-modal': true, 'aria-labelledby': titleId },
        h('h2', { id: titleId, className: 'tt-dialog__title' }, props.title),
        props.children ? h('div', { className: 'tt-dialog__body' }, props.children) : null,
        h('div', { className: 'tt-dialog__actions' },
          h(Button, { variant: 'ghost', onClick: props.onCancel }, props.cancelLabel || 'Cancel'),
          h(Button, { variant: props.tone === 'danger' ? 'danger' : 'primary', icon: props.confirmIcon, onClick: props.onConfirm }, props.confirmLabel || 'OK')))), props.inline);
  }

  /* ---------------- Toast ---------------- */
  var TOAST_ICON = { success: 'check', danger: 'alert', info: 'info' };
  function Toast(props) {
    var t = props.tone || 'info';
    return h('div', { className: cx('tt-toast', 'tt-toast--' + t, props.className), role: t === 'danger' ? 'alert' : 'status' },
      h('span', { className: 'tt-toast__icon' }, h(Icon, { name: props.icon || TOAST_ICON[t], size: 18 })),
      h('div', { className: 'tt-toast__text' }, h('strong', null, props.title), props.message ? h('span', null, props.message) : null),
      props.onClose ? h(IconButton, { icon: 'x', size: 'sm', label: props.closeLabel || 'Close', onClick: props.onClose }) : null);
  }

  /* ---------------- KeyHint ---------------- */
  function KeyHint(props) {
    return h('span', { className: cx('tt-key', props.active && 'is-active', props.tone && 'tt-key--tone tt-tone--' + props.tone, props.plain && 'tt-key--plain', props.className) },
      props.label ? h('span', { className: 'tt-key__label' }, props.label) : null,
      h('kbd', { className: 'tt-key__cap' }, props.keyLabel));
  }

  /* ---------------- ShortcutBar ---------------- */
  var SHORTCUTS = {
    metronome: {
      en: [['Space', 'Play / Stop'], ['↑ ↓', 'BPM ±1 · hold ±10'], ['← →', 'Sound'], ['Q W E R', 'Time signature'], ['A S D F', 'Subdivision'], ['T', 'Tap tempo']],
      vi: [['Space', 'Bắt đầu / Dừng'], ['↑ ↓', 'BPM ±1 · giữ ±10'], ['← →', 'Âm thanh'], ['Q W E R', 'Time signature'], ['A S D F', 'Subdivision'], ['T', 'Tap tempo']]
    },
    editor: {
      en: [['Space', 'Play / Stop'], ['⇧ Space', 'Play from the start'], ['Ctrl/⌘ Z', 'Undo'], ['Ctrl Y · ⌘⇧Z', 'Redo'], ['R', 'Record'], ['M', 'Metronome on/off'], ['T', 'Crash 1'], ['I', 'Crash 2'], ['K', 'Ride'], ['O', 'Ride bell'], ['G', 'Hi-hat (closed)'], ['F', 'Open hi-hat'], ['V', 'Hi-hat pedal'], ['Y', 'Tom 1 (high)'], ['U', 'Tom 2 (low)'], ['J', 'Floor tom'], ['H', 'Snare'], ['N', 'Cross stick'], ['B', 'Kick']],
      vi: [['Space', 'Phát / Dừng'], ['⇧ Space', 'Phát lại từ đầu'], ['Ctrl/⌘ Z', 'Hoàn tác'], ['Ctrl Y · ⌘⇧Z', 'Làm lại'], ['R', 'Ghi'], ['M', 'Bật/tắt metronome'], ['T', 'Crash 1'], ['I', 'Crash 2'], ['K', 'Ride'], ['O', 'Ride bell'], ['G', 'Hi-hat đóng'], ['F', 'Hi-hat mở'], ['V', 'Hi-hat pedal'], ['Y', 'Tom 1 (cao)'], ['U', 'Tom 2 (trầm)'], ['J', 'Floor tom'], ['H', 'Snare'], ['N', 'Cross stick'], ['B', 'Kick']]
    }
  };
  function ShortcutBar(props) {
    var lang = props.lang || 'en';
    var items = props.items || (SHORTCUTS[props.context || 'metronome'] || SHORTCUTS.metronome)[lang] || SHORTCUTS.metronome.en;
    return h('div', { className: cx('tt-shortcuts', props.className), style: props.style, role: 'note', 'aria-label': lang === 'vi' ? 'Phím tắt' : 'Keyboard shortcuts' },
      items.map(function (it) {
        return h('span', { key: it[0], className: 'tt-shortcuts__item' }, h('kbd', { className: 'tt-shortcuts__cap' }, it[0]), h('span', null, it[1]));
      }));
  }

  /* ---------------- NavBar ---------------- */
  var NAV_COPY = {
    en: { metronome: 'METRONOME', sheets: 'SHEETS', lang: 'Language', shortcuts: 'Keyboard shortcuts', main: 'Main', look: 'Look', reload: 'tap&tap — reload', tour: 'Guided tour', theme: 'Colour theme', keys: 'Show shortcuts on buttons' },
    vi: { metronome: 'METRONOME', sheets: 'SHEETS', lang: 'Ngôn ngữ', shortcuts: 'Phím tắt', main: 'Điều hướng chính', look: 'Giao diện', reload: 'tap&tap — tải lại trang', tour: 'Hướng dẫn sử dụng', theme: 'Bảng màu', keys: 'Hiện phím tắt trên nút' }
  };
  /* swatches only preview a theme; the real values live in tokens.json */
  var THEMES = [
    { id: 'light', name: { en: 'Practice room', vi: 'Phòng tập' }, sw: ['#fff7ee', '#d46743', '#bfe7ea'] },
    { id: 'dark', name: { en: 'Espresso', vi: 'Espresso' }, sw: ['#1a1310', '#e89b5b', '#bfe7ea'] },
    { id: 'neon', name: { en: 'Neon', vi: 'Neon' }, sw: ['#0a0a0a', '#ff2d95', '#007ba7'] },
    { id: 'royal', name: { en: 'Royal', vi: 'Royal' }, sw: ['#e5e4e2', '#eaaa00', '#3a0f34'] },
    { id: 'volt', name: { en: 'Volt', vi: 'Volt' }, sw: ['#030407', '#d4ff24', '#1558c9'] },
    { id: 'orchid', name: { en: 'Orchid', vi: 'Orchid' }, sw: ['#e7b0de', '#ff5a0a', '#400849'] }
  ];
  var PAGES = ['metronome', 'sheets'];
  function LookMenu(props) {
    var t = props.copy, ref = useRef(null);
    useEffect(function () {
      function out(e) { if (ref.current && !ref.current.contains(e.target) && !(props.anchor.current && props.anchor.current.contains(e.target))) props.onClose(); }
      function esc(e) { if (e.key === 'Escape') props.onClose(); }
      document.addEventListener('pointerdown', out); window.addEventListener('keydown', esc);
      return function () { document.removeEventListener('pointerdown', out); window.removeEventListener('keydown', esc); };
    }, []);
    return h('div', { ref: ref, className: 'tt-pop', role: 'dialog', 'aria-label': t.look },
      h('p', { className: 'tt-pop__title' }, t.theme),
      h('div', { className: 'tt-themes', role: 'radiogroup', 'aria-label': t.theme }, THEMES.map(function (th) {
        var on = th.id === props.theme;
        return h('button', { key: th.id, type: 'button', role: 'radio', 'aria-checked': on, className: cx('tt-theme', on && 'is-on'), onClick: function () { props.onTheme(th.id); } },
          h('span', { className: 'tt-theme__sw', 'aria-hidden': true }, th.sw.map(function (c, i) { return h('i', { key: i, style: { background: c } }); })),
          h('span', { className: 'tt-theme__name' }, th.name[props.lang] || th.name.en));
      })),
      props.onKeys ? h('div', { className: 'tt-pop__row' }, h(Switch, { label: t.keys, checked: props.keys, onChange: props.onKeys })) : null);
  }
  function NavBar(props) {
    var lang = useControlled(props.lang, props.defaultLang || detectLang(), props.onLangChange);
    var page = useControlled(props.page, props.defaultPage || 'metronome', props.onPageChange);
    var t = NAV_COPY[lang[0]] || NAV_COPY.en;
    var listRef = useRef(null), lookRef = useRef(null);
    var ind = useState(null), look = useState(false);
    var measure = useCallback(function () {
      var el = listRef.current && listRef.current.querySelector('[data-page="' + page[0] + '"]');
      if (el) ind[1]({ x: el.offsetLeft, w: el.offsetWidth });
    }, [page[0], lang[0]]);
    useLayoutEffect(measure, [measure]);
    useEffect(function () {
      window.addEventListener('resize', measure);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
      return function () { window.removeEventListener('resize', measure); };
    }, [measure]);
    function onKey(e) {
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault(); e.stopPropagation();
      var n = PAGES[(PAGES.indexOf(page[0]) + d + PAGES.length) % PAGES.length];
      page[1](n);
      var b = listRef.current && listRef.current.querySelector('[data-page="' + n + '"]');
      if (b) b.focus();
    }
    return h('header', { className: cx('tt-nav', props.className) },
      /* the logo reloads the app (like F5); homeHref turns it into a plain link instead */
      h(Wordmark, { href: props.homeHref, size: 'md', className: 'tt-nav__logo', label: t.reload, title: t.reload, onClick: props.homeHref ? undefined : (props.onLogoClick || function () { window.location.reload(); }) }),
      h('nav', { className: 'tt-nav__links', 'aria-label': t.main, ref: listRef, role: 'tablist', onKeyDown: onKey },
        ind[0] ? h('span', { className: 'tt-nav__ind', 'aria-hidden': true, style: { width: ind[0].w + 'px', transform: 'translateX(' + ind[0].x + 'px)' } }) : null,
        PAGES.map(function (id) {
          var on = page[0] === id;
          return h('button', {
            key: id, type: 'button', role: 'tab', 'aria-selected': on, tabIndex: on ? 0 : -1, 'data-page': id, 'aria-controls': 'tt-page-' + id,
            className: cx('tt-nav__link', on && 'is-active'), onClick: function () { page[1](id); }
          }, h(Icon, { name: id === 'metronome' ? 'metronome' : 'sheet', size: 18 }), h('span', { className: 'tt-nav__text' }, t[id]));
        })),
      h('div', { className: 'tt-nav__tools' },
        h(SegmentedControl, { size: 'sm', label: t.lang, value: lang[0], onChange: lang[1], options: [{ value: 'vi', label: 'VI' }, { value: 'en', label: 'EN' }] }),
        props.onThemeChange ? h('div', { className: 'tt-nav__look', ref: lookRef },
          h(IconButton, { icon: 'palette', variant: 'outline', label: t.look, active: look[0], 'aria-expanded': look[0], 'aria-haspopup': 'dialog', onClick: function () { look[1](!look[0]); } }),
          look[0] ? h(LookMenu, { copy: t, lang: lang[0], anchor: lookRef, theme: props.theme || 'light', onTheme: props.onThemeChange, keys: props.showKeys !== false, onKeys: props.onShowKeysChange, onClose: function () { look[1](false); } }) : null) : null,
        props.onHelp ? h(IconButton, { icon: 'help', variant: 'outline', label: t.tour, className: 'tt-nav__help', onClick: props.onHelp }) : null,
        props.onShortcutsClick ? h(IconButton, { icon: 'keyboard', variant: 'outline', label: t.shortcuts, className: 'tt-nav__kbd', onClick: props.onShortcutsClick }) : null));
  }

  /* ---------------- Backdrop: blurred colour fields, cursor trail ---------------- */
  function Backdrop() {
    return h('div', { className: 'tt-backdrop', 'aria-hidden': true },
      h('div', { className: 'tt-art' }, h('span', null), h('span', null), h('span', null), h('span', null)));
  }
  /* trail glyphs: quarter, eighth, sixteenth, thirty-second, beamed eighths, beamed sixteenths, sharp, flat, natural */
  var NOTE_KINDS = 9;
  function drawNote(ctx, kind) {
    function head(x, y) { ctx.beginPath(); ctx.ellipse(x, y, 4.2, 3.2, -0.35, 0, Math.PI * 2); ctx.fill(); }
    function stem(x, y1, y2) { ctx.fillRect(x, y1, 1.6, y2 - y1); }
    function flags(x, y, n) { for (var k = 0; k < n; k++) { var yy = y + k * 4.2; ctx.beginPath(); ctx.moveTo(x + 1.6, yy); ctx.bezierCurveTo(x + 1.6, yy + 3.4, x + 7.6, yy + 4, x + 6.6, yy + 8.6); ctx.bezierCurveTo(x + 6, yy + 5.8, x + 3.6, yy + 4.8, x + 1.6, yy + 4.4); ctx.fill(); } }
    function beam(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x2, y2 + 3); ctx.lineTo(x1, y1 + 3); ctx.closePath(); ctx.fill(); }
    switch (kind) {
      case 0: head(-3, 6); stem(-0.2, -9, 6); break;
      case 1: head(-3, 6); stem(-0.2, -9, 6); flags(-0.2, -9, 1); break;
      case 2: head(-3, 6); stem(-0.2, -11, 6); flags(-0.2, -11, 2); break;
      case 3: head(-3, 6); stem(-0.2, -13, 6); flags(-0.2, -13, 3); break;
      case 4: head(-3, 6); head(8, 3); stem(-0.2, -9, 6); stem(10.8, -12, 3); beam(-0.2, -9, 12.4, -12); break;
      case 5: head(-3, 6); head(8, 3); stem(-0.2, -9, 6); stem(10.8, -12, 3); beam(-0.2, -9, 12.4, -12); beam(-0.2, -4.6, 12.4, -7.6); break;
      case 6: ctx.fillRect(-2.6, -8, 1.3, 16); ctx.fillRect(1.6, -9, 1.3, 16); beam(-5.2, -1.6, 5.4, -4); beam(-5.2, 3.6, 5.4, 1.2); break;
      case 7: ctx.fillRect(-3, -11, 1.4, 17.5); ctx.save(); ctx.lineWidth = 1.8; ctx.strokeStyle = ctx.fillStyle; ctx.beginPath(); ctx.moveTo(-2, 1.2); ctx.bezierCurveTo(2.4, -3, 7, 0.4, -2, 6.2); ctx.stroke(); ctx.restore(); break;
      default: ctx.fillRect(-3, -10, 1.3, 15); ctx.fillRect(2, -5, 1.3, 15); beam(-3, -1.6, 3.3, -3); beam(-3, 3.4, 3.3, 2); break;
    }
  }
  /* Music glyphs for the trail (Unicode musical symbols, drawn with the "Noto Music" font): notes, beamed notes, clefs,
     accidentals, rests, hairpins and articulated notes — the same set as a printed symbol chart.
     s = size factor, w = how often it appears, flip = stem down (for a mark above the head), m = mark drawn above. */
  var TRAIL_GLYPHS = [
    { g: '\uD834\uDD5D', s: 1.5, w: 2 }, { g: '\uD834\uDD5E', s: 1.15, w: 3 }, { g: '\uD834\uDD5F', s: 1.15, w: 5 }, { g: '\uD834\uDD60', s: 1.15, w: 5 },
    { g: '\uD834\uDD61', s: 1.1, w: 4 }, { g: '\uD834\uDD62', s: 1.05, w: 2 }, { g: '\u266B', s: 1.55, w: 5 }, { g: '\u266C', s: 1.55, w: 4 },
    { g: '\uD834\uDD1E', s: 0.85, w: 2 }, { g: '\uD834\uDD22', s: 1, w: 2 }, { g: '\uD834\uDD21', s: 0.95, w: 1 },
    { g: '\u266F', s: 1.6, w: 2 }, { g: '\u266D', s: 1.6, w: 2 }, { g: '\uD834\uDD2B', s: 1.5, w: 1 }, { g: '\u266E', s: 1.6, w: 1 }, { g: '\uD834\uDD2A', s: 1.6, w: 1 },
    { g: '\uD834\uDD3B', s: 1.6, w: 1 }, { g: '\uD834\uDD3C', s: 1.6, w: 1 }, { g: '\uD834\uDD3D', s: 1.3, w: 1 }, { g: '\uD834\uDD3E', s: 1.3, w: 1 },
    { g: '\uD834\uDD3F', s: 1.25, w: 1 }, { g: '\uD834\uDD40', s: 1.2, w: 1 },
    { g: '\uD834\uDD92', s: 1.2, w: 1 }, { g: '\uD834\uDD93', s: 1.2, w: 1 }, { g: '\uD834\uDD10', s: 1.4, w: 1 },
    { g: '\uD834\uDD5F', s: 1.15, w: 1, flip: true, m: '\u2022' }, { g: '\uD834\uDD5F', s: 1.15, w: 1, flip: true, m: '\u2013' },
    { g: '\uD834\uDD5F', s: 1.15, w: 1, flip: true, m: '>' }, { g: '\uD834\uDD5F', s: 1.15, w: 1, flip: true, m: '^' }
  ];
  var TRAIL_W = TRAIL_GLYPHS.reduce(function (a, g) { return a + g.w; }, 0);
  function pickGlyph() { var r = Math.random() * TRAIL_W; for (var i = 0; i < TRAIL_GLYPHS.length; i++) { r -= TRAIL_GLYPHS[i].w; if (r <= 0) return i; } return 0; }
  function drawGlyph(ctx, k, px, haveFont) {
    var G = TRAIL_GLYPHS[k];
    if (!haveFont) { drawNote(ctx, k % NOTE_KINDS); return; }
    var f = Math.round(px * G.s);
    ctx.font = f + 'px "Noto Music", serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (G.flip) { ctx.save(); ctx.rotate(Math.PI); ctx.fillText(G.g, 0, 0); ctx.restore(); }
    else ctx.fillText(G.g, 0, 0);
    if (G.m) { ctx.font = '700 ' + Math.round(f * 0.42) + 'px system-ui, sans-serif'; ctx.fillText(G.m, f * 0.06, -f * 0.62); }
  }

  /* Hidden score: the whole background is one sheet of music (staves, clefs, bar lines, notes, rests, accidentals) that
     stays still and is invisible. Where the pointer goes it is lit up through a soft round spotlight that fades towards its
     edge; the places just passed keep a fading glow for a moment. */
  function buildScore(w, h, dpr, color, haveFont) {
    var off = document.createElement('canvas'); off.width = Math.max(1, Math.round(w * dpr)); off.height = Math.max(1, Math.round(h * dpr));
    var c = off.getContext('2d'); if (!c) return off;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.strokeStyle = color; c.fillStyle = color; c.lineWidth = 1; c.lineCap = 'round';
    var seed = 20261112; function rnd() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    var S = 9, FS = S * 4, sys = S * 4 + 70, row = 0;
    var NOTES = [2, 3, 3, 3, 4, 4, 5, 1], RESTS = [18, 19, 20, 21], ACC = [11, 12, 14];
    function glyph(k, x, y, scale) {
      if (haveFont) { var G = TRAIL_GLYPHS[k]; c.font = Math.round(FS * (scale || 1)) + 'px "Noto Music", serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(G.g, x, y); }
      else { c.save(); c.translate(x, y); c.scale(1.4 * (scale || 1), 1.4 * (scale || 1)); drawNote(c, k % NOTE_KINDS); c.restore(); }
    }
    for (var y0 = 46; y0 < h + sys; y0 += sys, row++) {
      var x0 = 28 + (row % 2) * 14, x1 = w - 28;
      c.globalAlpha = 0.9; for (var l = 0; l < 5; l++) { c.beginPath(); c.moveTo(x0, y0 + l * S + 0.5); c.lineTo(x1, y0 + l * S + 0.5); c.stroke(); }
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0, y0 + 4 * S); c.stroke();
      c.globalAlpha = 1;
      glyph(row % 3 === 2 ? 9 : 8, x0 + 20, y0 + 2 * S + (row % 3 === 2 ? -S * 0.5 : S * 0.2), row % 3 === 2 ? 1.05 : 1);
      var x = x0 + 58, nextBar = x + 210 + rnd() * 90;
      while (x < x1 - 30) {
        var r = rnd(), p = Math.floor(rnd() * 11) - 1, y = y0 + p * S / 2;
        if (r < 0.1) { glyph(RESTS[Math.floor(rnd() * RESTS.length)], x, y0 + 2 * S, 1); x += 30; }
        else if (r < 0.28) { glyph(rnd() < 0.5 ? 6 : 7, x + 8, y, 1.5); x += 50; }
        else {
          if (r > 0.9) { glyph(ACC[Math.floor(rnd() * ACC.length)], x - 2, y, 1.15); x += 14; }
          glyph(NOTES[Math.floor(rnd() * NOTES.length)], x, y, 1);
          if (p <= -1) { c.beginPath(); c.moveTo(x - 9, y0 - S); c.lineTo(x + 7, y0 - S); c.stroke(); }
          if (p >= 9) { c.beginPath(); c.moveTo(x - 9, y0 + 5 * S); c.lineTo(x + 7, y0 + 5 * S); c.stroke(); }
          x += 26 + rnd() * 16;
        }
        if (x > nextBar && x < x1 - 40) { c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y0 + 4 * S); c.stroke(); x += 24; nextBar = x + 210 + rnd() * 90; }
      }
      c.beginPath(); c.moveTo(x1, y0); c.lineTo(x1, y0 + 4 * S); c.stroke();
    }
    return off;
  }
  function CursorTrail(props) {
    var ref = useRef(null);
    useEffect(function () {
      try { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || window.matchMedia('(pointer: coarse)').matches) return; } catch (e) { /* no matchMedia */ }
      var cv = ref.current; if (!cv || !cv.getContext) return;
      var ctx = null; try { ctx = cv.getContext('2d'); } catch (e) { ctx = null; }
      if (!ctx) return;
      var R = 60, TRAIL = 1600, PEAK = 0.85, lastSpot = null;
      var dpr = Math.min(2, window.devicePixelRatio || 1), W = 0, H = 0, score = null, color = '', haveFont = false, colorT = 0;
      var cur = null, curA = 0, spots = [], raf = 0, lastT = 0, lastMove = 0, pos = null;
      function size() { var r = cv.getBoundingClientRect(); W = r.width; H = r.height; cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr)); score = null; }
      /* The score is drawn once in plain white and tinted per light spot with the theme colour that stands out most against the
         backdrop right there: the backdrop colour at a point is estimated from the page background and the blurred colour blobs
         (their real positions, sizes, colours and opacity), and the candidate colours are the theme's art, primary, accent,
         ink and background colours: of those that stand out (≥ 2.5:1) the most colourful wins — so neon notes over blue, blue notes over neon, etc. */
      var pal = [], bgRGB = [0, 0, 0], blobs = [], blobT = 0, tmp = document.createElement('canvas'), tctx = tmp.getContext('2d');
      function rgbOf(str) { tctx.fillStyle = '#000'; tctx.fillStyle = str; var s = tctx.fillStyle; if (s[0] === '#') return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)]; var m = s.match(/[\d.]+/g); return m ? [+m[0], +m[1], +m[2]] : [0, 0, 0]; }
      function lum(c) { var a = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }
      function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
      function chroma(c) { return (Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2])) / 255; }
      function readTheme() {
        var cs = getComputedStyle(document.documentElement), seen = {};
        pal = ['--art-1', '--art-2', '--art-3', '--primary', '--accent', '--ink', '--bg'].map(function (v) { return (cs.getPropertyValue(v) || '').trim(); }).filter(function (v) { return v && !seen[v] && (seen[v] = 1); }).map(rgbOf);
        bgRGB = rgbOf((cs.getPropertyValue('--bg') || '#000').trim());
      }
      function readBlobs(now) {
        if (now - blobT < 120) return; blobT = now;
        var art = document.querySelector('.tt-art'); if (!art) { blobs = []; return; }
        var ao = parseFloat(getComputedStyle(art).opacity) || 1, cr = cv.getBoundingClientRect();
        blobs = [].slice.call(art.children).map(function (el) {
          var r = el.getBoundingClientRect(), s = getComputedStyle(el);
          return { x: r.left + r.width / 2 - cr.left, y: r.top + r.height / 2 - cr.top, r: r.width / 2, c: rgbOf(s.backgroundColor), a: (parseFloat(s.opacity) || 1) * ao };
        });
      }
      function backdropAt(x, y) {
        var c = bgRGB.slice();
        blobs.forEach(function (b) { var d = Math.hypot(x - b.x, y - b.y), k = Math.max(0, Math.min(1, (b.r + 90 - d) / 180)) * b.a; for (var i = 0; i < 3; i++) c[i] = c[i] * (1 - k) + b.c[i] * k; });
        return c;
      }
      function inkAt(x, y) {
        /* among colours that clearly stand out (≥ 2.5:1), the most colourful wins (contrast counts up to 4.5:1);
           if none stands out, the highest contrast wins */
        var bg = backdropAt(x, y), best = null, bs = -1, hi = null, hc = 0;
        pal.forEach(function (p) {
          var k = contrast(p, bg);
          if (k > hc) { hc = k; hi = p; }
          if (k >= 2.5) { var s = Math.min(4.5, k) * (0.15 + chroma(p)); if (s > bs) { bs = s; best = p; } }
        });
        best = best || hi;
        return best ? 'rgb(' + best.map(Math.round).join(',') + ')' : 'rgba(0,0,0,.5)';
      }
      function ensureScore(now) {
        if (now - colorT > 600 || !color) { var key = getComputedStyle(document.documentElement).getPropertyValue('--art-2') + getComputedStyle(document.documentElement).getPropertyValue('--bg'); colorT = now; if (key !== color) { color = key; readTheme(); } }
        if (!score) score = buildScore(W, H, dpr, '#fff', haveFont);
      }
      try { if (document.fonts && document.fonts.load) document.fonts.load('24px "Noto Music"', '\uD834\uDD1E\u266B').then(function (l) { haveFont = !!(l && l.length); score = null; kick(); }, function () {}); } catch (e) { /* no font API */ }
      size();
      /* one light spot: soft round mask × the score × the contrasting ink, drawn through a small scratch canvas */
      function spot(x, y, a, rad, ink) {
        var S = Math.ceil(rad * 2 * dpr); if (tmp.width !== S) { tmp.width = S; tmp.height = S; }
        tctx.setTransform(1, 0, 0, 1, 0, 0); tctx.globalCompositeOperation = 'source-over'; tctx.clearRect(0, 0, S, S);
        var g = tctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
        /* a soft round light: brightest in the middle and fading smoothly to nothing at the rim (gaussian-like), no solid core */
        [[0, 1], [0.18, 0.86], [0.36, 0.6], [0.54, 0.34], [0.72, 0.14], [0.86, 0.04], [1, 0]].forEach(function (s) { g.addColorStop(s[0], 'rgba(0,0,0,' + (a * s[1]).toFixed(3) + ')'); });
        tctx.fillStyle = g; tctx.fillRect(0, 0, S, S);
        tctx.globalCompositeOperation = 'source-in'; tctx.drawImage(score, Math.round((x - rad) * dpr), Math.round((y - rad) * dpr), S, S, 0, 0, S, S);
        tctx.fillStyle = ink; tctx.fillRect(0, 0, S, S);
        ctx.drawImage(tmp, Math.round((x - rad) * dpr), Math.round((y - rad) * dpr));
      }
      function frame(now) {
        var dt = lastT ? now - lastT : 16; lastT = now;
        ensureScore(now);
        /* the light only lives while the pointer moves: it eases in on movement and, once the pointer rests
           (about 0.15 s without moving) or leaves, it fades away over roughly half a second */
        if (curA < 0.004 && !(cur && cur.inside && now - lastMove < 150)) pos = null;
        var target = cur && cur.inside && now - lastMove < 150 ? 1 : 0; curA += (target - curA) * Math.min(1, dt / (target ? 120 : 260));
        spots = spots.filter(function (s) { return now - s.t < TRAIL; });
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        readBlobs(now);
        spots.forEach(function (s) { var f = 1 - (now - s.t) / TRAIL, e2 = f * f * (3 - 2 * f); spot(s.x, s.y, PEAK * 0.62 * e2, R * 1.1 * (0.8 + 0.2 * e2), s.ink); });
        if (cur) { if (!pos) pos = { x: cur.x, y: cur.y }; var k = Math.min(1, dt / 70); pos.x += (cur.x - pos.x) * k; pos.y += (cur.y - pos.y) * k; }
        if (cur && curA > 0.004) spot(pos.x, pos.y, PEAK * curA, R * 1.15, inkAt(pos.x, pos.y));
        var moving = spots.length > 0 || Math.abs(target - curA) > 0.004 || target === 1;
        if (moving) raf = requestAnimationFrame(frame); else { raf = 0; lastT = 0; }
      }
      function kick() { if (!raf) raf = requestAnimationFrame(frame); }
      function onMove(e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        var inside = x >= 0 && y >= 0 && x <= r.width && y <= r.height, now = performance.now();
        /* a trail of soft lights along the path, spaced ~0.65 radius apart so neighbours only overlap at their faint rims:
           a long stroke leaves a smooth band that fades out over ~1.6 s, never a solid streak */
        if (inside && (!lastSpot || Math.hypot(x - lastSpot.x, y - lastSpot.y) > R * 0.65)) {
          lastSpot = { x: x, y: y, t: now, ink: inkAt(x, y) }; spots.push(lastSpot);
        }
        if (spots.length > 80) spots.splice(0, spots.length - 80);
        cur = { x: x, y: y, inside: inside }; lastMove = now;
        kick();
      }
      function onLeave() { if (cur) { cur.inside = false; kick(); } }
      function onHide() { if (document.hidden) { spots = []; if (cur) cur.inside = false; curA = 0; kick(); } }
      var ro2 = window.ResizeObserver ? new ResizeObserver(function () { size(); kick(); }) : null;
      if (ro2) ro2.observe(cv);
      window.addEventListener('pointermove', onMove, { passive: true });
      function onOut(e) { if (!e.relatedTarget) onLeave(); }
      window.addEventListener('mouseout', onOut); window.addEventListener('blur', onLeave);
      document.addEventListener('visibilitychange', onHide);
      window.addEventListener('resize', size);
      return function () { window.removeEventListener('pointermove', onMove); window.removeEventListener('mouseout', onOut); window.removeEventListener('blur', onLeave); document.removeEventListener('visibilitychange', onHide); window.removeEventListener('resize', size); if (ro2) ro2.disconnect(); if (raf) cancelAnimationFrame(raf); };
    }, []);
    return h('canvas', { ref: ref, className: 'tt-trail', 'aria-hidden': true });
  }

  /* ---------------- PageHeader ---------------- */
  function PageHeader(props) {
    return h('header', { className: cx('tt-phead', props.className) },
      h('div', { className: 'tt-phead__text' },
        h('h1', { className: 'tt-phead__title' }, props.title),
        props.description ? h('p', { className: 'tt-phead__desc' }, props.description) : null),
      props.actions ? h('div', { className: 'tt-phead__actions' }, props.actions) : null);
  }

  /* ---------------- AppFooter (credits) ---------------- */
  var FOOT_COPY = {
    en: { by: 'Made by', local: 'Your sheets stay in this browser · no sign-in, no ads', version: 'Version', issue: 'Report a bug' },
    vi: { by: 'Thực hiện bởi', local: 'Sheet chỉ lưu trên trình duyệt này · không đăng nhập, không quảng cáo', version: 'Phiên bản', issue: 'Báo lỗi' }
  };
  function AppFooter(props) {
    var t = FOOT_COPY[props.lang] || FOOT_COPY.en;
    var links = (props.links || []).slice();
    if (props.repoUrl) links.push({ icon: 'bug', label: t.issue, href: props.repoUrl.replace(/\/$/, '') + '/issues' });
    return h('footer', { className: cx('tt-foot', props.className) },
      h('p', { className: 'tt-foot__credit' }, '© ' + (props.year || new Date().getFullYear()) + ' ', h('span', { className: 'tt-foot__sr' }, t.by + ' '), h('strong', null, props.author || 'tap&tap')),
      h('p', { className: 'tt-foot__note' }, h(Icon, { name: 'info', size: 14 }), t.local),
      h('div', { className: 'tt-foot__end' },
        props.version ? h('span', { className: 'tt-foot__ver', title: t.version + ' ' + props.version + (props.build ? ' · ' + props.build : '') }, props.version) : null,
        h('nav', { className: 'tt-foot__links', 'aria-label': 'Links' }, links.map(function (l, i) {
          return h('a', { key: i, className: 'tt-foot__link', href: l.href, target: '_blank', rel: 'noopener noreferrer' }, l.icon ? h(Icon, { name: l.icon, size: 15 }) : null, l.label);
        }))));
  }

  /* ---------------- Tour (guided walkthrough) ---------------- */
  var TOUR_COPY = { en: { next: 'Next', back: 'Back', done: 'Done', skip: 'Skip' }, vi: { next: 'Tiếp', back: 'Quay lại', done: 'Xong', skip: 'Bỏ qua' } };
  /* steps: [{ page, target (CSS selector), title, text }]; only steps whose target is on the open page and visible are shown */
  var TOUR_STEPS = {
    en: [
      { page: 'metronome', target: '.tt-nav__links', title: 'Two pages', text: 'Metronome to practise with a click; Sheets to write drum grooves. Your work stays in this browser.' },
      { page: 'metronome', target: '#tt-page-metronome .tt-metro__read', title: 'Tempo', text: 'Click the number to type a tempo, or use − / + (keys ↓ ↑, hold for ±10).' },
      { page: 'metronome', target: '#tt-page-metronome .tt-metro__top .tt-play', title: 'Play / Stop', text: 'Start and stop the click. Space does the same.' },
      { page: 'metronome', target: '#tt-page-metronome .tt-metro__range', title: 'Tempo slider', text: 'Drag for big tempo changes, from 50 to 250 BPM.' },
      { page: 'metronome', target: '#tt-page-metronome .tt-metro__grid', title: 'Settings', text: 'Time signature (Q W E R), subdivision (A S D F) and the click sound (← →): Click, Woodblock, or Voice — every bar counted aloud over the click, with an emphatic \u201cONE\u201d on beat 1. Changes while playing start on the next bar.' },
      { page: 'metronome', target: '#tt-page-metronome .tt-metro__count', title: 'Count', text: 'The sounding beat grows and fills; the bar number counts up from Play.' },
      { page: 'metronome', target: '#tt-page-metronome .tt-metro__foot .tt-btn', title: 'Tap tempo', text: 'Tap twice or more (or press T) to set the tempo from your own beat.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-lib .tt-phead__actions .tt-btn--primary', title: 'New sheet', text: 'Start a new groove. Sheets save automatically.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-lib .tt-phead__actions .tt-btn--secondary', title: 'Import', text: 'Bring back a sheet exported from tap&tap (a .taptap.json file). Same name? It becomes “Name (1)”.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-lib__view', title: 'List or grid', text: 'Show your sheets as a list or as a grid of cards.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-scard', title: 'A sheet', text: 'Click the name to open it. The buttons rename, duplicate, export or delete it.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__tools .tt-play', title: 'Play from the cursor', text: 'Plays from where the cursor is; stopping leaves the cursor where playback was. Space does the same.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__tools .tt-seg', title: 'Time signature', text: 'Choose the meter of the sheet.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__addbar', title: 'Add bar', text: 'Adds a bar at the end. The staff starts a new line as needed.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__clear', title: 'Clear all', text: 'Removes every note after you confirm; Undo brings it back.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__staff', title: 'Staff', text: 'Click a line or space to add or remove that drum; right-click for accent, ghost, flam or open hi-hat; click or drag along the count row to move the lit cursor slot.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__kit', title: 'Drum kit', text: 'Click a drum or press its key to hear it. Press Record (R): playback starts with a click and what you play is written where the playhead is; Stop ends the take (one Undo removes it).' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__grid', title: 'Pads', text: 'Every step of every drum. Click to add or remove; right-click to choose how it is played.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-barsctl', title: 'Bars per line', text: 'Auto fits the space; or pick 1–4 bars per line.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-split', title: 'Resize', text: 'Drag the divider to give a section more room. Double-click to reset.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-panelhead__grip', title: 'Swap sections', text: 'Drag a section by this handle onto another to swap their places.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-panelhead__toggle', title: 'Fold a section', text: 'Hide a section you do not need; a slim rail in its place brings it back.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__hidebar', title: 'Hide the toolbar', text: 'More room for writing. Shortcuts keep working; “Show toolbar” brings it back.' },
      { page: '*', target: '.tt-nav__look', title: 'Look', text: 'Colour themes, and whether keyboard shortcuts show on the buttons.' },
      { page: '*', target: '.tt-nav__help', title: 'This tour', text: 'Open it again any time from here.' }
    ],
    vi: [
      { page: 'metronome', target: '.tt-nav__links', title: 'Hai trang', text: 'Metronome để tập theo tiếng click; Sheets để soạn groove trống. Dữ liệu nằm trên trình duyệt này.' },
      { page: 'metronome', target: '#tt-page-metronome .tt-metro__read', title: 'Tempo', text: 'Bấm vào số để gõ tempo, hoặc dùng − / + (phím ↓ ↑, giữ để nhảy ±10).' },
      { page: 'metronome', target: '#tt-page-metronome .tt-metro__top .tt-play', title: 'Bắt đầu / Dừng', text: 'Bật tắt tiếng click. Phím Space cũng vậy.' },
      { page: 'metronome', target: '#tt-page-metronome .tt-metro__range', title: 'Thanh tempo', text: 'Kéo để đổi tempo nhanh, từ 50 tới 250 BPM.' },
      { page: 'metronome', target: '#tt-page-metronome .tt-metro__grid', title: 'Cài đặt', text: 'Nhịp (Q W E R), chia phách (A S D F) và âm thanh của phách (← →): Click, Woodblock hoặc Giọng đếm — giọng đếm \u201cone, two, three, four\u201d ở mọi ô nhịp, có click bên dưới, nhấn mạnh \u201cONE\u201d ở phách 1. Đổi khi đang chạy sẽ áp dụng từ ô nhịp sau.' },
      { page: 'metronome', target: '#tt-page-metronome .tt-metro__count', title: 'Đếm phách', text: 'Phách đang kêu to và đậm lên; số ô nhịp đếm từ lúc bấm Play.' },
      { page: 'metronome', target: '#tt-page-metronome .tt-metro__foot .tt-btn', title: 'Tap tempo', text: 'Gõ từ hai lần trở lên (hoặc phím T) để lấy tempo theo nhịp của bạn.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-lib .tt-phead__actions .tt-btn--primary', title: 'Sheet mới', text: 'Bắt đầu một groove mới. Sheet tự động được lưu.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-lib .tt-phead__actions .tt-btn--secondary', title: 'Nhập file', text: 'Nhập lại sheet đã xuất từ tap&tap (file .taptap.json). Trùng tên sẽ thành “Tên (1)”.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-lib__view', title: 'Danh sách hoặc lưới', text: 'Xem các sheet dạng danh sách hoặc dạng thẻ.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-scard', title: 'Một sheet', text: 'Bấm vào tên để mở. Các nút để đổi tên, nhân bản, xuất file hoặc xoá.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__tools .tt-play', title: 'Phát từ con trỏ', text: 'Phát từ vị trí con trỏ; dừng lại thì con trỏ ở đúng chỗ vừa phát. Phím Space cũng vậy.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__tools .tt-seg', title: 'Nhịp', text: 'Chọn nhịp của sheet.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__addbar', title: 'Thêm ô nhịp', text: 'Thêm một ô nhịp ở cuối; khuông nhạc tự xuống dòng khi cần.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__clear', title: 'Xoá hết nốt', text: 'Xoá mọi nốt sau khi xác nhận; Hoàn tác để lấy lại.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__staff', title: 'Khuông nhạc', text: 'Bấm vào dòng/khe để thêm hoặc xoá trống đó; chuột phải để chọn accent, ghost, flam, hi-hat mở; bấm hoặc kéo dọc hàng số đếm để di chuyển ô con trỏ (vùng sáng).' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__kit', title: 'Bộ trống', text: 'Bấm vào trống hoặc phím tương ứng để nghe. Bấm Ghi (R): bản nhạc phát kèm tiếng click và trống bạn chơi được ghi tại vị trí đang phát; Dừng để kết thúc (một lần Hoàn tác là bỏ cả lượt ghi).' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__grid', title: 'Lưới nhập nốt', text: 'Từng bước của từng trống. Bấm để thêm/xoá; chuột phải để chọn cách đánh.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-barsctl', title: 'Ô nhịp mỗi dòng', text: 'Tự động theo chỗ trống, hoặc chọn 1–4 ô nhịp mỗi dòng.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-split', title: 'Đổi kích thước', text: 'Kéo thanh chia để nới rộng một phần. Nhấp đúp để đặt lại.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-panelhead__grip', title: 'Đổi chỗ các phần', text: 'Nắm tay nắm này kéo sang phần khác để đổi chỗ.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-panelhead__toggle', title: 'Thu gọn một phần', text: 'Ẩn phần không dùng; thanh mảnh ở chỗ cũ giúp mở lại.' },
      { page: 'sheets', target: '#tt-page-sheets .tt-editor__hidebar', title: 'Ẩn thanh công cụ', text: 'Thêm chỗ để soạn. Phím tắt vẫn hoạt động; “Hiện thanh công cụ” để mở lại.' },
      { page: '*', target: '.tt-nav__look', title: 'Giao diện', text: 'Bảng màu và bật/tắt phím tắt hiển thị trên nút.' },
      { page: '*', target: '.tt-nav__help', title: 'Hướng dẫn này', text: 'Mở lại bất cứ lúc nào từ đây.' }
    ]
  };
  function tourVisible(el) {
    if (!el) return false;
    if (el.closest('[inert], [aria-hidden="true"]')) return false;
    var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0;
  }
  function Tour(props) {
    var t = TOUR_COPY[props.lang] || TOUR_COPY.en;
    var steps = useState(function () { return (props.steps || []).filter(function (s) { return tourVisible(document.querySelector(s.target)); }); })[0];
    var i = useState(0), rect = useState(null), card = useRef(null), cpos = useState(null);
    var step = steps[i[0]];
    useLayoutEffect(function () {
      if (!step) return;
      var el = document.querySelector(step.target); if (!el) return;
      try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) { /* old browsers */ }
      function upd() { var r = el.getBoundingClientRect(); rect[1]({ x: r.left, y: r.top, w: r.width, h: r.height }); }
      upd(); var id = setTimeout(upd, 120);
      window.addEventListener('resize', upd); document.addEventListener('scroll', upd, true);
      return function () { clearTimeout(id); window.removeEventListener('resize', upd); document.removeEventListener('scroll', upd, true); };
    }, [i[0]]);
    useLayoutEffect(function () {
      var R0 = rect[0], el = card.current; if (!R0 || !el) return;
      /* the card never covers what it explains: try below, above, right, left; if nothing fits, take the spot that covers it least */
      var r = el.getBoundingClientRect(), z = 1;
      var cw = r.width, ch = r.height, vw = window.innerWidth, vh = window.innerHeight, pad = 14, m = 8;
      function cx(x) { return Math.max(m, Math.min(vw - cw - m, x)); }
      function cy(y) { return Math.max(m, Math.min(vh - ch - m, y)); }
      var midX = R0.x + R0.w / 2 - cw / 2, midY = R0.y + R0.h / 2 - ch / 2;
      var cands = [
        { x: cx(midX), y: R0.y + R0.h + pad, ok: R0.y + R0.h + pad + ch <= vh - m },
        { x: cx(midX), y: R0.y - pad - ch, ok: R0.y - pad - ch >= m },
        { x: R0.x + R0.w + pad, y: cy(midY), ok: R0.x + R0.w + pad + cw <= vw - m },
        { x: R0.x - pad - cw, y: cy(midY), ok: R0.x - pad - cw >= m }
      ];
      var pick = cands.filter(function (k) { return k.ok; })[0];
      if (!pick) {
        var spots = cands.map(function (k) { return { x: cx(k.x), y: cy(k.y) }; }).concat([{ x: m, y: m }, { x: vw - cw - m, y: m }, { x: m, y: vh - ch - m }, { x: vw - cw - m, y: vh - ch - m }]);
        function cover(k) { var ix = Math.max(0, Math.min(k.x + cw, R0.x + R0.w) - Math.max(k.x, R0.x)), iy = Math.max(0, Math.min(k.y + ch, R0.y + R0.h) - Math.max(k.y, R0.y)); return ix * iy; }
        pick = spots.sort(function (a, b) { return cover(a) - cover(b); })[0];
      }
      var x = pick.x, y = pick.y;
      /* the card is zoomed with the UI scale: convert screen px back to its own px for left/top */
      x = x / z; y = y / z;
      cpos[1]({ x: Math.round(x), y: Math.round(y) });
      var b = el.querySelector('.tt-tour__next'); if (b) b.focus();
    }, [rect[0] && rect[0].x, rect[0] && rect[0].y, rect[0] && rect[0].w, rect[0] && rect[0].h, i[0]]);
    useEffect(function () {
      function key(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); props.onClose(); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); go(1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); go(-1); }
        else if (e.key === ' ' || /^Key|^Digit|^Arrow/.test(e.code)) { e.stopPropagation(); }
      }
      window.addEventListener('keydown', key, true);
      return function () { window.removeEventListener('keydown', key, true); };
    });
    function go(d) { var n = i[0] + d; if (n >= steps.length) { props.onClose(); return; } if (n >= 0) i[1](n); }
    if (!step) return null;
    var R1 = rect[0], P = 6;
    return toBody(h('div', { className: 'tt-tour', role: 'dialog', 'aria-modal': true, 'aria-label': step.title },
      h('div', { className: 'tt-tour__veil', onClick: function () { } }),
      R1 ? h('div', { className: 'tt-tour__spot', style: { left: (R1.x - P) + 'px', top: (R1.y - P) + 'px', width: (R1.w + P * 2) + 'px', height: (R1.h + P * 2) + 'px' } }) : null,
      h('div', { ref: card, className: cx('tt-tour__card', cpos[0] && 'is-placed'), style: cpos[0] ? { left: cpos[0].x + 'px', top: cpos[0].y + 'px' } : undefined },
        h('p', { className: 'tt-tour__count' }, (i[0] + 1) + ' / ' + steps.length),
        h('h3', { className: 'tt-tour__title' }, step.title),
        h('p', { className: 'tt-tour__text' }, step.text),
        h('div', { className: 'tt-tour__actions' },
          h(Button, { variant: 'ghost', size: 'sm', onClick: props.onClose }, t.skip),
          h('span', { className: 'tt-editor__spacer' }),
          i[0] > 0 ? h(Button, { variant: 'secondary', size: 'sm', icon: 'arrow-left', onClick: function () { go(-1); } }, t.back) : null,
          h(Button, { variant: 'primary', size: 'sm', className: 'tt-tour__next', iconRight: i[0] < steps.length - 1 ? 'arrow-right' : undefined, onClick: function () { go(1); } }, i[0] < steps.length - 1 ? t.next : t.done)))));
  }

  /* ---------------- AppShell (page slide, theme, backdrop) ---------------- */
  function AppShell(props) {
    var lang = useControlled(props.lang, props.defaultLang || detectLang(), props.onLangChange);
    var page = useControlled(props.page, props.defaultPage || 'metronome', props.onPageChange);
    var theme = useControlled(props.theme, props.defaultTheme || 'light', props.onThemeChange);
    var keys = useControlled(props.showKeys, props.defaultShowKeys !== false, props.onShowKeysChange);
    var tour = useState(false);
    /* switching page stops whatever is playing (metronome or a sheet) */
    var firstPage = useRef(true);
    useEffect(function () { if (firstPage.current) { firstPage.current = false; return; } claimPlayback('*'); try { window.dispatchEvent(new CustomEvent('tt:page', { detail: page[0] })); } catch (e) { /* old browsers */ } }, [page[0]]);
    /* no browser context menu in the app: right-click only does something where a feature uses it (pads, staff notes);
       text fields keep the native menu so copy and paste still work */
    useEffect(function () {
      if (props.nativeContextMenu) return;
      function block(e) {
        var t = e.target;
        if (t && t.closest && t.closest('input, textarea, [contenteditable="true"], [contenteditable=""]')) return;
        e.preventDefault();
      }
      document.addEventListener('contextmenu', block);
      return function () { document.removeEventListener('contextmenu', block); };
    }, [props.nativeContextMenu]);
    /* --u: one UI scale for the small parts (nav, bars, buttons, footer), from the window against a 1440×900 design, 0.85–1.75 */
    useEffect(function () {
      function upd() { var u = Math.max(0.85, Math.min(1.75, Math.min(window.innerWidth / 1440, window.innerHeight / 900))); document.documentElement.style.setProperty('--u', u.toFixed(3)); }
      upd(); window.addEventListener('resize', upd);
      return function () { window.removeEventListener('resize', upd); };
    }, []);
    useEffect(function () {
      if (props.applyTheme === false) return;
      var root = document.documentElement;
      root.classList.add('tt-theme-switching'); root.setAttribute('data-theme', theme[0]);
      var id = requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.remove('tt-theme-switching'); }); });
      return function () { cancelAnimationFrame(id); };
    }, [theme[0]]);
    var idx = page[0] === 'sheets' ? 1 : 0;
    function slot(id, content, i) {
      var hidden = i !== idx;
      return h('section', { id: 'tt-page-' + id, role: 'tabpanel', className: 'tt-app__page', 'aria-hidden': hidden || undefined, inert: hidden ? '' : undefined },
        h('div', { className: 'tt-app__inner' }, typeof content === 'function' ? content(lang[0]) : content));
    }
    return h('div', { className: cx('tt-app', !keys[0] && 'tt-keys-off', props.className), style: props.height ? { height: props.height } : undefined },
      h('div', { className: 'tt-app__decor', 'aria-hidden': true }, h(Backdrop, null), h(CursorTrail, null)),
      tour[0] ? h(Tour, { key: 'tour-' + page[0], lang: lang[0], steps: (props.tourSteps || TOUR_STEPS[lang[0]] || TOUR_STEPS.en).filter(function (s) { return s.page === '*' || s.page === page[0]; }), onClose: function () { tour[1](false); } }) : null,
      h(NavBar, { lang: lang[0], onLangChange: lang[1], page: page[0], onPageChange: page[1], onShortcutsClick: props.onShortcutsClick, onHelp: props.tour === false ? undefined : function () { tour[1](true); },
        theme: theme[0], onThemeChange: props.themes === false ? undefined : theme[1], showKeys: keys[0], onShowKeysChange: keys[1] }),
      h('div', { className: 'tt-app__viewport' },
        h('div', { className: 'tt-app__track', style: { transform: 'translateX(' + (-50 * idx) + '%)' } },
          slot('metronome', props.metronome, 0), slot('sheets', props.sheets, 1))),
      props.footer ? (typeof props.footer === 'function' ? props.footer(lang[0]) : props.footer) : null);
  }

  /* ---------------- PlayButton ---------------- */
  function PlayButton(props) {
    var s = useControlled(props.playing, false, props.onChange);
    var size = props.size || 72;
    return h('button', {
      type: 'button', className: cx('tt-play', s[0] && 'is-playing', props.className), style: { width: size, height: size, borderRadius: size >= 64 ? 'var(--radius-md)' : 'var(--radius-sm)' },
      'aria-pressed': !!s[0], 'aria-label': s[0] ? (props.stopLabel || 'Stop') : (props.playLabel || 'Play'), 'data-tip': s[0] ? (props.stopLabel || 'Stop') : (props.playLabel || 'Play'),
      onClick: function () { s[1](!s[0]); }, 'aria-keyshortcuts': props.shortcut ? 'Space' : undefined
    }, h(Icon, { name: s[0] ? 'stop' : 'play', size: Math.round(size * 0.42) }), props.shortcut ? h('kbd', { className: 'tt-kbadge', 'aria-hidden': true }, props.shortcut) : null);
  }

  /* ---------------- BeatIndicator ---------------- */
  /* lg: the sounding beat grows and fills; beats already played this bar are lightly filled */
  function BeatIndicator(props) {
    var n = props.beats || 4, cur = props.current == null ? -1 : props.current, lg = props.size === 'lg';
    var dots = [];
    for (var i = 0; i < n; i++) {
      dots.push(h('span', { key: i, className: cx('tt-beat', i === 0 && 'is-down', i === cur && 'is-now', i < cur && 'is-past') }, props.numbers === false ? null : i + 1));
    }
    return h('div', { className: cx('tt-beats', lg && 'tt-beats--lg', props.className), role: 'group', 'aria-label': props.label || 'Beats' }, dots);
  }

  /* One player at a time. claimPlayback(id) announces that `id` started; onPlaybackClaim(id, stop) stops this player when
     another one starts or when the app switches page ('*' stops everyone). */
  function claimPlayback(id) { try { window.dispatchEvent(new CustomEvent('tt:play', { detail: id })); } catch (e) { /* old browsers */ } }
  function usePlaybackClaim(id, playing, stop) {
    var stopRef = useRef(stop); stopRef.current = stop;
    useEffect(function () { if (playing) claimPlayback(id); }, [playing]);
    useEffect(function () {
      function on(e) { if (e.detail !== id) stopRef.current(); }
      window.addEventListener('tt:play', on);
      return function () { window.removeEventListener('tt:play', on); };
    }, []);
  }

  /* Press behaviour for − / + tempo buttons: tap (released within 0.5s) → ±1 on release; hold 0.5s → ±10 once;
     keep holding 0.5s more → ±10 every 0.2s until released. Moving off the button cancels. bump(n) applies a change. */
  function useTempoPress(bump) {
    var H = useRef({ d: 0, fired: false, t: null, t2: null, i: null, off: null }), bumpRef = useRef(bump);
    bumpRef.current = bump;
    function clear() {
      var s = H.current; clearTimeout(s.t); clearTimeout(s.t2); clearInterval(s.i); if (s.off) s.off();
      H.current = { d: 0, fired: false, t: null, t2: null, i: null, off: null };
    }
    function release() { var s = H.current; if (s.d && !s.fired) bumpRef.current(s.d); clear(); }
    function start(d) {
      clear(); var s = H.current; s.d = d;
      s.t = setTimeout(function () { s.fired = true; bumpRef.current(10 * d); s.t2 = setTimeout(function () { s.i = setInterval(function () { bumpRef.current(10 * d); }, 200); }, 500); }, 500);
      function cancel() { clear(); }
      window.addEventListener('pointerup', cancel); window.addEventListener('pointercancel', cancel); window.addEventListener('blur', cancel);
      s.off = function () { window.removeEventListener('pointerup', cancel); window.removeEventListener('pointercancel', cancel); window.removeEventListener('blur', cancel); };
    }
    useEffect(function () { return clear; }, []);
    return function (d) {
      return {
        onPointerDown: function (e) { if (e.button != null && e.button !== 0) return; e.preventDefault(); start(d); },
        onPointerUp: function () { if (H.current.d === d) release(); },
        onPointerLeave: function () { if (H.current.d === d) clear(); },
        onClick: function (e) { if (e.detail === 0) bumpRef.current(d); }
      };
    };
  }

  /* ---------------- Metronome ---------------- */
  var BPM_MIN = 50, BPM_MAX = 250;

  /* ---------------- MetronomeArt (swinging pendulum) ---------------- */
  /* side: -1 left, 1 right, 0 rest; swingMs: time to reach that side (one beat); bpm sets the sliding weight (higher = slower, like a real metronome) */
  /* The arm is a pendulum driven from the beat clock, not a CSS transition: at every click it is exactly at an end
     of its swing and it reaches the other end exactly at the next click (cosine motion, like a real metronome).
     props.beatN counts beats since Play (1 = first), props.beatT is the click time (performance.now()), props.beatMs one beat. */
  function MetronomeArt(props) {
    var bpm = props.bpm || 120, A = 24;
    var wy = 26 + Math.max(0, Math.min(1, (bpm - BPM_MIN) / (BPM_MAX - BPM_MIN))) * 44;
    var size = props.size || 112;
    var arm = useRef(null), clock = useRef({});
    clock.current = { n: props.beatN || 0, t: props.beatT || 0, ms: props.beatMs || 500 };
    useEffect(function () {
      var el = arm.current; if (!el) return;
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!props.playing || reduce) { el.style.transition = 'transform 300ms ease-out'; el.style.transform = 'rotate(0deg)'; return; }
      el.style.transition = 'none';
      var raf = 0;
      function frame() {
        var C = clock.current, ang = 0;
        if (C.n > 0) {
          var p = Math.max(0, Math.min(1, (performance.now() - C.t) / C.ms));
          ang = C.n === 1 ? A * Math.sin(p * Math.PI / 2) : (C.n % 2 === 0 ? A : -A) * Math.cos(p * Math.PI);
        }
        el.style.transform = 'rotate(' + ang.toFixed(2) + 'deg)';
        raf = requestAnimationFrame(frame);
      }
      raf = requestAnimationFrame(frame);
      return function () { cancelAnimationFrame(raf); };
    }, [props.playing]);
    return h('svg', { className: cx('tt-mart', props.down && 'is-down', props.className), viewBox: '0 0 100 128', width: size * 100 / 128, height: size, role: 'img', 'aria-label': props.label || 'Metronome' },
      h('path', { className: 'tt-mart__body', d: 'M39 14H61L83 116H17Z' }),
      h('path', { className: 'tt-mart__base', d: 'M23.4 86H76.6L83 116H17Z' }),
      h('line', { className: 'tt-mart__band', x1: 23.4, y1: 86, x2: 76.6, y2: 86 }),
      [34, 46, 58, 70].map(function (y, i) { return h('line', { key: i, className: 'tt-mart__tick', x1: 46, y1: y, x2: 54, y2: y }); }),
      h('g', { ref: arm, className: 'tt-mart__arm' },
        h('line', { className: 'tt-mart__rod', x1: 50, y1: 100, x2: 50, y2: 10 }),
        h('circle', { className: 'tt-mart__ring', cx: 50, cy: 7, r: 4.5 }),
        h('rect', { className: 'tt-mart__weight', x: 43, y: wy, width: 14, height: 10, rx: 2.5 })),
      h('circle', { className: 'tt-mart__pivot', cx: 50, cy: 100, r: 3.4 }));
  }
  /* each sound is a whole set: beat 1 (accent, higher and louder), the other beats, and subdivisions */
  var M_SETS = {
    click: { acc: { type: 'square', f: 2300, d: 0.04 }, beat: { type: 'square', f: 1500, d: 0.03 }, sub: { type: 'square', f: 1500, d: 0.02 }, v: [0.55, 0.28, 0.1] },
    wood: { acc: { type: 'triangle', f: 1250, drop: 950, d: 0.07 }, beat: { type: 'triangle', f: 880, drop: 690, d: 0.06 }, sub: { type: 'triangle', f: 880, drop: 690, d: 0.04 }, v: [0.65, 0.42, 0.16] },
    voice: { acc: { type: 'square', f: 2300, d: 0.04 }, beat: { type: 'square', f: 1500, d: 0.03 }, sub: { type: 'square', f: 1500, d: 0.02 }, v: [0.55, 0.28, 0.1], voice: true }
  };
  var M_SOUNDS = { click: M_SETS.click.acc, wood: M_SETS.wood.acc, voice: M_SETS.voice.acc, beat: M_SETS.click.beat, sub: M_SETS.click.sub };
  var ACC_SOUNDS = ['click', 'wood', 'voice'];
  /* Voice: every bar is counted aloud, with the click still sounding underneath. Beat 1 is an emphatic "ONE!", the other numbers
     are calm; the count follows the subdivision: 1/4 "one two three four", 1/8 "one and two and …", 1/8T "one trip let …",
     1/16 "one e and a …" (numbers up to six for 6/8). A smooth female narrator voice (Piper neural TTS, "Lessac" — an
     audiobook-style voice), stored as small MP3s (~48 KB together). */
  var VOICE_SYLL = { 1: [null], 2: [null, 'and'], 3: [null, 'trip', 'let'], 4: [null, 'e', 'and', 'a'] };
  var VOICE_COUNTS = {"1": "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAAEAAADCMAHR0dHR0dLS0tLS0tPDw8PDw8S0tLS0tLWlpaWlpaWmlpaWlpaXh4eHh4eIeHh4eHh5aWlpaWlpalpaWlpaW0tLS0tLTDw8PDw8PS0tLS0tLS4eHh4eHh8PDw8PDw////////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQDfAAAAAAAAAwj1aCecwAAAAAAAAAAAAAAAAD/83DEAB+4nsAkGEahgLQGBgYGBgYGBixAAAIiInwIiIIAwMDAwMDAwMDAAAAAAAADw8PDwwAAAAADw8PDwwAAAAADw8PDwwAAAAADw8PD1v//f//r//3/+YYAAAAAB4eHh4YAAAAIDw8PD0gAAAAh//+AAAAAAHh4eHpAAAABAeHh4ekAAAAMeHh79AAJcjR0ZGQlCUJQlCEIINQag1BECIEQIgCgSAkBICQEgJASBsDYQQaiSP/zcsQqI9imqBxjGIGSJJNMT1auXLl1goKBQUFBQYKCgoKBQUFBQYKCgoKBQUFFf///QUFFfCCgoKigoKK+EFHf////////wJBQU0FG//CpvxQUKCgoKCRX9BQoKCgoJBQUFBQoKCjirv+LC/4RUFBQUVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcsREAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcsRVAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcsRVAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcsRVAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcsRVAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcMRWAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NwxFYAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/83LEVQAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=", "1acc": "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAAEQAADNoAHBwcHBwqKioqKio4ODg4ODhHR0dHR0dVVVVVVVVjY2NjY2NxcXFxcXF/f39/f3+Ojo6OjpycnJycnKqqqqqqqri4uLi4uMfHx8fHx9XV1dXV1ePj4+Pj4/Hx8fHx8f//////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQDlgAAAAAAAAza4bATIgAAAAAAAAAAAAAAAAD/83DEACKIxsAEGMZxBbiIiAAAAAYGBgYGBgYGBgAAAAAAiF+iIiBAADAwMDAwMDAwMAAAAQAAAGHh4eHgAAAAAGHh4eHgAAAAAGHh4eHgAAAAAGHh4eHgAAAAAGHh4ePAAAAAFT//3f/7/8w8AAAAARh4eHjwAAAABGHh4ePAAAAAFQ8PD3uwdgBh4eHh4AAAAAjDw8PHquwAAbY0YzMzHQrMyJEiFQqCwVBEEQRBEAIAQAgBAP/zcsQeIujOtV4aTHXACAEBoEgSBIEgSFIpFIpAISRIkSRIkSJUFBIKCgoKFBQUFBIKCgoLkFBQV/////9Bn/8IV/4gw3/CgX/rBn/4UC/+IMN+0IFd4KDBX5BQKCgoKSO/gUCu+KDBQUFBQKCgppJ/+FRTegpIKCgobUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcsQ8AAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcsRVAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcsRVAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcsRVAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcsRVAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcMRWAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NwxFYAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/83LEVQAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/83LEVQAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=", "2": "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAADwAAC2wAHx8fHx8fLy8vLy8vLz8/Pz8/P09PT09PT09fX19fX19fb29vb29vgICAgICAgI+Pj4+Pj4+fn5+fn5+vr6+vr6+vwMDAwMDAwNDQ0NDQ0ODg4ODg4ODw8PDw8PDw////////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQCcAAAAAAAAAtsacWFrgAAAAAAAAAAAAAAAAD/83DEAB8ZzrQCMMeiCAyZMmTJk07iIiIz/tERERCd3d3d3ERERERd3d3d3ERERERd3d2TJkyBAgQIECBAgTJkwMDAwN3REREREd3d3d3EBAAAAAAABAHwfB8P9YPggCAIAgAw////6wfB8HAQBAEAQB8HwfB81/LgQEAQBAMA+D4Pg+BAQBAEAwoRXsSJEiRIkSBiISRBQCAQCEgpIkSJEiRIkSIkSJEjIKDBQUFBQKCgoKDBQf/zcsQsH9CGuAwxjEFBQUCgoKCgwUFBX/8IKCQUF//////BQUKCgoKCQUFBQUKO//////igoMFBQUFAoKCuvkFBQVFBQU3///yCgoKCQUFBQUKCgoKKgv9BYT/hFQX4oqpMTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcMRWAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NwxFYAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo=", "3": "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAAFQAAD7YAFxcXFyIiIiIiLi4uLi46Ojo6OkVFRUVRUVFRUV1dXV1daGhoaGh0dHR0f39/f3+Li4uLi5eXl5eXoqKioq6urq6uurq6urrFxcXFxdHR0dHd3d3d3ejo6Ojo9PT09PT/////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQEUQAAAAAAAA+2edONXAAAAAAAAAAAAAAAAAD/83DEACManrACMEdhH/d3ZMmTIECAIAAAAAggFkyZMmTJ3cZ/3u7IECBAgQIECBMmTJkyZNO4iIAAC///4iIju7u7u6IiIiIju7u7n///////xEREd3cDAwMDAwAAAAAAAAAAAAMDAwMDAwMDAwAAAAAAAAAPDw8P///////////w9IAAAAAB4eHh4YAAAAAB4eHh4YAAAAAKmgDVVVVV9VVQqFCQkQqFQqFQqBIEgSCoIgiCIP/zcsQcJWK2rUIaTJGIIgiGQqKhUKhUAgokSJGzMzM5////2eZmZmZqjiRIkSSOmZmZmZqqqqr/////9qqqqqmZmZmTTiRIkSJEiRIiRIkSJEiRI1VVVV///VVVTMzMkSJE4kFBQUEgoKCgoUFBQUEgpv/////////5U38QUKCgoKCQUFBQWkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsQwAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcMRWAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NwxFYAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/83LEVQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/83LEVQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/83LEVQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/83LEVQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/83LEVQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/83LEVQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo=", "4": "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAAEQAADNoAHBwcHBwqKioqKio4ODg4ODhHR0dHR0dVVVVVVVVjY2NjY2NxcXFxcXF/f39/f3+Ojo6OjpycnJycnKqqqqqqqri4uLi4uMfHx8fHx9XV1dXV1ePj4+Pj4/Hx8fHx8f//////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQEUQAAAAAAAAzaFVSyIQAAAAAAAAAAAAAAAAD/83DEAB7CAroiGIchBWakALu7u7/77u7uiJ/7oiIiIEEAYGBgYGBgYGBgAAAAAAAAAhHd3d3/+u7u4hEREREFu7u7u6IiIiIju7u7u6IiIiIju7u7u4hAAAAAMPP////+OHh4eAAAAAAYeHh48AAAAAAw8PDw8AAAAARh4eHnuAP///3ugAH7BCgAIYzMzAQEBKqqqqpfVVVVWZmZhCF/qqONIkSJEiRAIBAQCAQCAQCAQCAQBP/zcsQuI7FGsYQYTQECAQCAQCAQCASRIkSJEiRKgUFBQUGCgoKCgUFBQUGCgoKCgUFBRX/4KChQUFBT/8KCgUFBQV3/4KFDf//hHf/8CgkFBQUFCgoKCioKCgoKFBQUFBIKCgoKFBQUFBIKCgopTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcsRJAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcsRVAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcsRVAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcsRVAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcsRVAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zcMRWAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NyxFUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NwxFYAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/83LEVQAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/83LEVQAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=", "5": "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAAEgAADZEAGhoaGhooKCgoKCg1NTU1NUNDQ0NDQ1BQUFBQXl5eXl5ea2tra2t5eXl5eXmGhoaGhpSUlJSUlKGhoaGhoa+vr6+vvLy8vLy8ysrKysrX19fX19fl5eXl5fLy8vLy8v//////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQCcAAAAAAAAA2RQoB/XgAAAAAAAAAAAAAAAAD/83DEACErJr1EGEfBJAAN3z/iO7u7u7oiIiIiH///8RERHd3d3d0RC+u6BAAAAAAAAAADAwN3d/3d3d3cQiIiIiON////d3dERERER3d3c//67u6IiIiIju7u7u6IiIiIIAwMDAwMDAwMDAAAAAAAAAAAQBi3Dw8PAAAAAAMPDw8///ADDw8PHgAAAACMPDw8ekB4TJszMzMyqqqql6qqqqqzMzMzN+zMfWZmZmYMFAQEBAQEBP/zcsQkHyJqwaAYx2EEBDCmZmP4zMzMwZVVVVS/6qqqszMzMzKq//////1VVVZmZgICAgIKAgICAgICJCsFBQUFAoKCgoMFBQUFAoKCiv/EFBQoKCgoJBQUFBQoKCgoJBQUFBYQ2kxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRRAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcMRWAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NwxFYAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/83LEVQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/83LEVQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/83LEVQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo=", "6": "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAAFAAADv8AGBgYGCQkJCQkMDAwMDA8PDw8PElJSUlJVVVVVVVhYWFhYW1tbW1teXl5eXmGhoaGhpKSkpKSnp6enp6qqqqqqra2tra2wsLCwsLPz8/Pz9vb29vb5+fn5+fz8/Pz8///////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQEMAAAAAAAAA7/zjMw3gAAAAAAAAAAAAAAAAD/83DEABqitr58CEa9AKUiGRLCQAQxjGOMcAAAUGzGMf8gA+MYxj/+AEsgAGMf//QAIiIiO7u7/////Xd3d0REREL////3d3dERERER3d3d3cQiIiIiC3Dw8PDAAAAAAPDw8PDAAAAAAPDw8PW/////NaAAAH/mPXAB5VADAwEzMzMqqqqqqzMzMzMqqqqqqzMzMzMqqqqqqzMzMzMqqv4Q/xCCEP/rGZmZmZVVVVVWMzMzMyqqv/zcsQ+IupeuXoYR4GqoUBDAQEBAQEBAQEAgICAgICAgICGAgICAhTBQKCgoKDBQUFP/////8QoKCgoJBQUFBQoKCgoJBQUFBQoKCgoJBQUFBQoKCgoJBQUFFJMQU1FqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcMRWAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NwxFYAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/83LEVQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/83LEVQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/83LEVQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/83LEVQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/83LEVQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo=", "a": "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAACgAAB9oALi4uLi4uLi4uRUVFRUVFRUVFRVxcXFxcXFxcXFx0dHR0dHR0dHR0i4uLi4uLi4uLi6KioqKioqKioqK6urq6urq6urq60dHR0dHR0dHR0ejo6Ojo6Ojo6Oj/////////////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQEUQAAAAAAAAfarCRlCAAAAAAAAAAAAAAAAAD/83DEACIo3rQCSYwBCCAYFAAAAQQIIXd3e9ou7s8mTJkwggQIECBAgQCyZMmTJkyZMgQIECBAgQQTDw8PDwAAAAADDw8PDwAAAAADDw8PDwAAAAADDw8PDwAAAAADDw8PDwAAAAADDw8PDwAAAABGHh4ePAAAAAEYeHh73f/7//93/+/////wAw8PDx4AAAAAjDw8PHoAqWNEqCIAQAgBACDUGoIgkBICQNgbA2BsDYEgag1BqP/zcsQgJKCurB5KWAE1BqDUSRJEklCUJROMjIyMjpatWrVq10FCgoKG/iCgoLCCgoKCQUFBTfCgoKsCgoL+QUFP///I3/6DP/4Qr/6DP/4QL/xQYKCjgoFN6CgwUFBQUCgoKCkjv8Kiu+KDBQUFBQKCgpMkd/AqKCgoKDBQUFDaTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsQ3AAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcMRWAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq", "and": "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAADwAAC2wAHx8fHx8fLy8vLy8vLz8/Pz8/P09PT09PT09fX19fX19fb29vb29vgICAgICAgI+Pj4+Pj4+fn5+fn5+vr6+vr6+vwMDAwMDAwNDQ0NDQ0ODg4ODg4ODw8PDw8PDw////////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQDRgAAAAAAAAts5TIzTwAAAAAAAAAAAAAAAAD/83DEACHJBrAAGYwJdw5MmTJkyYAAAAAAAABAgQJ3d3/EXd3d2TTQiIiIiLu7u7PTIECERERCdh4eHhgAAAAAHh4eHhgAAAAAHh4eHhgAAAAAHh4eHhgAAAAAHh4eHhgAAAAAHh4eHhgAAAAAHh4eHhgAAAAAHh4eHhgAAAAAHh4eHhgAAAAgPDw8PSAAAAOeHh79KqQAHkSxxKqqqJESJEAgEAhUEQRBIEgSBIEgSBIEgSCoZP/zcsQhJADureYyUoFSKRSKRSSoUSJEiRIkSJEhQoUKFChQoUSJEiRBQUCgoKCgwUFBQUCgoKCmhQUFBUUFBRX///4KCgvwgo7///O8KCv8FN4Egv3//////ihT/Cjv/oKFBQUFBIKCgoKFBQUFBIKCgoKFBQUFBIKCgopMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsQ7AAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcMRWAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NwxFYAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo=", "e": "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAADQAACf8AJCQkJCQkJDY2NjY2NjY2SUlJSUlJSUlbW1tbW1tbbW1tbW1tbW1/f39/f39/f5KSkpKSkpKkpKSkpKSkpLa2tra2tra2ycnJycnJydvb29vb29vb7e3t7e3t7e3/////////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQDnAAAAAAAAAn/vt2BDAAAAAAAAAAAAAAAAAD/83DEACCibrAgMEbnIACBAhER/4iIiIi7u7u74P/ICIiE7u7u7miIiIiI7u7u7uiIiIX/+iIju7u7u6IiIiIju7u7u6IiIiIgt3dw4GBiwAAAAAAAAAAAAMDAwMDAwMDcQgAAAAGHh4eHgAAAAAGHh4eHgAAAAAGHh4eHgAAAACMPDw8eAAAAAbjh4/3f/7USILkiAQCAQCAQCAQYKJEiRIkSqZmSJGZmqqqqqqZmZmZmqqqqqv/zcsQmJHmGsGIxjAGmZmZmZqqqqo4kaRIkSJEiRIkiRIkSJEiRIiRIkSJEiChQUFBQSCgoKChQUFBQSCgoKChQUFP//hBQKCgoKSf////FBgoKCgoFBQUFBgoKCgoFBQUFBgoKCgoFBQUFBgoKCgoFBQUFBgoKChpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsQ+AAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcMRWAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq", "let": "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAADgAACrYAISEhISEhITMzMzMzMzNEREREREREVVVVVVVVVWZmZmZmZmZ3d3d3d3d3iIiIiIiIiJmZmZmZmZmZqqqqqqqqqru7u7u7u7vMzMzMzMzM3d3d3d3d3e7u7u7u7u7/////////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQChQAAAAAAAAq2dENQRgAAAAAAAAAAAAAAAAD/83DEACLhBrQCSYYdCCAYFAAABAgQi7u/2iCZMmTJkyZMmQIECBAgAAAgDFu7u7uiIiIiIBgbu7u7iEAAAAAw8PDw8AAAAAAw8PDw8AAAAAAw8PDw8AAAAAAw8PDw8AAAAAAw8PDw8AAAAAAw8PDx4AAAAAjDw8PHgAAAACMPDw8eAAAAAb//93/gBh4eHjwAAAABGHh4ePUG240qKQqCIIgiCIIgFBIEgSBIEgSBIEgSCoIhkf/zcsQdI1iGtBZKUklIpFIpJUKJEiRIkQUEgoKCgoUFBQUEgoKCgsIKCgoJBQUFJ/kFDfigoKCwgoKCvxBQX8goKCioKCm//////8/+goMFBQUFAoKCgoMd/AoFBQUFJf/AoFBQUFBgoKCgoFBQUFBgoKCgoFBQUFBgoKChqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsQ5AAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcMRWAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq", "trip": "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAADQAACf8AJCQkJCQkJDY2NjY2NjY2SUlJSUlJSUlbW1tbW1tbbW1tbW1tbW1/f39/f39/f5KSkpKSkpKkpKSkpKSkpLa2tra2tra2ycnJycnJydvb29vb29vb7e3t7e3t7e3/////////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQDqwAAAAAAAAn/E3dhCAAAAAAAAAAAAAAAAAD/83DEAB7x/rG6GEb1AIAFcIACAAAAACEREPz/0d3d3dzX/gB8GuDkD4xjGMf/mMAAIiIiO7u7u7oiIiIiC3d3d3cQiIiIiCw8PDw8AAAAAAw8PDw8AAAAAAw8PDw8AAAD//MPDwAAAAADDw8PDwAAAAADDw8PHgAAAAAGHh4eHgAAAAAGHh4ePWRoCAgICAkSIKSJEiRIkSJEiJEiRmZmaqqqqqpmZmZmaqqqqqpmZmZmaqqqqP/zcsQtIcmmsAQYjAGRI0iRIkSJEibVVVVVVMzMzMmnEiRIlQUEgoKCgoUFBQUVBQX/////8FBQoKCjv/gUFAoKb//iCgoUFDf//8KBQUFBQYKCgoKBQUFBQYKCgoKBQUFBQYKCgoaqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRPAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcsRVAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zcMRWAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NyxFUAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq"};
  var VOICE = { buf: {}, lead: {}, ctx: null };
  /* where a spoken word is *heard* to land: the beat of a word is its vowel, not its first consonant (and decoders may also add
     a little silence in front). Find when the smoothed loudness first reaches half its peak; the clip is started that much early. */
  function voiceLead(buf) {
    var d = buf.getChannelData(0), sr = buf.sampleRate, win = Math.max(1, Math.round(sr * 0.005)), env = [], peak = 0;
    for (var i = 0; i < d.length; i += win) { var s = 0, n = Math.min(win, d.length - i); for (var j = 0; j < n; j++) s += d[i + j] * d[i + j]; var v = Math.sqrt(s / n); env.push(v); if (v > peak) peak = v; }
    for (var k = 0; k < env.length; k++) if (env[k] >= peak * 0.5) return Math.min(0.12, k * win / sr);
    return 0;
  }
  function loadVoices(ctx) {
    if (!ctx || VOICE.ctx === ctx) return; VOICE.ctx = ctx;
    Object.keys(VOICE_COUNTS).forEach(function (k) {
      try { ctx.decodeAudioData(b64ToBuf(VOICE_COUNTS[k]), function (b) { if (VOICE.ctx === ctx) { VOICE.buf[k] = b; VOICE.lead[k] = voiceLead(b); } }, function () {}); } catch (e) { /* keep the click */ }
    });
  }
  function playVoice(n, when, vol, maxSec) {
    var ctx = AUDIO.ctx, buf = VOICE.buf[n]; if (!ctx || !buf) return false;
    var s = ctx.createBufferSource(), g = ctx.createGain();
    var lead = VOICE.lead[n] || 0, t0 = when || ctx.currentTime + 0.005, t = Math.max(ctx.currentTime + 0.002, t0 - lead), end = t0 + Math.max(0.05, Math.min(buf.duration - lead, maxSec));
    s.buffer = buf; g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(vol, Math.max(t, end - 0.03)); g.gain.linearRampToValueAtTime(0.0001, end);
    s.connect(g); g.connect(ctx.destination); s.start(t); s.stop(end + 0.02);
    return true;
  }
  var M_COPY = {
    en: { slower: 'Slower', faster: 'Faster', tempo: 'Tempo', play: 'Play', stop: 'Stop', tap: 'Tap tempo', bar: 'Bar', meter: 'Time signature', sub: 'Subdivision', accent: 'Sound', sounds: { click: 'Click', wood: 'Woodblock', voice: 'Voice' }, subTip: 'Subdivision is off in 6/8 — the six eighth notes are already the count.', bpmEdit: 'Type a tempo (50–250) and press Enter',  accentNote: 'Beat 1 is always accented.', next: 'New settings start on the next bar.', na68: 'Not used in 6/8.', tapMore: 'Tap once more to set the BPM.' },
    vi: { slower: 'Chậm hơn', faster: 'Nhanh hơn', tempo: 'Tempo', play: 'Bắt đầu', stop: 'Dừng', tap: 'Tap tempo', bar: 'Ô nhịp', meter: 'Time signature', sub: 'Subdivision', accent: 'Âm thanh', sounds: { click: 'Click', wood: 'Woodblock', voice: 'Giọng đếm' }, subTip: 'Nhịp 6/8 không dùng subdivision — sáu nốt móc đơn đã là phách đếm.', bpmEdit: 'Gõ tempo (50–250) rồi nhấn Enter',  accentNote: 'Phách 1 luôn được nhấn.', next: 'Thay đổi áp dụng từ ô nhịp tiếp theo.', na68: 'Không áp dụng cho 6/8.', tapMore: 'Gõ thêm một lần để tính BPM.' }
  };
  var METERS = [['2/4', 'Q'], ['3/4', 'W'], ['4/4', 'E'], ['6/8', 'R']];
  var SUBS = [[1, '1/4', 'A'], [2, '1/8', 'S'], [3, '1/8T', 'D', 'Triplets'], [4, '1/16', 'F']];
  function clampBpm(v) { return Math.max(BPM_MIN, Math.min(BPM_MAX, Math.round(v))); }
  function Metronome(props) {
    var lang = props.lang || 'en';
    var c = M_COPY[lang] || M_COPY.en;
    var bpm = useControlled(props.bpm, props.defaultBpm || 120, props.onBpmChange);
    var meter = useControlled(props.meter, props.defaultMeter || '4/4', props.onMeterChange);
    var sub = useControlled(props.subdivision, props.defaultSubdivision || 1, props.onSubdivisionChange);
    var acc = useControlled(props.accentSound === 'stick' ? 'voice' : props.accentSound, props.defaultAccentSound === 'stick' ? 'voice' : (props.defaultAccentSound || 'click'), props.onAccentSoundChange);
    var playing = useControlled(props.playing, false, props.onPlayingChange);
    var beat = useState(-1);
    var swing = useState({ n: 0, ms: 400 }), barN = useState(0), editing = useState(false);
    var pending = useState(false);
    var tapN = useState(0);
    var taps = useRef([]);
    var lastRep = useRef(0);
    /* tempo press (arrow keys or the −/+ buttons):
       tap (released before 0.5s) → ±1 on release; hold 0.5s → ±10 once (no ±1); keep holding 0.5s more → ±10 every 0.2s until released */
    var HOLD_WAIT = 500, REPEAT_WAIT = 500, HOLD_EVERY = 200;
    var hold = useRef({ d: 0, fired: false, t: null, t2: null, i: null, off: null });
    function clearHold() {
      var H = hold.current; clearTimeout(H.t); clearTimeout(H.t2); clearInterval(H.i); if (H.off) H.off();
      hold.current = { d: 0, fired: false, t: null, t2: null, i: null, off: null };
    }
    function bump(n) { api.current.setBpm(api.current.bpm + n); }
    function releaseHold() { var H = hold.current; if (H.d && !H.fired) bump(H.d); clearHold(); }
    function startHold(d) {
      clearHold();
      var H = hold.current; H.d = d;
      H.t = setTimeout(function () {
        H.fired = true; bump(10 * d);
        H.t2 = setTimeout(function () { H.i = setInterval(function () { bump(10 * d); }, HOLD_EVERY); }, REPEAT_WAIT);
      }, HOLD_WAIT);
      function cancel() { clearHold(); }
      window.addEventListener('pointerup', cancel); window.addEventListener('pointercancel', cancel); window.addEventListener('blur', cancel);
      H.off = function () { window.removeEventListener('pointerup', cancel); window.removeEventListener('pointercancel', cancel); window.removeEventListener('blur', cancel); };
    }
    useEffect(function () { return clearHold; }, []);
    function holdProps(d) {
      return {
        onPointerDown: function (e) { if (e.button != null && e.button !== 0) return; e.preventDefault(); startHold(d); },
        onPointerUp: function () { if (hold.current.d === d) releaseHold(); },
        onPointerLeave: function () { if (hold.current.d === d) clearHold(); },
        onClick: function (e) { if (e.detail === 0) bump(d); }
      };
    }
    var is68 = meter[0] === '6/8';
    var effSub = is68 ? 1 : sub[0];
    var want = useRef({});
    want.current = { bpm: bpm[0], beats: parseInt(meter[0], 10) || 4, sub: effSub, acc: acc[0] };
    var active = useRef(null);
    var api = useRef({});
    var shortcuts = props.shortcuts !== false;

    function setBpm(v) { bpm[1](clampBpm(v)); }
    function tap() {
      var now = Date.now();
      var arr = taps.current.filter(function (t) { return now - t < 2500; });
      arr.push(now); taps.current = arr; tapN[1](arr.length);
      if (arr.length >= 2) {
        var sum = 0; for (var i = 1; i < arr.length; i++) sum += arr[i] - arr[i - 1];
        setBpm(60000 / (sum / (arr.length - 1)));
      }
    }
    api.current = { bpm: bpm[0], setBpm: setBpm, playing: playing[0], setPlaying: playing[1], acc: acc[0], setAcc: acc[1], meter: meter[0], setMeter: meter[1], setSub: sub[1], tap: tap };

    var pid = useRef('metro-' + Math.random().toString(36).slice(2)).current;
    usePlaybackClaim(pid, playing[0], function () { if (api.current && api.current.playing) playing[1](false); });
    /* audio + beat loop: settings change only on a bar line */
    useEffect(function () {
      if (!playing[0]) { beat[1](-1); pending[1](false); swing[1]({ n: 0, ms: 400 }); active.current = null; return; }
      var tick = 0, stopped = false, stop = null, uiT = [], barNo = 0;
      barN[1](0);
      active.current = Object.assign({}, want.current);
      function onStep(n, when) {
        var a = active.current;
        if (tick > 0 && tick % (a.beats * a.sub) === 0) {
          active.current = a = Object.assign({}, want.current); tick = 0; barNo++;
          uiT.push(atAudioTime(when, function () { if (!stopped) pending[1](false); }));
        }
        var isBeat = tick % a.sub === 0, b = Math.floor(tick / a.sub), ms = 60000 / a.bpm;
        if (!props.mute) {
          var set = M_SETS[want.current.acc === 'stick' ? 'voice' : want.current.acc] || M_SETS.click;
          /* Voice bars: speak the count (number on the beat, its syllable on subdivisions) and keep the click underneath */
          if (set.voice) {
            var syl = (VOICE_SYLL[a.sub] || VOICE_SYLL[1])[tick % a.sub], word = syl || (b === 0 ? '1acc' : String(b + 1));
            playVoice(word, when, isBeat ? (b === 0 ? 1 : 0.82) : 0.6, ms / a.sub / 1000 * 0.94);
          }
          if (isBeat && b === 0) tone(set.acc, set.v[0], when);
          else if (isBeat) tone(set.beat, set.v[1], when);
          else tone(set.sub, set.v[2], when);
        }
        /* the beat display changes when the click is heard */
        if (isBeat) uiT.push(atAudioTime(when, function () {
          if (stopped) return;
          beat[1](b); var bt = performance.now(); swing[1](function (s) { return { n: s.n + 1, ms: ms, t: bt }; }); if (b === 0) barN[1](function (x) { return x + 1; });
        }));
        if (uiT.length > 64) uiT.splice(0, uiT.length - 64);
        tick++;
      }
      function go() { if (!stopped) stop = startClock(function () { var a = active.current; return 60 / a.bpm / a.sub; }, onStep); }
      if (props.mute) go(); else audioReady().then(function (c) { loadVoices(c); var wait = c && !Object.keys(VOICE.buf).length ? 120 : 0; setTimeout(go, wait); });
      return function () { stopped = true; if (stop) stop(); uiT.forEach(clearTimeout); };
    }, [playing[0]]);
    useEffect(function () {
      var a = active.current, w = want.current;
      if (playing[0] && a) pending[1](a.bpm !== w.bpm || a.beats !== w.beats || a.sub !== w.sub);
    }, [bpm[0], meter[0], sub[0]]);

    /* keyboard shortcuts (desktop): listen to event.code so Telex/VNI do not swallow keys */
    useEffect(function () {
      if (!shortcuts) return;
      function onKey(e) {
        if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
        var A = api.current, code = e.code, t = e.target;
        var inGroup = t && t.closest && t.closest('[role=radiogroup],[role=tablist]');
        var onRange = t && t.type === 'range';
        if (code === 'Space') { e.preventDefault(); if (!e.repeat) A.setPlaying(!A.playing); return; }
        if (code === 'ArrowUp' || code === 'ArrowDown') {
          if (inGroup || onRange) return;
          e.preventDefault();
          var d = code === 'ArrowUp' ? 1 : -1;
          if (!e.repeat) startHold(d);
          return;
        }
        if (code === 'ArrowLeft' || code === 'ArrowRight') {
          if (inGroup || onRange) return;
          e.preventDefault(); if (!e.repeat) { var ix = ACC_SOUNDS.indexOf(A.acc), dd = code === 'ArrowRight' ? 1 : -1; A.setAcc(ACC_SOUNDS[(ix + dd + ACC_SOUNDS.length) % ACC_SOUNDS.length]); } return;
        }
        if (e.repeat) return;
        var m = { KeyQ: '2/4', KeyW: '3/4', KeyE: '4/4', KeyR: '6/8' }[code];
        if (m) { A.setMeter(m); return; }
        var s = { KeyA: 1, KeyS: 2, KeyD: 3, KeyF: 4 }[code];
        if (s) { if (A.meter !== '6/8') A.setSub(s); return; }
        if (code === 'KeyT') A.tap();
      }
      function onKeyUp(e) { if ((e.code === 'ArrowUp' && hold.current.d === 1) || (e.code === 'ArrowDown' && hold.current.d === -1)) releaseHold(); }
      window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKeyUp);
      return function () { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); clearHold(); };
    }, [shortcuts]);

    var beatsShown = playing[0] && active.current ? active.current.beats : want.current.beats;
    /* a row's hint never changes the layout: it shows as a tooltip on hover/focus (and is read to screen readers) */
    function row(label, ctl, tip, keys) {
      return h('div', { className: cx('tt-metro__row', tip && 'has-tip'), 'data-tip': tip || undefined },
        h('span', { className: 'tt-metro__lbl' }, label, keys && shortcuts ? h('kbd', { className: 'tt-seg__key tt-metro__lblkey' }, keys) : null),
        h('div', { className: 'tt-metro__ctl' }, ctl, tip ? h('span', { className: 'tt-sr' }, tip) : null));
    }
    var note = pending[0] ? c.next : (tapN[0] === 1 ? c.tapMore : c.accentNote);
    return h('div', { className: 'tt-metro-q' }, h('section', { className: cx('tt-metro', props.className), 'aria-label': 'Metronome' },
      h('div', { className: 'tt-metro__top' },
        h('div', { className: 'tt-metro__lead' },
        h(MetronomeArt, { playing: playing[0], beatN: swing[0].n, beatT: swing[0].t, beatMs: swing[0].ms, bpm: bpm[0], down: playing[0] && beat[0] === 0, label: c.tempo + ' ' + bpm[0] + ' BPM' }),
        h('div', { className: 'tt-metro__tempo' },
          h(IconButton, Object.assign({ icon: 'minus', variant: 'outline', label: c.slower, shortcut: shortcuts ? '↓' : undefined, disabled: bpm[0] <= BPM_MIN }, holdProps(-1))),
          h('div', { className: 'tt-metro__read' },
            editing[0]
              ? h('input', { className: 'tt-metro__bpm tt-metro__bpmin', type: 'text', inputMode: 'numeric', autoFocus: true, defaultValue: bpm[0], 'aria-label': c.bpmEdit, maxLength: 3,
                  onFocus: function (e) { e.target.select(); },
                  onKeyDown: function (e) { e.stopPropagation(); if (e.key === 'Enter') { var v = parseInt(e.target.value, 10); if (!isNaN(v)) setBpm(v); editing[1](false); } else if (e.key === 'Escape') editing[1](false); },
                  onBlur: function (e) { var v = parseInt(e.target.value, 10); if (!isNaN(v)) setBpm(v); editing[1](false); } })
              : h('button', { type: 'button', className: 'tt-metro__bpm tt-metro__bpmbtn', 'aria-label': c.tempo + ' ' + bpm[0] + ' BPM. ' + c.bpmEdit, 'data-tip': c.bpmEdit, onClick: function () { editing[1](true); } }, bpm[0]),
            h('span', { className: 'tt-metro__unit' }, 'BPM')),
          h(IconButton, Object.assign({ icon: 'plus', variant: 'outline', label: c.faster, shortcut: shortcuts ? '↑' : undefined, disabled: bpm[0] >= BPM_MAX }, holdProps(1))))),
        h(PlayButton, { playing: playing[0], onChange: playing[1], playLabel: c.play, stopLabel: c.stop, shortcut: shortcuts ? 'Space' : undefined })),
      h('div', { className: 'tt-metro__range' },
        h('span', { className: 'tt-metro__lim' }, BPM_MIN),
        h('input', { type: 'range', min: BPM_MIN, max: BPM_MAX, value: bpm[0], className: 'tt-range', 'aria-label': c.tempo, style: { '--pct': ((bpm[0] - BPM_MIN) / (BPM_MAX - BPM_MIN) * 100) + '%' }, onChange: function (e) { setBpm(+e.target.value); } }),
        h('span', { className: 'tt-metro__lim' }, BPM_MAX)),
      h('div', { className: cx('tt-metro__count', playing[0] && 'is-live') },
        h(BeatIndicator, { beats: beatsShown, current: beat[0], size: 'lg' }),
        h('div', { className: cx('tt-metro__bars', !playing[0] && 'is-idle') },
          h('span', { className: 'tt-metro__barslbl' }, c.bar),
          h('output', { className: 'tt-metro__barsnum', 'aria-label': c.bar + ' ' + (barN[0] || 0) }, barN[0] ? barN[0] : '–'))),
      h('div', { className: 'tt-metro__grid' },
        row(c.meter, h(SegmentedControl, { label: c.meter, value: meter[0], onChange: meter[1], showKeys: shortcuts, options: METERS.map(function (m) { return { value: m[0], label: m[0], key: m[1] }; }) })),
        row(c.sub, h(SegmentedControl, { label: c.sub, value: is68 ? 1 : sub[0], onChange: sub[1], disabled: is68, showKeys: shortcuts, options: SUBS.map(function (s) { return { value: s[0], label: s[1], key: s[2], title: s[3] }; }) }), is68 ? c.subTip : null),
        row(c.accent, h(SegmentedControl, { className: 'tt-seg--natural', label: c.accent, value: acc[0], onChange: acc[1], showKeys: shortcuts, options: ACC_SOUNDS.map(function (k) { return { value: k, label: c.sounds[k] }; }) }), null, '← →')),
      h('div', { className: 'tt-metro__foot' },
        h('p', { className: cx('tt-metro__note', pending[0] && 'is-pending'), 'aria-live': 'polite' }, h(Icon, { name: pending[0] ? 'clock' : 'info', size: 16 }), note),
        h(Button, { variant: 'secondary', icon: 'tap', onClick: tap, className: 'tt-metro__tap', 'aria-keyshortcuts': shortcuts ? 'T' : undefined },
          c.tap, shortcuts ? h('kbd', { className: 'tt-seg__key' }, 'T') : null))));
  }

  /* ---------------- Drum lanes ---------------- */
  /* pos = staff position in half-spaces below the top line (F5 = 0); head x = cymbal notehead; foot = stem down */
  var LANES = [
    { id: 'crash', label: 'Crash 1', tone: 'cymbal', pos: -2, head: 'x', key: 'T' },
    { id: 'crash2', label: 'Crash 2', tone: 'cymbal', pos: -3, head: 'x', key: 'I' },
    { id: 'ride', label: 'Ride', tone: 'cymbal', pos: 0, head: 'x', key: 'K' },
    { id: 'ridebell', label: 'Ride bell', tone: 'cymbal', pos: 0, head: 'd', key: 'O', alt: 'ride' },
    { id: 'hihat', label: 'Hi-hat', tone: 'hihat', pos: -1, head: 'x', key: 'G', key2: 'F' },
    { id: 'tom1', label: 'Tom 1', tone: 'tom', pos: 1, head: 'n', key: 'Y' },
    { id: 'tom2', label: 'Tom 2', tone: 'tom', pos: 2, head: 'n', key: 'U' },
    { id: 'snare', label: 'Snare', tone: 'snare', pos: 3, head: 'n', key: 'H' },
    { id: 'xstick', label: 'Cross stick', tone: 'snare', pos: 3, head: 'xc', key: 'N', alt: 'snare' },
    { id: 'floor', label: 'Floor tom', tone: 'tom', pos: 5, head: 'n', key: 'J' },
    { id: 'kick', label: 'Kick', tone: 'kick', pos: 7, head: 'n', key: 'B', foot: true },
    { id: 'hhpedal', label: 'Hi-hat pedal', tone: 'hihat', pos: 9, head: 'x', key: 'V', foot: true }
  ];
  /* keyboard drum input in the editor (event.code, so Telex/VNI do not interfere) */
  var DRUM_KEYS = { KeyB: ['kick'], KeyH: ['snare'], KeyN: ['xstick'], KeyG: ['hihat'], KeyF: ['hihat', 'open'], KeyV: ['hhpedal'], KeyT: ['crash'], KeyI: ['crash2'], KeyY: ['tom1'], KeyU: ['tom2'], KeyJ: ['floor'], KeyO: ['ridebell'], KeyK: ['ride'] };
  /* articulations: what a pad shows, and which lanes take it */
  var ARTIC = {
    accent: { pad: '>' },
    ghost: { pad: 'G', lanes: ['snare', 'tom1', 'tom2', 'floor'] },
    flam: { pad: 'F', lanes: ['snare', 'tom1', 'tom2', 'floor'] },
    open: { pad: 'OH', lanes: ['hihat'] }
  };
  function articFits(tool, lane) { var a = ARTIC[tool]; return !!a && (!a.lanes || a.lanes.indexOf(lane) >= 0); }
  var COUNT16 = ['', 'e', '&', 'a'];
  var COUNT8 = ['', '&'];
  var COUNT12 = ['', 'trip', 'let'];
  function countLabel(stepInBeat, spb, beatNo) {
    if (stepInBeat === 0) return String(beatNo);
    if (spb === 4) return COUNT16[stepInBeat];
    if (spb === 2) return COUNT8[stepInBeat];
    if (spb === 3) return COUNT12[stepInBeat];
    return '·';
  }
  /* sheet grid geometry: 1/16 everywhere; in 6/8 the beat is the eighth, split in two */
  function meterGrid(meter) {
    var p = String(meter || '4/4').split('/'), n = parseInt(p[0], 10) || 4, d = parseInt(p[1], 10) || 4;
    return d === 8 ? { beats: n, spb: 2 } : { beats: n, spb: 4 };
  }

  /* ---------------- DrumPadGrid ---------------- */
  /* ---------------- NoteMenu (right-click a pad or note: how to play it) ---------------- */
  function NoteMenu(props) {
    var ref = useRef(null), pos = useState({ x: props.x, y: props.y, ready: false });
    useLayoutEffect(function () {
      var el = ref.current; if (!el) return;
      var r = el.getBoundingClientRect();
      pos[1]({ x: Math.max(8, Math.min(props.x, window.innerWidth - r.width - 8)), y: Math.max(8, Math.min(props.y, window.innerHeight - r.height - 8)), ready: true });
      var first = el.querySelector('.tt-menu__item.is-on') || el.querySelector('.tt-menu__item');
      if (first) first.focus();
    }, [props.x, props.y]);
    useEffect(function () {
      function out(e) { if (ref.current && !ref.current.contains(e.target)) props.onClose(); }
      function esc(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); props.onClose(); } }
      function gone() { props.onClose(); }
      document.addEventListener('pointerdown', out, true); window.addEventListener('keydown', esc, true); window.addEventListener('resize', gone); document.addEventListener('scroll', gone, true);
      return function () { document.removeEventListener('pointerdown', out, true); window.removeEventListener('keydown', esc, true); window.removeEventListener('resize', gone); document.removeEventListener('scroll', gone, true); };
    }, []);
    function onKey(e) {
      var items = [].slice.call(ref.current.querySelectorAll('.tt-menu__item')), at = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); var n = items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]; if (n) n.focus(); return; }
      if (e.key === 'Tab') { e.preventDefault(); return; }
      var hit = props.items.filter(function (it) { return it.key && (it.key.toLowerCase() === e.key.toLowerCase() || (it.key === 'Del' && (e.key === 'Delete' || e.key === 'Backspace'))); })[0];
      if (hit) { e.preventDefault(); props.onPick(hit.id); }
    }
    return toBody(h('div', { ref: ref, className: cx('tt-menu', pos[0].ready && 'is-ready'), role: 'menu', 'aria-label': props.title, style: { left: pos[0].x + 'px', top: pos[0].y + 'px' }, onKeyDown: onKey, onContextMenu: function (e) { e.preventDefault(); } },
      h('div', { className: 'tt-menu__title', 'aria-hidden': true }, props.title),
      props.items.map(function (it) {
        if (it.sep) return h('div', { key: it.id, className: 'tt-menu__sep', role: 'separator' });
        return h('button', { key: it.id, type: 'button', role: it.danger ? 'menuitem' : 'menuitemradio', 'aria-checked': it.danger ? undefined : !!it.on, tabIndex: -1,
          className: cx('tt-menu__item', it.on && 'is-on', it.danger && 'is-danger'), onClick: function () { props.onPick(it.id); } },
          h('span', { className: 'tt-menu__glyph', 'aria-hidden': true }, it.glyph || ''), h('span', { className: 'tt-menu__label' }, it.label), it.key ? h('kbd', { className: 'tt-menu__key', 'aria-hidden': true }, it.key) : null);
      })));
  }

  function DrumPadGrid(props) {
    var lanes = props.lanes || LANES;
    var beats = props.beatsPerBar || 4, spb = props.stepsPerBeat || 4, bars = props.bars || 1;
    var perBar = beats * spb, total = perBar * bars;
    var val = useControlled(props.value, props.defaultValue || {}, props.onChange);
    var mks = useControlled(props.marks, props.defaultMarks || {}, props.onMarksChange);
    var tool = props.tool || 'note';
    var repeats = props.repeats || [];
    var ref = useRef(null);
    /* fromBar/barCount show a range of bars (a page); barsPerLine wraps them into stacked blocks — no inner scrolling */
    var from = Math.max(0, Math.min(bars - 1, props.fromBar || 0));
    var count = Math.max(1, Math.min(bars - from, props.barCount || (bars - from)));
    var bpl = Math.max(1, props.barsPerLine || count);
    function commit(p, m) {
      if (props.onEdit) { props.onEdit(p, m); return; }
      if (p !== val[0]) val[1](p);
      if (m !== mks[0]) mks[1](m);
    }
    function press(lane, i) {
      if (props.onCursorChange) props.onCursorChange(i);
      var list = (val[0][lane] || []).slice(), at = list.indexOf(i), key = lane + ':' + i;
      var p = val[0], m = mks[0];
      if (tool === 'note') {
        if (at >= 0) { list.splice(at, 1); if (m[key]) { m = Object.assign({}, m); delete m[key]; } } else list.push(i);
      } else {
        if (!articFits(tool, lane)) return;
        if (at < 0) list.push(i);
        m = Object.assign({}, m);
        if (at >= 0 && m[key] === tool) delete m[key]; else m[key] = tool;
      }
      p = Object.assign({}, val[0]); p[lane] = list.sort(function (a, b) { return a - b; });
      commit(p, m);
    }
    var lp = useRef({ t: null, fired: false });
    function ctxAt(el, lane, c) { var r = el.getBoundingClientRect(); props.onContext(lane, c, r.left + r.width / 2, r.bottom + 4); }
    function onKey(e) {
      var t = e.target; if (!t.dataset || t.dataset.r == null) return;
      if (props.onContext && (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) { e.preventDefault(); ctxAt(t, lanes[+t.dataset.r].id, +t.dataset.c); return; }
      var r = +t.dataset.r, c = +t.dataset.c;
      var mv = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key];
      if (!mv) return;
      e.preventDefault(); e.stopPropagation();
      var nr = Math.max(0, Math.min(lanes.length - 1, r + mv[0])), nc = Math.max(0, Math.min(total - 1, c + mv[1]));
      var n = ref.current.querySelector('[data-r="' + nr + '"][data-c="' + nc + '"]');
      if (n) n.focus();
    }
    function block(b0, n) {
      var s0 = b0 * perBar, s1 = s0 + n * perBar;
      var head = [h('span', { key: 'lbl', className: 'tt-grid__corner' }, (from > 0 || count < bars || bpl < count) ? h('span', { className: 'tt-grid__barno' }, (props.barLabel || 'Bar') + ' ' + (b0 + 1)) : null)];
      for (var i = s0; i < s1; i++) {
        var sib = i % spb, bn = Math.floor(i / spb) % beats + 1;
        if (i > s0 && i % perBar === 0) head.push(h('span', { key: 'gap' + i, className: 'tt-grid__gap' }));
        var repHead = repeats.indexOf(Math.floor(i / perBar)) >= 0 && i % perBar === 0;
        head.push(h('span', { key: i, className: cx('tt-grid__count', sib === 0 && 'is-beat', i === props.playhead && 'is-now', i === props.cursor && 'is-cursor') }, repHead ? '%' : countLabel(sib, spb, bn)));
      }
      var rows = lanes.map(function (ln, r) {
        var cells = [h('span', { key: 'lbl', className: 'tt-grid__lane' }, h('span', { className: 'tt-grid__swatch tt-tone--' + ln.tone, 'aria-hidden': true }), ln.label,
          ln.key && props.showKeys !== false ? h('span', { className: 'tt-grid__keys', 'aria-hidden': true }, h('kbd', { className: 'tt-grid__key' }, ln.key), ln.key2 ? h('kbd', { className: 'tt-grid__key', title: 'Open hi-hat' }, ln.key2) : null) : null)];
        for (var c = s0; c < s1; c++) {
          if (c > s0 && c % perBar === 0) cells.push(h('span', { key: 'gap' + c, className: 'tt-grid__gap', 'aria-hidden': true }));
          var on = (val[0][ln.id] || []).indexOf(c) >= 0;
          var mk = mks[0][ln.id + ':' + c];
          var rep = repeats.indexOf(Math.floor(c / perBar)) >= 0;
          var sib2 = c % spb, bn2 = Math.floor(c / spb) % beats + 1;
          cells.push(h('button', {
            key: c, type: 'button', 'data-r': r, 'data-c': c, tabIndex: r === 0 && c === from * perBar ? 0 : -1, disabled: rep,
            'aria-pressed': on, 'aria-label': ln.label + ', ' + (sib2 === 0 ? 'beat ' + bn2 : bn2 + ' ' + countLabel(sib2, spb, bn2)) + (bars > 1 ? ', bar ' + (Math.floor(c / perBar) + 1) : '') + (mk ? ', ' + mk : ''),
            className: cx('tt-pad', on && 'is-on tt-tone--' + ln.tone, sib2 === 0 && 'is-beat', c === props.playhead && 'is-now', c === props.cursor && 'is-cursor', rep && 'is-repeat'),
            onClick: function (l, cc) { return function () { if (lp.current.fired) { lp.current.fired = false; return; } press(l, cc); }; }(ln.id, c),
            onContextMenu: props.onContext ? function (l, cc) { return function (e) { e.preventDefault(); props.onContext(l, cc, e.clientX, e.clientY); }; }(ln.id, c) : undefined,
            onPointerDown: props.onContext ? function (l, cc) { return function (e) {
              if (e.pointerType !== 'touch') return;
              var el = e.currentTarget; clearTimeout(lp.current.t); lp.current.fired = false;
              lp.current.t = setTimeout(function () { lp.current.fired = true; ctxAt(el, l, cc); }, 480);
            }; }(ln.id, c) : undefined,
            onPointerUp: function () { clearTimeout(lp.current.t); }, onPointerLeave: function () { clearTimeout(lp.current.t); }
          }, on && mk && ARTIC[mk] ? ARTIC[mk].pad : null));
        }
        return h('div', { key: ln.id, className: 'tt-grid__row', role: 'row' }, cells);
      });
      var st = { '--tt-cols': 'var(--lane-w, 136px) ' + Array.apply(null, Array(n)).map(function () { return 'repeat(' + perBar + ', var(--cell))'; }).join(' 2px ') };
      if (props.cell) st['--cell'] = props.cell + 'px';
      if (props.cellH) st['--cell-h'] = props.cellH + 'px';
      return h('div', { key: 'b' + b0, className: cx('tt-grid', props.className), style: st, role: 'grid', 'aria-label': (props.label || 'Drum pads') + (bars > 1 ? ', bars ' + (b0 + 1) + '–' + (b0 + n) : '') },
        h('div', { className: 'tt-grid__row tt-grid__row--head', 'aria-hidden': true }, head), rows);
    }
    var blocks = [];
    for (var b0 = from; b0 < from + count; b0 += bpl) blocks.push(block(b0, Math.min(bpl, from + count - b0)));
    return h('div', { className: cx('tt-grids', props.wrapClassName), ref: ref, onKeyDown: onKey }, blocks);
  }

  /* ---------------- DrumStaff (simplified engraving) ---------------- */
  function staffLine(props) {
    var lanes = props.lanes || LANES;
    var beats = props.beatsPerBar || 4, spb = props.stepsPerBeat || 4, bars = props.bars || 1;
    var val = props.value || {}, marks = props.marks || {}, repeats = props.repeats || [];
    var perBar = beats * spb, total = perBar * bars;
    var sp = props.space || 10;
    var stepW = props.stepWidth || 26;
    var left = 64, top = sp * 6, right = 16;
    var barW = perBar * stepW + 16, slots = Math.max(bars, props.slots || bars);
    var W = left + slots * barW + right, H = top + sp * 4 + sp * 6 + (props.showCounts === false ? 0 : 22);
    function y(pos) { return top + pos * sp / 2; }
    function x(i) { var b = Math.floor(i / perBar); return left + b * barW + 14 + (i % perBar) * stepW; }
    function isRep(s) { return repeats.indexOf(Math.floor(s / perBar)) >= 0; }
    var els = [];
    for (var l = 0; l < 5; l++) els.push(h('line', { key: 'sl' + l, className: 'st-line', x1: 8, x2: left + bars * barW - 2, y1: top + l * sp, y2: top + l * sp }));
    els.push(h('rect', { key: 'c1', className: 'st-fill', x: 16, y: top + sp, width: 3.5, height: sp * 2 }));
    els.push(h('rect', { key: 'c2', className: 'st-fill', x: 23, y: top + sp, width: 3.5, height: sp * 2 }));
    var ts = String(props.meter || (beats + '/' + (spb === 2 ? 8 : 4))).split('/');
    if (props.showTimeSig !== false) {
      els.push(h('text', { key: 't1', className: 'st-ts', x: 44, y: top + sp * 2 - 1, textAnchor: 'middle' }, ts[0]));
      els.push(h('text', { key: 't2', className: 'st-ts', x: 44, y: top + sp * 4 - 1, textAnchor: 'middle' }, ts[1]));
    } else if (props.barNumber) els.push(h('text', { key: 'bn', className: 'st-barno', x: 16, y: top - sp * 1.2 }, props.barNumber));
    for (var b = 1; b <= bars; b++) {
      var bx = left + b * barW - 2;
      els.push(h('line', { key: 'bl' + b, className: 'st-bar', x1: bx, x2: bx, y1: top, y2: top + sp * 4 }));
    }
    if (props.final !== false) els.push(h('rect', { key: 'fin', className: 'st-fill', x: left + bars * barW - 6, y: top, width: 4, height: sp * 4 }));
    if (props.playhead != null && props.playhead >= 0) els.push(h('rect', { key: 'ph', className: 'st-now', x: x(props.playhead) - stepW / 2, y: top - sp * 3.5, width: stepW, height: sp * 10.5, rx: 4 }));
    if (props.cursor != null && props.cursor >= 0 && props.playhead == null) {
      var cxx = x(props.cursor);
      /* the cursor is a soft lit slot around the step (staff and its count), drawn behind the lines and notes */
      var cw = Math.max(16, stepW * 0.92);
      els.unshift(h('rect', { key: 'cur', className: 'st-cursorbox', x: cxx - cw / 2, y: top - sp * 3, width: cw, height: H - (top - sp * 3) - 1, rx: Math.min(10, cw / 2.6) }));
    }
    if (props.ghost && props.ghost.step >= 0 && props.ghost.step < total) {
      var gx = x(props.ghost.step), gy = y(props.ghost.lane.pos);
      els.push(props.ghost.lane.head === 'x'
        ? h('path', { key: 'ghost', className: 'st-ghost st-ghost--x', d: 'M' + (gx - 4.5) + ' ' + (gy - 4.5) + 'l9 9M' + (gx + 4.5) + ' ' + (gy - 4.5) + 'l-9 9' })
        : h('ellipse', { key: 'ghost', className: 'st-ghost', cx: gx, cy: gy, rx: 5.6, ry: 4.2, transform: 'rotate(-20 ' + gx + ' ' + gy + ')' }));
    }
    /* simile (repeat previous bar) signs */
    repeats.forEach(function (rb) {
      if ((rb < 1 && !props.repeatsAtStart) || rb >= bars) return;
      var cxm = left + rb * barW + barW / 2 - 4;
      els.push(h('line', { key: 'rp' + rb, className: 'st-rep', x1: cxm - 11, y1: y(6), x2: cxm + 11, y2: y(2) }));
      els.push(h('circle', { key: 'rpa' + rb, className: 'st-fill', cx: cxm - 9, cy: y(2.4), r: 2.6 }));
      els.push(h('circle', { key: 'rpb' + rb, className: 'st-fill', cx: cxm + 9, cy: y(5.6), r: 2.6 }));
    });
    var hands = {}, feet = {};
    lanes.forEach(function (ln) {
      (val[ln.id] || []).forEach(function (s) {
        if (s >= total || isRep(s)) return;
        var bucket = ln.foot ? feet : hands;
        (bucket[s] = bucket[s] || []).push(ln);
      });
    });
    function drawHead(ln, s, k) {
      var cxp = x(s), cyp = y(ln.pos), mk = marks[ln.id + ':' + s];
      if (ln.pos <= -2) {
        for (var p = -2; p >= ln.pos; p -= 2) els.push(h('line', { key: k + 'lg' + p, className: 'st-line', x1: cxp - 9, x2: cxp + 9, y1: y(p), y2: y(p) }));
      }
      if (ln.head === 'x') els.push(h('path', { key: k, className: 'st-x', d: 'M' + (cxp - 4.5) + ' ' + (cyp - 4.5) + 'l9 9M' + (cxp + 4.5) + ' ' + (cyp - 4.5) + 'l-9 9' }));
      else if (ln.head === 'd') els.push(h('path', { key: k, className: 'st-fill', d: 'M' + cxp + ' ' + (cyp - 5.5) + 'l6 5.5l-6 5.5l-6 -5.5z' }));
      else if (ln.head === 'xc') { els.push(h('circle', { key: k + 'c', className: 'st-x st-xc', cx: cxp, cy: cyp, r: 6.2 })); els.push(h('path', { key: k, className: 'st-x', d: 'M' + (cxp - 4) + ' ' + (cyp - 4) + 'l8 8M' + (cxp + 4) + ' ' + (cyp - 4) + 'l-8 8' })); }
      else els.push(h('ellipse', { key: k, className: 'st-fill', cx: cxp, cy: cyp, rx: 5.6, ry: 4.2, transform: 'rotate(-20 ' + cxp + ' ' + cyp + ')' }));
      if (mk === 'ghost') els.push(h('path', { key: k + 'gh', className: 'st-paren', d: 'M' + (cxp - 8) + ' ' + (cyp - 6) + 'q-4 6 0 12M' + (cxp + 8) + ' ' + (cyp - 6) + 'q4 6 0 12' }));
      if (mk === 'flam') {
        els.push(h('ellipse', { key: k + 'fl', className: 'st-fill', cx: cxp - 13, cy: cyp - 1, rx: 3.4, ry: 2.6, transform: 'rotate(-20 ' + (cxp - 13) + ' ' + (cyp - 1) + ')' }));
        els.push(h('line', { key: k + 'fs', className: 'st-stem', x1: cxp - 10, y1: cyp - 2, x2: cxp - 10, y2: cyp - 17 }));
        els.push(h('line', { key: k + 'fx', className: 'st-stem', x1: cxp - 14, y1: cyp - 8, x2: cxp - 6, y2: cyp - 14 }));
      }
    }
    var minTip = Infinity;
    function voice(bucket, up, kp) {
      var steps = Object.keys(bucket).map(Number).sort(function (a, b) { return a - b; });
      var groups = {};
      steps.forEach(function (s) {
        bucket[s].forEach(function (ln, j) { drawHead(ln, s, kp + 'h' + s + '-' + j); });
        var g = Math.floor(s / spb); (groups[g] = groups[g] || []).push(s);
      });
      Object.keys(groups).forEach(function (g) {
        var ss = groups[g];
        var stemX = function (s) { return x(s) + (up ? 5.2 : -5.2); };
        var ext = function (s) { var ps = bucket[s].map(function (l) { return l.pos; }); return up ? Math.max.apply(null, ps) : Math.min.apply(null, ps); };
        var tipY = up ? Math.min(y(-2) - sp * 1.5, Math.min.apply(null, ss.map(function (s) { return y(Math.min.apply(null, bucket[s].map(function (l) { return l.pos; }))); })) - sp * 2.5) : y(15);
        if (up) minTip = Math.min(minTip, tipY);
        ss.forEach(function (s) { els.push(h('line', { key: kp + 'st' + s, className: 'st-stem', x1: stemX(s), x2: stemX(s), y1: y(ext(s)), y2: tipY })); });
        var fine = spb === 4 && ss.some(function (s) { return s % 2 === 1; });
        var nb = spb === 1 ? 0 : fine ? 2 : 1;
        if (ss.length > 1 && nb) {
          for (var k = 0; k < nb; k++) {
            var off = (up ? 1 : -1) * k * 6;
            els.push(h('rect', { key: kp + 'bm' + g + k, className: 'st-fill', x: stemX(ss[0]) - 0.8, y: tipY + off - (up ? 0 : 3.5), width: stemX(ss[ss.length - 1]) - stemX(ss[0]) + 1.6, height: 3.5 }));
          }
        } else if (ss.length === 1 && ss[0] % spb !== 0 && nb) {
          for (var f = 0; f < nb; f++) {
            var fy = tipY + (up ? 1 : -1) * f * 6, fx = stemX(ss[0]);
            els.push(h('path', { key: kp + 'fl' + g + f, className: 'st-flag', d: up ? 'M' + fx + ' ' + fy + 'c0 5 8 6 7 13' : 'M' + fx + ' ' + fy + 'c0 -5 8 -6 7 -13' }));
          }
        }
      });
    }
    voice(hands, true, 'H');
    voice(feet, false, 'F');
    /* accents and open hi-hat circles sit in one row above the beams */
    var markY = (minTip === Infinity ? top - sp * 2 : minTip) - 9;
    Object.keys(marks).forEach(function (key) {
      var p = key.split(':'), s = +p[1], mk = marks[key];
      if (s >= total || isRep(s) || (val[p[0]] || []).indexOf(s) < 0) return;
      var cxp = x(s);
      if (mk === 'accent') els.push(h('path', { key: 'ac' + key, className: 'st-acc', d: 'M' + (cxp - 5) + ' ' + (markY - 3.5) + 'l10 3.5l-10 3.5' }));
      if (mk === 'open') els.push(h('circle', { key: 'oh' + key, className: 'st-open', cx: cxp, cy: markY, r: 3.6 }));
    });
    if (props.showCounts !== false) {
      for (var i = 0; i < total; i++) {
        var sib = i % spb, bn = Math.floor(i / spb) % beats + 1;
        els.push(h('text', { key: 'ct' + i, className: cx('st-count', sib === 0 && 'is-beat'), x: x(i), y: H - 6, textAnchor: 'middle' }, countLabel(sib, spb, bn)));
      }
    }
    var hs = props.handlers || {};
    return h('svg', { key: props.lineKey, viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img', 'aria-label': props.label || 'Drum notation', className: cx('tt-staff__svg', props.editable && 'is-editable'), style: { maxWidth: W },
      onPointerDown: hs.down, onPointerMove: hs.move, onPointerUp: hs.up, onPointerLeave: hs.leave, onContextMenu: hs.context }, els);
  }
  /* barsPerLine: start a new line (system) after that many bars; the time signature shows on the first line, bar numbers on the others.
     fromBar/barCount show a range (a page). editable: click a line or space to toggle that drum at that step (onPick), drag the cursor handle
     or click above/below the staff to move the cursor (onCursor); a faint note previews what a click would add. */
  function DrumStaff(props) {
    var lanes = props.lanes || LANES;
    var beats = props.beatsPerBar || 4, spb = props.stepsPerBeat || 4, bars = props.bars || 1, perBar = beats * spb;
    var from = Math.max(0, Math.min(bars - 1, props.fromBar || 0));
    var count = Math.max(1, Math.min(bars - from, props.barCount || (bars - from)));
    var bpl = Math.max(1, Math.min(props.barsPerLine || count, Math.max(count, 1)));
    var sp = props.space || 10, stepW = props.stepWidth || 26, left = 64, top = sp * 6, barW = perBar * stepW + 16;
    var hover = useState(null), drag = useRef(false), lastCur = useRef(null);
    function inR(v, a, b) { return v != null && v >= a && v < b; }
    function locate(e, b0, n) {
      var svg = e.currentTarget, pt;
      try { var m = svg.getScreenCTM().inverse(); var p0 = svg.createSVGPoint(); p0.x = e.clientX; p0.y = e.clientY; pt = p0.matrixTransform(m); } catch (x) { return null; }
      var bi = Math.max(0, Math.min(n - 1, Math.floor((pt.x - left) / barW)));
      var k = Math.max(0, Math.min(perBar - 1, Math.round((pt.x - left - bi * barW - 14) / stepW)));
      var step = (b0 + bi) * perBar + k, lane = null, sx = 0, sy = 0;
      if (pt.y > top - sp * 2.4 && pt.y < top + sp * 5.4) {
        var pos = (pt.y - top) * 2 / sp, bd = 9;
        lanes.forEach(function (ln) { var d = Math.abs(ln.pos - pos); if (d < bd) { bd = d; lane = ln; } });
        if (bd > 0.75) lane = null;
      }
      if (lane) {
        try { var q = svg.createSVGPoint(); q.x = left + bi * barW + 14 + k * stepW; q.y = top + lane.pos * sp / 2; var sq = q.matrixTransform(svg.getScreenCTM()); sx = sq.x; sy = sq.y; } catch (x2) { /* no CTM */ }
      }
      return { step: step, lane: lane, sx: sx, sy: sy };
    }
    function handlersFor(b0, n) {
      if (!props.editable) return null;
      return {
        down: function (e) {
          if (e.button === 2) return;
          var loc = locate(e, b0, n); if (!loc) return;
          if (loc.lane && props.onPick) { props.onPick(loc.step, loc.lane.id); return; }
          drag.current = true; lastCur.current = loc.step;
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* no capture */ }
          if (props.onCursor) props.onCursor(loc.step);
        },
        move: function (e) {
          var loc = locate(e, b0, n); if (!loc) return;
          if (drag.current) { if (loc.step !== lastCur.current) { lastCur.current = loc.step; if (props.onCursor) props.onCursor(loc.step); } return; }
          var hv = loc.lane ? { step: loc.step, lane: loc.lane, sx: loc.sx, sy: loc.sy } : null, cur = hover[0];
          if ((hv && (!cur || cur.step !== hv.step || cur.lane.id !== hv.lane.id)) || (!hv && cur)) hover[1](hv);
        },
        up: function () { drag.current = false; },
        leave: function () { if (!drag.current && hover[0]) hover[1](null); },
        context: function (e) {
          if (!props.onContext) return;
          var loc = locate(e, b0, n); e.preventDefault();
          if (loc && loc.lane) props.onContext(loc.lane.id, loc.step, e.clientX, e.clientY);
        }
      };
    }
    var lines = [];
    for (var b0 = from; b0 < from + count; b0 += bpl) {
      var n = Math.min(bpl, from + count - b0), s0 = b0 * perBar, s1 = s0 + n * perBar, val = {}, mk = {};
      (function (s0, s1) {
        Object.keys(props.value || {}).forEach(function (l) { val[l] = (props.value[l] || []).filter(function (s) { return s >= s0 && s < s1; }).map(function (s) { return s - s0; }); });
        Object.keys(props.marks || {}).forEach(function (k) { var p = k.split(':'), s = +p[1]; if (s >= s0 && s < s1) mk[p[0] + ':' + (s - s0)] = props.marks[k]; });
      })(s0, s1);
      var hv = hover[0] && inR(hover[0].step, s0, s1) ? { step: hover[0].step - s0, lane: hover[0].lane } : null;
      lines.push(staffLine(Object.assign({}, props, {
        lineKey: 'l' + b0, value: val, marks: mk, bars: n, slots: bpl, ghost: hv, handlers: handlersFor(b0, n),
        repeats: (props.repeats || []).filter(function (r) { return r >= b0 && r < b0 + n; }).map(function (r) { return r - b0; }), repeatsAtStart: b0 > 0,
        playhead: inR(props.playhead, s0, s1) ? props.playhead - s0 : null, cursor: inR(props.cursor, s0, s1) ? props.cursor - s0 : null,
        showTimeSig: b0 === 0, barNumber: b0 + 1, final: b0 + n === bars ? props.final : false,
        label: (props.label || 'Drum notation') + (bars > 1 ? ', bars ' + (b0 + 1) + '–' + (b0 + n) : '')
      })));
    }
    /* the name of the drum under the pointer, in a label that stays the same size however small the staff is drawn */
    var fig = useRef(null), tip = null, H0 = hover[0];
    if (props.editable && H0 && H0.sx && fig.current) {
      var fr = fig.current.getBoundingClientRect(), lx = H0.sx - fr.left, ly = H0.sy - fr.top, flip = lx > fr.width - 190;
      /* no room above the note inside the visible staff area (top lines, cymbals): show the label under it instead */
      var box = fig.current.closest('.tt-editor__content') || fig.current.parentNode, vtop = box ? Math.max(box.getBoundingClientRect().top, 0) - fr.top : 0;
      var under = ly - 60 < vtop;
      var isOn = ((props.value || {})[H0.lane.id] || []).indexOf(H0.step) >= 0;
      tip = h('div', { className: cx('tt-staff__hoverlbl', flip && 'is-left', under && 'is-under'), 'aria-hidden': true, style: { left: Math.round(lx) + 'px', top: Math.round(ly) + 'px' } },
        h('strong', null, H0.lane.label), props.hoverText ? h('span', null, isOn ? props.hoverText.remove : props.hoverText.add) : null);
    }
    return h('figure', { ref: fig, className: cx('tt-staff', lines.length > 1 && 'tt-staff--wrap', props.className) },
      props.title ? h('figcaption', { className: 'tt-staff__title' }, props.title) : null,
      lines.length > 1 ? h('div', { className: 'tt-staff__lines' }, lines) : lines[0], tip);
  }

  /* ---------------- DrumKit (the drummer's view from above) ---------------- */
  /* viewBox 640x420; the drummer sits at the bottom centre. kind: cymbal | hihat | drum | kick | pedal */
  var KIT = [
    { id: 'kick', keys: ['B'], label: 'Kick', tone: 'kick', kind: 'kick', lx: 342, ly: 352, la: 'start', x: 322, y: 236, w: 128, h: 150 },
    { id: 'hhpedal', keys: ['V'], label: 'Pedal', tone: 'hihat', kind: 'pedal', lx: 124, ly: 401, la: 'middle', x: 102, y: 352, w: 32, h: 58 },
    { id: 'tom1', keys: ['Y'], label: 'Tom 1', tone: 'tom', kind: 'drum', lx: 268, ly: 93, la: 'middle', x: 268, y: 150, r: 40, lugs: 6 },
    { id: 'tom2', keys: ['U'], label: 'Tom 2', tone: 'tom', kind: 'drum', lx: 374, ly: 89, la: 'middle', x: 374, y: 150, r: 44, lugs: 6 },
    { id: 'snare', keys: ['H'], label: 'Snare', tone: 'snare', kind: 'drum', lx: 222, ly: 214, la: 'middle', x: 222, y: 284, r: 48, lugs: 10 },
    { id: 'xstick', keys: ['N'], label: 'Cross stick', tone: 'snare', kind: 'stick', lx: 226, ly: 362, la: 'middle', x: 252, y: 314, len: 62, ang: 36 },
    { id: 'floor', keys: ['J'], label: 'Floor tom', tone: 'tom', kind: 'drum', lx: 476, ly: 386, la: 'middle', x: 456, y: 302, r: 60, lugs: 8 },
    { id: 'hihat', keys: ['G', 'F'], label: 'Hi-hat', tone: 'hihat', kind: 'hihat', lx: 108, ly: 200, la: 'middle', x: 108, y: 262, r: 52 },
    { id: 'crash', keys: ['T'], label: 'Crash 1', tone: 'cymbal', kind: 'cymbal', lx: 156, ly: 26, la: 'middle', x: 156, y: 108, r: 68 },
    { id: 'crash2', keys: ['I'], label: 'Crash 2', tone: 'cymbal', kind: 'cymbal', lx: 466, ly: 18, la: 'middle', x: 466, y: 88, r: 56},
    { id: 'ride', keys: ['K'], label: 'Ride', tone: 'cymbal', kind: 'cymbal', lx: 566, ly: 292, la: 'middle', x: 566, y: 206, r: 70 },
    { id: 'ridebell', keys: ['O'], label: 'Ride bell', tone: 'cymbal', kind: 'bell', lx: 566, ly: 124, la: 'middle', x: 566, y: 206, r: 19 }
  ];
  function kitPiece(p) {
    var parts = [], x = p.x, y = p.y, i;
    if (p.kind === 'cymbal' || p.kind === 'hihat') {
      if (p.kind === 'hihat') parts.push(h('circle', { key: 'under', className: 'k-under', cx: x + 3, cy: y + 4, r: p.r }));
      parts.push(h('circle', { key: 'disc', className: 'k-disc', cx: x, cy: y, r: p.r }));
      [0.84, 0.68, 0.52, 0.36].forEach(function (f, j) { parts.push(h('circle', { key: 'g' + j, className: 'k-groove', cx: x, cy: y, r: p.r * f })); });
      parts.push(h('circle', { key: 'bell', className: 'k-bell', cx: x, cy: y, r: p.r * 0.2 }));
      parts.push(h('circle', { key: 'nut', className: 'k-nut', cx: x, cy: y, r: p.kind === 'hihat' ? 4.5 : 3.2 }));
      parts.push(h('circle', { key: 'halo', className: 'k-halo', cx: x, cy: y, r: p.r + 5 }));
    } else if (p.kind === 'drum') {
      parts.push(h('circle', { key: 'shell', className: 'k-shell', cx: x, cy: y, r: p.r + 7 }));
      for (i = 0; i < p.lugs; i++) parts.push(h('rect', { key: 'l' + i, className: 'k-lug', x: x - 3.5, y: y - p.r - 11, width: 7, height: 10, rx: 2, transform: 'rotate(' + (i * 360 / p.lugs + 180 / p.lugs) + ' ' + x + ' ' + y + ')' }));
      parts.push(h('circle', { key: 'hoop', className: 'k-hoop', cx: x, cy: y, r: p.r }));
      parts.push(h('circle', { key: 'head', className: 'k-head', cx: x, cy: y, r: p.r - 2.5 }));
      if (p.id === 'snare') parts.push(h('rect', { key: 'strainer', className: 'k-metal', x: x + p.r + 2, y: y - 7, width: 9, height: 14, rx: 2 }));
      parts.push(h('circle', { key: 'halo', className: 'k-halo', cx: x, cy: y, r: p.r + 11 }));
    } else if (p.kind === 'kick') {
      var l = x - p.w / 2, t = y - p.h / 2;
      parts.push(h('rect', { key: 'shell', className: 'k-shell', x: l, y: t, width: p.w, height: p.h, rx: 14 }));
      parts.push(h('rect', { key: 'stripe', className: 'k-stripe', x: l + p.w * 0.18, y: t + 10, width: p.w * 0.16, height: p.h - 20, rx: 6 }));
      [t, t + p.h - 12].forEach(function (hy, j) {
        parts.push(h('rect', { key: 'hoop' + j, className: 'k-kickhoop', x: l - 4, y: hy, width: p.w + 8, height: 12, rx: 5 }));
        for (var k = 0; k < 6; k++) parts.push(h('rect', { key: 'kl' + j + k, className: 'k-lug', x: l + 10 + k * (p.w - 27) / 5, y: hy + (j ? -8 : 12), width: 7, height: 8, rx: 2 }));
      });
      parts.push(h('rect', { key: 'mount', className: 'k-metal', x: x - 10, y: t + 18, width: 20, height: 16, rx: 3 }));
      parts.push(h('rect', { key: 'board', className: 'k-pedal', x: x - 15, y: t + p.h + 8, width: 30, height: 54, rx: 7 }));
      parts.push(h('circle', { key: 'beater', className: 'k-nut', cx: x, cy: t + p.h + 2, r: 6 }));
      parts.push(h('rect', { key: 'halo', className: 'k-halo', x: l - 9, y: t - 9, width: p.w + 18, height: p.h + 18, rx: 20 }));
    } else if (p.kind === 'bell') {
      /* the ride's bell, its own target in the middle of the ride */
      parts.push(h('circle', { key: 'bellhit', className: 'k-bellhit', cx: x, cy: y, r: p.r }));
      parts.push(h('circle', { key: 'nut', className: 'k-nut', cx: x, cy: y, r: 3.2 }));
      parts.push(h('circle', { key: 'halo', className: 'k-halo', cx: x, cy: y, r: p.r + 4 }));
    } else if (p.kind === 'stick') {
      /* a drumstick lying across the snare's rim: the cross-stick target */
      var tr = 'rotate(' + p.ang + ' ' + x + ' ' + y + ')';
      parts.push(h('rect', { key: 'stick', className: 'k-stick', x: x - p.len / 2, y: y - 4, width: p.len, height: 8, rx: 4, transform: tr }));
      parts.push(h('ellipse', { key: 'tip', className: 'k-sticktip', cx: x + p.len / 2 - 3, cy: y, rx: 5, ry: 4.5, transform: tr }));
      parts.push(h('rect', { key: 'halo', className: 'k-halo', x: x - p.len / 2 - 6, y: y - 11, width: p.len + 12, height: 22, rx: 11, transform: tr }));
    } else if (p.kind === 'pedal') {
      parts.push(h('rect', { key: 'board', className: 'k-pedal', x: x - p.w / 2, y: y - p.h / 2, width: p.w, height: p.h, rx: 7 }));
      parts.push(h('rect', { key: 'heel', className: 'k-metal', x: x - p.w / 2 + 4, y: y + p.h / 2 - 14, width: p.w - 8, height: 10, rx: 3 }));
      parts.push(h('rect', { key: 'halo', className: 'k-halo', x: x - p.w / 2 - 6, y: y - p.h / 2 - 6, width: p.w + 12, height: p.h + 12, rx: 11 }));
    }
    return parts;
  }
  /* name labels sit just outside each piece (above the toms and hi-hat, beside the kick pedal, below the rest), as haloed text, so the drawing stays visible */
  function kitTag(p, showKeys, measured) {
    var keys = showKeys === false ? [] : (p.keys || []);
    /* label width: measured from the rendered text when known, so key caps sit a fixed 6px after every name */
    var tw = measured && measured[p.id] ? Math.ceil(measured[p.id]) : Math.round(p.label.length * 9.2), kw = keys.length ? 6 + keys.length * 24 - 2 : 0;
    var x0 = p.la === 'start' ? p.lx : p.lx - (tw + kw) / 2;
    return h('g', { key: 'tag-' + p.id, className: 'k-tag', transform: 'translate(' + Math.round(x0) + ' ' + p.ly + ')' },
      h('text', { className: 'k-lbl', x: 0, y: 5 }, p.label),
      keys.map(function (k, i) {
        var kx = tw + 6 + i * 24;
        return h('g', { key: 'kc' + i, className: 'k-kc' }, h('rect', { x: kx, y: -11, width: 22, height: 22, rx: 5 }), h('text', { x: kx + 11, y: 5, textAnchor: 'middle' }, k));
      }));
  }
  function DrumKit(props) {
    var pieces = props.pieces || KIT;
    var hit = useState({}), hitRef = useRef({});
    var tagsRef = useRef(null), tw = useState(null);
    useLayoutEffect(function () {
      var g = tagsRef.current; if (!g) return;
      var m = {}, ok = false;
      [].slice.call(g.querySelectorAll('.k-tag')).forEach(function (t, i) { var l = t.querySelector('.k-lbl'); try { var w = l.getComputedTextLength(); if (w > 0) { m[pieces[i].id] = w; ok = true; } } catch (e) { /* not measurable */ } });
      if (ok && JSON.stringify(m) !== JSON.stringify(tw[0])) tw[1](m);
    });
    var timers = useRef({});
    var lit = props.activeKey === undefined ? (props.active || []) : [];
    function setHit(id, on) { hitRef.current[id] = on; hit[1](function (prev) { var n = Object.assign({}, prev); if (on) n[id] = true; else delete n[id]; return n; }); }
    /* each strike is a separate blink: if the piece is still lit from the last one, it goes dark for a moment first */
    function flash(id) {
      clearTimeout(timers.current[id]); clearTimeout(timers.current[id + ':on']);
      function on() { setHit(id, true); timers.current[id] = setTimeout(function () { setHit(id, false); }, 95); }
      if (hitRef.current[id]) { setHit(id, false); timers.current[id + ':on'] = setTimeout(on, 35); } else on();
    }
    useEffect(function () { return function () { Object.keys(timers.current).forEach(function (k) { clearTimeout(timers.current[k]); }); }; }, []);
    /* playback: activeKey changes every step, and every piece struck on that step blinks */
    useEffect(function () { if (props.activeKey != null) (props.active || []).forEach(flash); }, [props.activeKey]);
    var strike = useCallback(function (id) {
      flash(id);
      if (props.sound !== false) kitSound(id);
      if (props.onHit) props.onHit(id);
    }, [props.onHit, props.sound]);
    /* pulse = {id, n}: light a piece struck elsewhere (keyboard) without sound or onHit */
    useEffect(function () { if (props.pulse && props.pulse.id) flash(props.pulse.id); }, [props.pulse && props.pulse.n]);
    return h('div', { className: cx('tt-kit', props.className) },
      h('svg', { viewBox: '0 0 640 420', className: 'tt-kit__svg', role: 'group', 'aria-label': props.label || 'Drum kit' },
        h('rect', { className: 'k-floor', x: 0, y: 0, width: 640, height: 420 }),
        h('g', { className: 'k-throne', 'aria-hidden': true }, h('path', { className: 'k-seat', d: 'M276 420a46 46 0 0 1 92 0z' }), h('path', { className: 'k-cushion', d: 'M288 420a34 34 0 0 1 68 0z' })),
        pieces.map(function (p) {
          var on = !!hit[0][p.id] || lit.indexOf(p.id) >= 0;
          return h('g', {
            key: p.id, className: cx('k-piece', 'k-' + p.kind, 'tt-tone--' + p.tone, on && 'is-hit'), role: 'button', tabIndex: 0, 'aria-label': p.label,
            onPointerDown: function () { strike(p.id); },
            onMouseDown: function (e) { e.preventDefault(); },
            onKeyDown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); strike(p.id); } }
          }, kitPiece(p));
        }),
        props.showLabels === false ? null : h('g', { ref: tagsRef, className: 'k-tags', 'aria-hidden': true }, pieces.map(function (p) { return kitTag(p, props.showKeys, tw[0]); }))));
  }
  /* Drum voices, synthesised with Web Audio so every piece has its own sound:
     kick (pitch-dropping sine + beater click), snare (two-tone body + band noise), three toms tuned high / mid / low,
     hi-hat (808-style metallic partials: closed, open, pedal chick), crash 1 (bright, splashy), crash 2 (darker, longer),
     ride (bell-like ping with a short wash). All voices go through one gentle compressor. */
  var DRUMBUS = { ctx: null, out: null, noise: null };
  function drumOut(ctx) {
    if (DRUMBUS.ctx !== ctx) {
      var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
      var g = ctx.createGain(); g.gain.value = 0.9; comp.connect(g); g.connect(ctx.destination);
      var len = Math.floor(ctx.sampleRate * 2.5), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      DRUMBUS = { ctx: ctx, out: comp, noise: buf };
    }
    return DRUMBUS.out;
  }
  function dEnv(ctx, t, peak, attack, decay) {
    var g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }
  function dNoise(ctx, t, out, o) { /* o: {type, f, q, hp, peak, a, d} */
    var src = ctx.createBufferSource(); src.buffer = DRUMBUS.noise; src.loop = true;
    var node = src;
    if (o.type) { var f = ctx.createBiquadFilter(); f.type = o.type; f.frequency.value = o.f; if (o.q) f.Q.value = o.q; node.connect(f); node = f; }
    if (o.hp) { var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = o.hp; node.connect(hp); node = hp; }
    var g = dEnv(ctx, t, o.peak, o.a || 0.001, o.d); node.connect(g); g.connect(out);
    src.start(t, Math.random() * 1.5); src.stop(t + (o.a || 0.001) + o.d + 0.05);
  }
  function dTone(ctx, t, out, o) { /* o: {type, f0, f1, peak, a, d, glide} */
    var osc = ctx.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f0, t); if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + (o.glide || o.d));
    var g = dEnv(ctx, t, o.peak, o.a || 0.002, o.d); osc.connect(g); g.connect(out);
    osc.start(t); osc.stop(t + (o.a || 0.002) + o.d + 0.05);
  }
  function dMetal(ctx, t, out, o) { /* inharmonic square partials through a band-pass and a high-pass: cymbal and hi-hat colour */
    var sum = ctx.createGain(); sum.gain.value = 0.16;
    [2, 3, 4.16, 5.43, 6.79, 8.21].forEach(function (r) { var osc = ctx.createOscillator(); osc.type = 'square'; osc.frequency.value = o.base * r; osc.connect(sum); osc.start(t); osc.stop(t + o.d + 0.08); });
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = o.bp; bp.Q.value = o.q || 0.8;
    var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = o.hp;
    var g = dEnv(ctx, t, o.peak, o.a || 0.001, o.d);
    sum.connect(bp); bp.connect(hp); hp.connect(g); g.connect(out);
  }
  var DRUM_VOICE = {
    kick: function (c, t, v, o) { dTone(c, t, o, { f0: 160, f1: 44, glide: 0.12, peak: v * 1.5, d: 0.42 }); dNoise(c, t, o, { type: 'highpass', f: 2500, peak: v * 0.25, d: 0.012 }); },
    snare: function (c, t, v, o) {
      dTone(c, t, o, { f0: 220, f1: 175, peak: v * 0.5, d: 0.11 }); dTone(c, t, o, { type: 'triangle', f0: 340, f1: 300, peak: v * 0.22, d: 0.07 });
      dNoise(c, t, o, { type: 'bandpass', f: 3200, q: 0.6, hp: 1200, peak: v * 0.85, d: 0.2 });
    },
    tom1: function (c, t, v, o) { dTone(c, t, o, { f0: 260, f1: 190, peak: v * 0.95, d: 0.3 }); dNoise(c, t, o, { type: 'bandpass', f: 2200, q: 1, peak: v * 0.12, d: 0.035 }); },
    tom2: function (c, t, v, o) { dTone(c, t, o, { f0: 185, f1: 135, peak: v * 0.95, d: 0.38 }); dNoise(c, t, o, { type: 'bandpass', f: 1700, q: 1, peak: v * 0.11, d: 0.04 }); },
    floor: function (c, t, v, o) { dTone(c, t, o, { f0: 120, f1: 82, peak: v * 1.0, d: 0.55 }); dNoise(c, t, o, { type: 'bandpass', f: 1100, q: 1, peak: v * 0.1, d: 0.05 }); },
    hihat: function (c, t, v, o) { dMetal(c, t, o, { base: 40, bp: 10000, q: 0.9, hp: 7000, peak: v * 1.6, d: 0.05 }); dNoise(c, t, o, { type: 'highpass', f: 9000, peak: v * 0.18, d: 0.04 }); },
    hihatOpen: function (c, t, v, o) { dMetal(c, t, o, { base: 40, bp: 9500, q: 0.8, hp: 6500, peak: v * 2.2, d: 0.42 }); dNoise(c, t, o, { type: 'highpass', f: 8000, peak: v * 0.2, d: 0.35 }); },
    hhpedal: function (c, t, v, o) { dMetal(c, t, o, { base: 38, bp: 8000, q: 1.2, hp: 5500, peak: v * 2.4, a: 0.004, d: 0.035 }); dNoise(c, t, o, { type: 'bandpass', f: 6000, q: 1, peak: v * 0.12, a: 0.003, d: 0.03 }); },
    crash: function (c, t, v, o) {
      dNoise(c, t, o, { type: 'highpass', f: 5200, peak: v * 0.55, d: 1.5 });
      dMetal(c, t, o, { base: 52, bp: 7500, q: 0.6, hp: 4500, peak: v * 0.35, d: 1.1 });
    },
    crash2: function (c, t, v, o) {
      dNoise(c, t, o, { type: 'bandpass', f: 3600, q: 0.5, hp: 2400, peak: v * 0.6, a: 0.006, d: 2.1 });
      dMetal(c, t, o, { base: 36, bp: 4800, q: 0.7, hp: 2800, peak: v * 0.3, a: 0.006, d: 1.6 });
    },
    ridebell: function (c, t, v, o) {
      dTone(c, t, o, { type: 'sine', f0: 1180, peak: v * 0.3, d: 1.4 }); dTone(c, t, o, { type: 'sine', f0: 1750, peak: v * 0.18, d: 1.1 }); dTone(c, t, o, { type: 'sine', f0: 2960, peak: v * 0.1, d: 0.7 });
      dMetal(c, t, o, { base: 70, bp: 4200, q: 3, hp: 2500, peak: v * 0.8, d: 0.6 });
    },
    xstick: function (c, t, v, o) { dTone(c, t, o, { type: 'triangle', f0: 1650, f1: 1300, peak: v * 0.5, d: 0.05 }); dNoise(c, t, o, { type: 'bandpass', f: 2600, q: 2, peak: v * 0.4, d: 0.04 }); },
    ride: function (c, t, v, o) {
      dMetal(c, t, o, { base: 64, bp: 5400, q: 2.2, hp: 3000, peak: v * 1.6, d: 0.9 });
      dTone(c, t, o, { type: 'sine', f0: 2650, peak: v * 0.12, d: 0.7 }); dTone(c, t, o, { type: 'sine', f0: 3870, peak: v * 0.07, d: 0.45 });
      dNoise(c, t, o, { type: 'highpass', f: 9000, peak: v * 0.12, d: 0.25 });
    }
  };
  /* Recorded drum samples. setDrumSamples({ kick, snare, tom1, tom2, floor, hihat, hihatOpen, hhpedal, crash, crash2, ride })
     takes data: URIs, ArrayBuffers or same-origin URLs; each piece without a sample keeps its synth voice. */
  var DRUM_SAMPLES = { src: {}, buf: {}, ctx: null, open: null };
  function setDrumSamples(map) { DRUM_SAMPLES.src = Object.assign({}, map || {}); DRUM_SAMPLES.buf = {}; DRUM_SAMPLES.ctx = null; var c = AUDIO.ctx; if (c) loadDrumSamples(c); }
  function drumSamplesLoaded() { return Object.keys(DRUM_SAMPLES.buf); }
  /* setDrumListener(fn): fn(voice, mark, fromSample) on every drum sound — for meters, tests or visuals */
  function setDrumListener(fn) { DRUM_SAMPLES.listener = typeof fn === 'function' ? fn : null; }
  function b64ToBuf(uri) { var b = atob(uri.slice(uri.indexOf(',') + 1)), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; }
  function loadDrumSamples(ctx) {
    if (DRUM_SAMPLES.ctx === ctx) return; DRUM_SAMPLES.ctx = ctx;
    Object.keys(DRUM_SAMPLES.src).forEach(function (k) {
      var s = DRUM_SAMPLES.src[k]; if (!s) return;
      var get = s instanceof ArrayBuffer ? Promise.resolve(s.slice(0)) : /^data:/.test(s) ? Promise.resolve(b64ToBuf(s)) : fetch(s).then(function (r) { return r.arrayBuffer(); });
      get.then(function (ab) { return new Promise(function (res, rej) { ctx.decodeAudioData(ab, res, rej); }); })
        .then(function (buf) { if (DRUM_SAMPLES.ctx === ctx) DRUM_SAMPLES.buf[k] = buf; }, function () { /* keep the synth voice */ });
    });
  }
  /* level of each recorded sample in the kit (samples are peak-normalised) */
  var SAMPLE_MIX = { kick: 1.45, snare: 0.85, xstick: 0.75, tom1: 0.8, tom2: 0.82, floor: 0.85, hihat: 0.19, hihatOpen: 0.28, hhpedal: 0.2, crash: 0.5, crash2: 0.5, ride: 0.42, ridebell: 0.45 };
  function playSample(ctx, out, voice, t, v) {
    var rate = 1, buf = DRUM_SAMPLES.buf[voice];
    if (!buf && voice === 'hhpedal' && DRUM_SAMPLES.buf.hihat) { buf = DRUM_SAMPLES.buf.hihat; rate = 0.82; } /* pedal chick: the closed hat, a little lower */
    if (!buf) return false;
    v = v * (SAMPLE_MIX[voice] || 0.7);
    /* a closed hi-hat or the pedal chokes a ringing open hi-hat */
    if ((voice === 'hihat' || voice === 'hhpedal') && DRUM_SAMPLES.open) { try { var o = DRUM_SAMPLES.open; o.g.gain.setTargetAtTime(0.0001, t, 0.012); o.s.stop(t + 0.08); } catch (e) { /* already stopped */ } DRUM_SAMPLES.open = null; }
    var s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; var g = ctx.createGain(); g.gain.value = v;
    s.connect(g); g.connect(out); s.start(t);
    if (voice === 'hihatOpen') DRUM_SAMPLES.open = { s: s, g: g };
    return true;
  }
  function kitSound(lane, mark, at) {
    try {
      var ctx = audioCtx(); if (!ctx) return;
      var out = drumOut(ctx), voice = lane === 'hihat' && mark === 'open' ? 'hihatOpen' : lane;
      loadDrumSamples(ctx);
      var fn = DRUM_VOICE[voice]; if (!fn) return;
      if (DRUM_SAMPLES.listener) try { DRUM_SAMPLES.listener(voice, mark || null, !!(DRUM_SAMPLES.buf[voice] || (voice === 'hhpedal' && DRUM_SAMPLES.buf.hihat))); } catch (e) { /* listener error */ }
      var v = mark === 'accent' ? 0.95 : mark === 'ghost' ? 0.2 : 0.6, t = at || ctx.currentTime + 0.005;
      function hit(at, vol) { if (!playSample(ctx, out, voice, at, vol * 1.5)) fn(ctx, at, vol, out); }
      if (mark === 'flam') { hit(t, v * 0.4); hit(t + 0.028, v); } else hit(t, v);
    } catch (e) { /* audio unavailable */ }
  }

  /* ---------------- Sheet file (JSON) ---------------- */
  var FILE_FORMAT = 1;
  function sheetToJson(sheet) {
    return JSON.stringify({ app: 'tap&tap', format: FILE_FORMAT, sheet: sheet }, null, 2);
  }
  /* returns a sheet or throws; never touches existing data */
  function sheetFromJson(text) {
    var d = JSON.parse(text);
    if (!d || d.app !== 'tap&tap' || typeof d.format !== 'number' || !d.sheet) throw new Error('not a tap&tap sheet');
    if (d.format > FILE_FORMAT) throw new Error('made by a newer version');
    var s = d.sheet;
    if (typeof s.title !== 'string' || typeof s.bpm !== 'number' || !/^(2|3|4|6)\/(4|8)$/.test(String(s.meter)) || typeof s.pattern !== 'object') throw new Error('missing fields');
    return { title: s.title, bpm: clampBpm(s.bpm), meter: s.meter, bars: Math.max(1, s.bars | 0), pattern: s.pattern, marks: s.marks || {}, repeats: s.repeats || [], created: s.created, updated: s.updated };
  }
  function exportSheet(sheet) {
    try {
      var blob = new Blob([sheetToJson(sheet)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (sheet.title || 'sheet').replace(/[\\/:*?"<>|]+/g, '-') + '.taptap.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    } catch (e) { /* download unavailable */ }
  }
  function fmtDate(iso, lang) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d)) return String(iso);
    try { return d.toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }); } catch (e) { return d.toISOString().slice(0, 10); }
  }

  /* ---------------- SheetCard ---------------- */
  var SC_COPY = {
    en: { open: 'Open', rename: 'Rename', duplicate: 'Duplicate', exp: 'Export JSON', del: 'Delete', bar: ' bar', bars: ' bars', created: 'Created', updated: 'Edited' },
    vi: { open: 'Mở', rename: 'Đổi tên', duplicate: 'Nhân bản', exp: 'Xuất JSON', del: 'Xoá', bar: ' ô nhịp', bars: ' ô nhịp', created: 'Tạo', updated: 'Sửa' }
  };
  function MiniPattern(pattern) {
    var p = pattern || {};
    /* three rows for the first bar: cymbals and hats, snare and toms (cross stick too), kick and hi-hat pedal — every lane counts */
    function join(ids) { var out = []; ids.forEach(function (id) { (p[id] || []).forEach(function (s) { if (s < 16 && out.indexOf(s) < 0) out.push(s); }); }); return out; }
    var rows = Array.isArray(p) ? p : [join(['hihat', 'ride', 'ridebell', 'crash', 'crash2']), join(['snare', 'xstick', 'tom1', 'tom2', 'floor']), join(['kick', 'hhpedal'])];
    var tones = ['hihat', 'snare', 'kick'];
    return h('div', { className: 'tt-mini', 'aria-hidden': true },
      rows.slice(0, 3).map(function (r, i) {
        var cells = [];
        for (var s = 0; s < 16; s++) cells.push(h('span', { key: s, className: cx('tt-mini__c', r.indexOf(s) >= 0 && 'is-on tt-tone--' + tones[i]) }));
        return h('div', { key: i, className: 'tt-mini__r' }, cells);
      }));
  }
  function SheetCard(props) {
    var lang = props.lang || 'en';
    var c = SC_COPY[lang] || SC_COPY.en;
    var meta = [props.bpm ? props.bpm + ' BPM' : null, props.timeSignature, props.bars ? props.bars + (props.bars === 1 ? c.bar : c.bars) : null].filter(Boolean).join(' · ');
    var dates = [props.created ? c.created + ' ' + fmtDate(props.created, lang) : null, props.updated ? c.updated + ' ' + fmtDate(props.updated, lang) : null].filter(Boolean).join(' · ');
    return h('article', { className: cx('tt-scard', props.className) },
      MiniPattern(props.pattern),
      h('div', { className: 'tt-scard__body' },
        h('h3', { className: 'tt-scard__title' }, h('a', { href: props.href || '#', className: 'tt-scard__link', onClick: props.onOpen ? function (e) { e.preventDefault(); props.onOpen(); } : undefined }, props.title)),
        h('p', { className: 'tt-scard__meta' }, meta),
        dates ? h('p', { className: 'tt-scard__time' }, dates) : null),
      h('div', { className: 'tt-scard__actions' },
        h(IconButton, { icon: 'pencil', label: c.rename, onClick: props.onRename }),
        h(IconButton, { icon: 'copy', label: c.duplicate, onClick: props.onDuplicate }),
        h(IconButton, { icon: 'download', label: c.exp, onClick: props.onExport }),
        h(IconButton, { icon: 'trash', label: c.del, className: 'tt-iconbtn--danger', onClick: props.onDelete })));
  }

  /* ---------------- SheetLibrary (the Sheets page) ---------------- */
  var LIB_COPY = {
    en: { title: 'Your sheets', sub: 'Saved automatically in this browser. Export JSON to back up or move to another device.', imp: 'Import JSON', create: 'New sheet', empty: 'No sheets yet.', emptyCta: 'Start a sheet',
      delTitle: 'Delete “{n}”?', delBody: 'The sheet is removed from this browser and can’t be restored. Export JSON first if you want a backup.', del: 'Delete', cancel: 'Cancel',
      renTitle: 'Rename sheet', name: 'Sheet name', save: 'Save', nameErr: 'Give the sheet a name.', errT: 'Couldn’t import the file', errM: 'It isn’t a tap&tap sheet or it is damaged. Your sheets haven’t changed.', okT: 'Sheet imported', copy: ' (copy)', restore: 'Restore sample sheets', restoreTitle: 'Restore the sample sheets?', restoreBody1: 'The sample sheets go back to how they first were; any you deleted come back.', restoreBody2: 'Your own sheets are not touched.', restoreGo: 'Restore', restoredT: '{n} sample sheets restored', view: 'View', list: 'List', grid: 'Grid', extT: 'Only .taptap.json files', extM: 'Pick a sheet exported from tap&tap — its name ends in .taptap.json.', untitled: 'Untitled sheet', close: 'Close' },
    vi: { title: 'Sheets của bạn', sub: 'Tự động lưu trên trình duyệt này. Xuất JSON để sao lưu hoặc chuyển sang máy khác.', imp: 'Nhập JSON', create: 'Sheet mới', empty: 'Chưa có sheet nào.', emptyCta: 'Soạn sheet mới',
      delTitle: 'Xoá “{n}”?', delBody: 'Sheet sẽ bị xoá khỏi trình duyệt này và không thể khôi phục. Hãy xuất JSON trước nếu muốn giữ bản sao lưu.', del: 'Xoá', cancel: 'Huỷ',
      renTitle: 'Đổi tên sheet', name: 'Tên sheet', save: 'Lưu', nameErr: 'Hãy đặt tên cho sheet.', errT: 'Không thể nhập file', restore: 'Khôi phục sheet mẫu', restoreTitle: 'Khôi phục các sheet mẫu?', restoreBody1: 'Các sheet mẫu trở về như ban đầu; sheet mẫu nào đã xoá sẽ có lại.', restoreBody2: 'Sheet của bạn không bị ảnh hưởng.', restoreGo: 'Khôi phục', restoredT: 'Đã khôi phục {n} sheet mẫu', view: 'Kiểu xem', list: 'Danh sách', grid: 'Lưới', extT: 'Chỉ nhận file .taptap.json', extM: 'Hãy chọn sheet đã xuất từ tap&tap — tên file kết thúc bằng .taptap.json.', errM: 'File không phải sheet tap&tap hoặc đã bị hỏng. Dữ liệu hiện có không bị thay đổi.', okT: 'Đã nhập sheet', copy: ' (bản sao)', untitled: 'Sheet chưa đặt tên', close: 'Đóng' }
  };
  var sid = 0;
  function newId() { return 's' + Date.now().toString(36) + (++sid); }
  function SheetLibrary(props) {
    var lang = props.lang || 'en';
    var c = LIB_COPY[lang] || LIB_COPY.en;
    var list = useControlled(props.sheets, props.defaultSheets || [], props.onSheetsChange);
    var del = useState(null), ren = useState(null), name = useState(''), toast = useState(null), restoreAsk = useState(false);
    var fileRef = useRef(null);
    function now() { return new Date().toISOString(); }
    function update(next) { list[1](next); }
    function say(t) { toast[1](t); clearTimeout(say.t); say.t = setTimeout(function () { toast[1](null); }, 4000); }
    var view = useControlled(props.view, props.defaultView || 'grid', props.onViewChange);
    /* Metronome → Sheets: the metronome panel breaks into as many tiles as there are cards (laid out in the cards' own rows and
       columns), and each tile flies to its card, springs up a little past it and settles; then the real cards take over. */
    var listRef = useRef(null);
    useEffect(function () {
      function morph(e) {
        if (e.detail !== 'sheets') return;
        var list = listRef.current; if (!list) return;
        try { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (x) { /* no matchMedia */ }
        var src = document.querySelector('#tt-page-metronome .tt-metro'); if (!src || !src.animate) return;
        var sr = src.getBoundingClientRect(); if (!sr.width) return;
        var page = list.closest('.tt-app__page'), app = list.closest('.tt-app') || document.body;
        var shift = page ? page.getBoundingClientRect().left - app.getBoundingClientRect().left : 0; /* the page is still sliding in */
        var cards = [].slice.call(list.children).filter(function (c) { var r = c.getBoundingClientRect(); return r.bottom > 0 && r.top < window.innerHeight; }).slice(0, 16);
        if (!cards.length) return;
        var rects = cards.map(function (c) { var r = c.getBoundingClientRect(); return { x: r.left - shift, y: r.top, w: r.width, h: r.height }; });
        /* the cards' grid: columns = cards sharing the first row's top */
        var cols = rects.filter(function (r) { return Math.abs(r.y - rects[0].y) < 4; }).length || 1, rows = Math.ceil(rects.length / cols);
        var gap = 3, tw = (sr.width - gap * (cols - 1)) / cols, th = (sr.height - gap * (rows - 1)) / rows;
        var cs = getComputedStyle(src), layer = document.createElement('div');
        layer.className = 'tt-morph'; document.body.appendChild(layer);
        list.classList.add('is-morphing');
        var done = 0, total = rects.length;
        rects.forEach(function (r, i) {
          var col = i % cols, row = Math.floor(i / cols);
          var x0 = sr.left + col * (tw + gap), y0 = sr.top + row * (th + gap);
          var t = document.createElement('div'); t.className = 'tt-morph__tile';
          t.style.left = r.x + 'px'; t.style.top = r.y + 'px'; t.style.width = r.w + 'px'; t.style.height = r.h + 'px';
          layer.appendChild(t);
          var sx = tw / r.w, sy = th / r.h, dx = x0 - r.x, dy = y0 - r.y;
          var a = t.animate([
            { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')', borderRadius: '4px', opacity: 1, offset: 0 },
            { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + (sx * 0.94) + ',' + (sy * 0.94) + ')', borderRadius: '10px', opacity: 1, offset: 0.14 },
            { transform: 'translate(0px,-26px) scale(1.06,1.06)', borderRadius: '16px', opacity: 1, offset: 0.66 },
            { transform: 'translate(0px,6px) scale(0.985,0.985)', offset: 0.84 },
            { transform: 'translate(0px,-2px) scale(1.004,1.004)', offset: 0.93 },
            { transform: 'none', borderRadius: '16px', opacity: 1, offset: 1 }
          ], { duration: 760, delay: 60 + i * 42, easing: 'cubic-bezier(.33,0,.2,1)', fill: 'both' });
          a.onfinish = function () {
            if (++done < total) return;
            list.classList.remove('is-morphing');
            layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).onfinish = function () { layer.remove(); };
          };
        });
        /* a cracked-up copy of the panel's look: the tiles take its colours */
        layer.style.setProperty('--morph-bg', cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? cs.backgroundColor : '');
        setTimeout(function () { if (layer.parentNode) { list.classList.remove('is-morphing'); layer.remove(); } }, 60 + total * 42 + 1500);
      }
      window.addEventListener('tt:page', morph);
      return function () { window.removeEventListener('tt:page', morph); };
    }, []);
    /* an imported sheet never takes an existing name: "Groove" → "Groove (1)" → "Groove (2)" … */
    function uniqueTitle(t) {
      var names = {}; list[0].forEach(function (x) { names[x.title] = true; });
      if (!names[t]) return t;
      for (var k = 1; ; k++) if (!names[t + ' (' + k + ')']) return t + ' (' + k + ')';
    }
    function onFile(e) {
      var f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f) return;
      if (!/\.taptap\.json$/i.test(f.name)) { say({ tone: 'danger', title: c.extT, message: c.extM }); return; }
      var r = new FileReader();
      r.onload = function () {
        try { var s = sheetFromJson(String(r.result)); s.id = newId(); s.title = uniqueTitle(s.title || c.untitled || 'Sheet'); s.created = s.created || now(); s.updated = now(); update([s].concat(list[0])); say({ tone: 'success', title: c.okT, message: s.title }); }
        catch (err) { say({ tone: 'danger', title: c.errT, message: c.errM }); }
      };
      r.onerror = function () { say({ tone: 'danger', title: c.errT, message: c.errM }); };
      r.readAsText(f);
    }
    function create() {
      if (props.onCreate) { props.onCreate(); return; }
      var s = { id: newId(), title: c.untitled, bpm: 100, meter: '4/4', bars: 1, pattern: {}, marks: {}, repeats: [], created: now(), updated: now() };
      update([s].concat(list[0]));
    }
    var sheets = list[0];
    return h('div', { className: cx('tt-lib', props.className) },
      h(PageHeader, { title: c.title, description: c.sub, actions: [
        h(SegmentedControl, { key: 'v', className: 'tt-lib__view', label: c.view, value: view[0], onChange: view[1], options: [{ value: 'list', icon: 'list', label: c.list }, { value: 'grid', icon: 'grid', label: c.grid }] }),
        h(Button, { key: 'i', variant: 'secondary', icon: 'upload', onClick: function () { fileRef.current && fileRef.current.click(); } }, c.imp),
        props.samples && props.samples.length ? h(IconButton, { key: 'r', icon: 'restore', variant: 'outline', label: c.restore, className: 'tt-lib__restore', onClick: function () { restoreAsk[1](true); } }) : null,
        h(Button, { key: 'n', variant: 'primary', icon: 'plus', onClick: create }, c.create),
        h('input', { key: 'f', ref: fileRef, type: 'file', accept: '.json,application/json', title: '.taptap.json', className: 'tt-sr', tabIndex: -1, 'aria-hidden': true, onChange: onFile })] }),
      sheets.length ? h('div', { ref: listRef, className: cx('tt-lib__list', view[0] === 'grid' && 'is-grid') }, sheets.map(function (s) {
        return h(SheetCard, {
          key: s.id, lang: lang, className: view[0] === 'grid' ? 'tt-scard--grid' : undefined, title: s.title, bpm: s.bpm, timeSignature: s.meter, bars: s.bars, created: s.created, updated: s.updated, pattern: s.pattern,
          onOpen: function () { if (props.onOpen) props.onOpen(s.id); },
          onRename: function () { name[1](s.title); ren[1](s); },
          onDuplicate: function () { var cp = Object.assign({}, s, { id: newId(), title: s.title + c.copy, created: now(), updated: now() }); var i = sheets.indexOf(s); var n = sheets.slice(); n.splice(i + 1, 0, cp); update(n); },
          onExport: function () { var o = Object.assign({}, s); delete o.id; exportSheet(o); },
          onDelete: function () { del[1](s); }
        });
      })) : h('div', { className: 'tt-lib__empty' }, h('p', null, c.empty), h(Button, { variant: 'ghost', iconRight: 'arrow-right', onClick: create }, c.emptyCta)),
      toast[0] ? toBody(h('div', { className: 'tt-lib__toast' }, h(Toast, { tone: toast[0].tone, title: toast[0].title, message: toast[0].message, closeLabel: c.close, onClose: function () { toast[1](null); } })), props.inlineDialogs) : null,
      h(Dialog, {
        open: !!del[0], tone: 'danger', inline: props.inlineDialogs, title: del[0] ? c.delTitle.replace('{n}', del[0].title) : '', confirmLabel: c.del, confirmIcon: 'trash', cancelLabel: c.cancel,
        onCancel: function () { del[1](null); }, onConfirm: function () { var d = del[0]; update(sheets.filter(function (x) { return x !== d; })); del[1](null); }
      }, h('p', null, c.delBody)),
      /* restore the sample sheets to how they shipped: changed or deleted samples come back, the user's own sheets are untouched */
      h(Dialog, {
        open: restoreAsk[0], inline: props.inlineDialogs, title: c.restoreTitle, confirmLabel: c.restoreGo, confirmIcon: 'restore', cancelLabel: c.cancel,
        onCancel: function () { restoreAsk[1](false); },
        onConfirm: function () {
          var smp = props.samples || [], ids = {}; smp.forEach(function (x) { ids[x.id] = true; });
          var fresh = smp.map(function (x) { return JSON.parse(JSON.stringify(x)); });
          update(fresh.concat(sheets.filter(function (x) { return !ids[x.id]; })));
          restoreAsk[1](false); say({ tone: 'success', title: c.restoredT.replace('{n}', smp.length) });
          if (props.onRestoreSamples) props.onRestoreSamples();
        }
      }, h('div', { className: 'tt-dialog__lines' }, h('p', null, c.restoreBody1), h('p', null, c.restoreBody2))),
      h(Dialog, {
        open: !!ren[0], inline: props.inlineDialogs, title: c.renTitle, confirmLabel: c.save, cancelLabel: c.cancel,
        onCancel: function () { ren[1](null); },
        onConfirm: function () { var v = name[0].trim(); if (!v) return; var r = ren[0]; update(sheets.map(function (x) { return x === r ? Object.assign({}, x, { title: v, updated: now() }) : x; })); ren[1](null); }
      }, h(TextField, { label: c.name, value: name[0], maxLength: 80, error: name[0].trim() ? undefined : c.nameErr, onChange: function (e) { name[1](e.target.value); } })));
  }

  /* ---------------- SheetEditor ---------------- */
  var ED_COPY = {
    en: { back: 'Sheets', name: 'Sheet name', saved: 'Saved', saving: 'Saving…', savedToast: 'Saved in this browser', saveErr: 'Couldn’t save. Export JSON to keep a copy.', undo: 'Undo', redo: 'Redo', exp: 'Export JSON', print: 'Print / PDF', tempo: 'Tempo', meter: 'Time signature', reading: 'Reading mode', tool: 'Tool',
      fromStart: 'Play from the start', click: 'Metronome', clickTip: 'Metronome — a click on every beat while the sheet plays', rec: 'Record', recStop: 'Stop', kitHintIdle: 'Play freely · press Record to write what you play', kitHintRec: 'Recording — what you play is written at the playhead', noRoom: 'Not enough room for this many bars at a readable pad size — widen the window or show fewer bars', hoverAdd: 'click to add · right-click for more', hoverRemove: 'click to remove · right-click for more', mm: { toBell: 'Ride bell', toRide: 'Ride (bow)', toXstick: 'Cross stick', toSnare: 'Snare (head)', normal: 'Normal hit', closed: 'Closed hi-hat', open: 'Open hi-hat', accent: 'Accent', ghost: 'Ghost note', flam: 'Flam', remove: 'Remove note' }, ctxHint: 'Click: add or remove · right-click: how to play it', tools: { note: 'Note', accent: 'Accent', ghost: 'Ghost', flam: 'Flam', open: 'Open hi-hat' }, toolTips: { note: 'Add or remove a plain note', accent: 'Accent — a harder hit (>)', ghost: 'Ghost note — a very soft hit (G)', flam: 'Flam — a grace note just before (F)', open: 'Open hi-hat (OH)' }, repeat: 'Repeat bar', addBar: 'Add bar', gridShort: 'Pads', hide: 'Hide', show: 'Show', hideBar: 'Hide toolbar', showBar: 'Show toolbar', auto: 'Auto', perLine: 'Bars per line', shown: 'Bars shown', prevBars: 'Previous bars', nextBars: 'Next bars', resize: 'Drag to resize (arrow keys work too; double-click resets)', move: 'Drag to swap places (or focus and use the arrow keys)', moveShort: 'Drag to swap', dropHere: 'Drop to swap', dragHint: 'drop on another section', hidden: 'Hidden:', allHidden: 'All sections are hidden. Show one to keep writing.', staff: 'Staff', grid: 'Pads · 1/16', gridHint: 'Click a pad to add or remove a note.', clear: 'Clear all', clearLines: ['All notes, marks and repeat bars in this sheet are removed.', 'Tempo, time signature and bars stay.', ['You can undo with ', 'Ctrl/⌘ Z', '.']], clearTitle: 'Clear every note?', clearBody: 'All notes, marks and repeat bars in this sheet are removed. Tempo, time signature and bars stay. You can undo with Ctrl/⌘ Z.', cancel: 'Cancel', kit: 'Drum kit', legend: 'Marks', marks: { accent: 'Accent', ghost: 'Ghost', flam: 'Flam', open: 'Open hi-hat' }, kitHint: 'Click a drum or press its key to add a note at the cursor.', bar: 'Bar', play: 'Play', stop: 'Stop', slower: 'Slower', faster: 'Faster' },
    vi: { back: 'Sheets', name: 'Tên sheet', saved: 'Đã lưu', saving: 'Đang lưu…', savedToast: 'Đã lưu vào trình duyệt', saveErr: 'Chưa lưu được. Hãy Xuất JSON để giữ bản sao.', undo: 'Hoàn tác', redo: 'Làm lại', exp: 'Xuất JSON', print: 'In / PDF', tempo: 'Tempo', meter: 'Time signature', reading: 'Chế độ đọc', tool: 'Công cụ',
      fromStart: 'Phát lại từ đầu', click: 'Metronome', clickTip: 'Metronome — tiếng click theo từng phách khi phát sheet', rec: 'Ghi', recStop: 'Dừng', kitHintIdle: 'Chơi thoải mái · bấm Ghi để ghi lại những gì bạn chơi', kitHintRec: 'Đang ghi — trống bạn chơi được ghi tại vị trí đang phát', noRoom: 'Không đủ chỗ để hiện ngần này ô nhịp mà ô vẫn dễ nhìn — mở rộng cửa sổ hoặc chọn ít ô nhịp hơn', hoverAdd: 'bấm để thêm · chuột phải để chọn cách đánh', hoverRemove: 'bấm để xoá · chuột phải để chọn cách đánh', mm: { toBell: 'Chuyển sang ride bell', toRide: 'Chuyển về ride', toXstick: 'Chuyển sang cross stick', toSnare: 'Chuyển về snare', normal: 'Đánh thường', closed: 'Hi-hat đóng', open: 'Hi-hat mở', accent: 'Accent — nhấn mạnh', ghost: 'Ghost — đánh rất nhẹ', flam: 'Flam', remove: 'Xoá nốt' }, ctxHint: 'Bấm: thêm/xoá nốt · chuột phải: chọn cách đánh', tools: { note: 'Note', accent: 'Accent', ghost: 'Ghost', flam: 'Flam', open: 'Open hi-hat' }, toolTips: { note: 'Thêm hoặc xoá nốt thường', accent: 'Accent — đánh mạnh hơn (>)', ghost: 'Ghost — đánh rất nhẹ (G)', flam: 'Flam — nốt hoa mỹ ngay trước (F)', open: 'Hi-hat mở (OH)' }, repeat: 'Repeat bar', addBar: 'Thêm ô nhịp', gridShort: 'Lưới nhập nốt', hide: 'Ẩn', show: 'Hiện', hideBar: 'Ẩn thanh công cụ', showBar: 'Hiện thanh công cụ', auto: 'Tự động', perLine: 'Ô nhịp mỗi dòng', shown: 'Số ô nhịp', prevBars: 'Các ô nhịp trước', nextBars: 'Các ô nhịp sau', resize: 'Kéo để đổi kích thước (dùng phím mũi tên cũng được; nhấp đúp để đặt lại)', move: 'Kéo để đổi chỗ (hoặc chọn rồi dùng phím mũi tên)', moveShort: 'Kéo để đổi chỗ', dropHere: 'Thả để đổi chỗ', dragHint: 'thả vào phần khác', hidden: 'Đang ẩn:', allHidden: 'Tất cả các phần đang ẩn. Bấm hiện lại một phần để tiếp tục soạn.', staff: 'Khuông nhạc', grid: 'Lưới nhập nốt · 1/16', gridHint: 'Bấm vào ô để thêm hoặc xoá nốt.', clear: 'Xoá hết nốt', clearLines: ['Mọi nốt, ký hiệu và repeat bar trong sheet này sẽ bị xoá.', 'Tempo, nhịp và số ô nhịp được giữ nguyên.', ['Bấm Hoàn tác (', 'Ctrl/⌘ Z', ') để lấy lại.']], clearTitle: 'Xoá tất cả nốt?', clearBody: 'Mọi nốt, ký hiệu và repeat bar trong sheet này sẽ bị xoá. Tempo, nhịp và số ô nhịp được giữ nguyên. Bạn có thể bấm Hoàn tác (Ctrl/⌘ Z) để lấy lại.', cancel: 'Huỷ', kit: 'Bộ trống', legend: 'Ký hiệu', marks: { accent: 'Accent', ghost: 'Ghost', flam: 'Flam', open: 'Open hi-hat' }, kitHint: 'Bấm vào trống hoặc phím tương ứng để thêm nốt tại vị trí con trỏ.', bar: 'Ô nhịp', play: 'Phát', stop: 'Dừng', slower: 'Chậm hơn', faster: 'Nhanh hơn' }
  };
  /* the pattern as it sounds: a repeated bar copies the bar before it */
  function resolvePattern(doc, perBar) {
    var reps = doc.repeats || [], out = {}, marks = Object.assign({}, doc.marks || {});
    Object.keys(doc.pattern || {}).forEach(function (lane) {
      var src = doc.pattern[lane].filter(function (s) { return reps.indexOf(Math.floor(s / perBar)) < 0; });
      var all = src.slice();
      reps.slice().sort(function (a, b) { return a - b; }).forEach(function (rb) {
        all.filter(function (s) { return Math.floor(s / perBar) === rb - 1; }).forEach(function (s) {
          all.push(s + perBar); var m = marks[lane + ':' + s]; if (m) marks[lane + ':' + (s + perBar)] = m;
        });
      });
      out[lane] = all;
    });
    return { pattern: out, marks: marks };
  }
  function SheetEditor(props) {
    var lang = props.lang || 'en';
    var c = ED_COPY[lang] || ED_COPY.en;
    var init = Object.assign({ title: 'Untitled sheet', bpm: 100, meter: '4/4', bars: 1, pattern: {}, marks: {}, repeats: [] }, props.defaultSheet || {});
    var hist = useState({ past: [], doc: init, future: [] });
    var lastBpl = useRef(null);
    var clickRef = useRef(false);
    var tempoPress = useTempoPress(function (n) { var cur = docRef.current ? docRef.current.bpm : 100; var nb = clampBpm(cur + n); if (nb !== cur) commit({ bpm: nb }); });
    var rec = useState(false), recRef = useRef(false), clockRef = useRef({ step: 0, t: 0, ms: 0, tot: 1 });
    recRef.current = rec[0];
    var tool = useState('note'), menu = useState(null), menuLane = useRef(null), cursor = useState(0), playing = useState(false), head = useState(null), reading = useState(false), confirmClear = useState(false), pulse = useState({ id: null, n: 0 });
    var hiddenP = useControlled(props.hiddenPanels, props.defaultHiddenPanels || [], props.onHiddenPanelsChange);
    var layout = useControlled(props.layout, props.defaultLayout || { a: 'staff', b: 'kit', c: 'grid' }, props.onLayoutChange);
    var dragId = useRef(null), dropOver = useState(null);
    /* measurements: the sticky head, the room under it (TH), and the size of each section's content box */
    var rootRef = useRef(null), topH = useState(480), headH = useState(120);
    var sizes = useState({ bw: 1200, staff: [800, 400], grid: [1000, 300], kit: [440, 400] }), staffFit = useState(2);
    var live = useState(null), liveRef = useRef(null);
    var staffStart = useState(0), padStart = useState(0);
    var doc = hist[0].doc;
    var g = meterGrid(doc.meter), perBar = g.beats * g.spb, total = perBar * doc.bars;
    var shortcuts = props.shortcuts !== false;
    function commit(patch) {
      hist[1](function (st) {
        var next = Object.assign({}, st.doc, patch, { updated: new Date().toISOString() });
        return { past: st.past.concat([st.doc]).slice(-100), doc: next, future: [] };
      });
    }
    function undo() { hist[1](function (st) { if (!st.past.length) return st; return { past: st.past.slice(0, -1), doc: st.past[st.past.length - 1], future: [st.doc].concat(st.future) }; }); }
    function redo() { hist[1](function (st) { if (!st.future.length) return st; return { past: st.past.concat([st.doc]), doc: st.future[0], future: st.future.slice(1) }; }); }
    var api = useRef({}); api.current = { undo: undo, redo: redo, playing: playing[0], setPlaying: playing[1], fromStart: playFromStart, modal: confirmClear[0] || !!menu[0], reading: reading[0], hit: function (l, m) { hitKit(l, m, true); }, rec: toggleRec, click: function () { setL({ click: !L.click }); } };
    var docRef = useRef(doc); docRef.current = doc;
    /* report every change (edits, undo, redo) after render so the app can save it */
    var firstDoc = useRef(true);
    /* onSave(doc) is called 600ms after the last edit; when it resolves a small toast says the sheet is saved */
    var save = useState('saved'), saveT = useRef(null), sToast = useState(null);
    useEffect(function () {
      if (firstDoc.current) { firstDoc.current = false; return; }
      if (props.onChange) props.onChange(doc);
      if (!props.onSave) return;
      save[1]('saving'); clearTimeout(saveT.current);
      saveT.current = setTimeout(function () {
        Promise.resolve().then(function () { return props.onSave(docRef.current); })
          .then(function () { save[1]('saved'); sToast[1]({ ok: true, n: Date.now() }); }, function () { save[1]('error'); sToast[1]({ ok: false, n: Date.now() }); });
      }, 600);
    }, [doc]);
    useEffect(function () { return function () { clearTimeout(saveT.current); }; }, []);
    useEffect(function () {
      if (!sToast[0]) return;
      var id = setTimeout(function () { sToast[1](null); }, sToast[0].ok ? 1800 : 6000);
      return function () { clearTimeout(id); };
    }, [sToast[0] && sToast[0].n]);
    var epid = useRef('sheet-' + Math.random().toString(36).slice(2)).current;
    usePlaybackClaim(epid, playing[0], function () { if (api.current && api.current.playing) { if (recRef.current) rec[1](false); playing[1](false); } });
    /* playback */
    var cursorRef = useRef(0); cursorRef.current = cursor[0];
    var headRef = useRef(null);
    useEffect(function () {
      if (!playing[0]) { if (recRef.current) rec[1](false); if (headRef.current != null) { cursor[1](headRef.current); headRef.current = null; } head[1](null); return; }
      var d0 = docRef.current, g0 = meterGrid(d0.meter), step = Math.min(cursorRef.current, g0.beats * g0.spb * d0.bars - 1) || 0, stopped = false, stop = null, uiT = [];
      function onStep(n, when) {
        var d = docRef.current;
        var gg = meterGrid(d.meter), pb = gg.beats * gg.spb, tot = pb * d.bars;
        if (step >= tot) step = 0;
        var res = resolvePattern(d, pb), here = step, msStep = 60000 / d.bpm / gg.spb;
        if (!props.mute) Object.keys(res.pattern).forEach(function (lane) { if (res.pattern[lane].indexOf(here) >= 0) kitSound(lane, res.marks[lane + ':' + here], when); });
        /* a click on every beat while recording or with the metronome on (stronger on beat 1) */
        if ((recRef.current || clickRef.current) && !props.mute && here % gg.spb === 0) tone(here % pb === 0 ? M_SETS.click.acc : M_SETS.click.beat, here % pb === 0 ? 0.62 : 0.4, when);
        /* playhead and the recording clock move when the step is heard */
        uiT.push(atAudioTime(when, function () {
          if (stopped) return;
          head[1](here); headRef.current = here;
          clockRef.current = { step: here, t: performance.now(), ms: msStep, tot: tot };
        }));
        if (uiT.length > 128) uiT.splice(0, uiT.length - 128);
        step++;
      }
      function go() { if (!stopped) stop = startClock(function () { var d = docRef.current; return 60 / d.bpm / meterGrid(d.meter).spb; }, onStep); }
      if (props.mute) go(); else audioReady().then(go);
      return function () { stopped = true; if (stop) stop(); uiT.forEach(clearTimeout); };
    }, [playing[0]]);
    /* keyboard: Space play/stop, Ctrl/Cmd+Z undo, Ctrl+Y or Cmd+Shift+Z redo */
    useEffect(function () {
      if (!shortcuts) return;
      function onKey(e) {
        if (isTyping(e.target)) return;
        var A = api.current, mod = e.ctrlKey || e.metaKey;
        if (A.modal) return;
        if (mod && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) A.redo(); else A.undo(); return; }
        if (mod && e.code === 'KeyY') { e.preventDefault(); A.redo(); return; }
        if (!mod && !e.altKey && e.code === 'KeyR' && !A.reading) { e.preventDefault(); A.rec(); return; }
        if (!mod && !e.altKey && e.code === 'KeyM') { e.preventDefault(); A.click(); return; }
        var dk = !mod && !e.altKey && DRUM_KEYS[e.code];
        if (dk) { if (!e.repeat && !A.reading) { e.preventDefault(); A.hit(dk[0], dk[1]); } return; }
        if (!mod && !e.altKey && e.code === 'Space' && !e.repeat) {
          if (e.target && e.target.closest && e.target.closest('.tt-grid, .tt-kit')) return;
          e.preventDefault(); if (e.shiftKey) A.fromStart(); else A.setPlaying(!A.playing);
        }
      }
      window.addEventListener('keydown', onKey);
      return function () { window.removeEventListener('keydown', onKey); };
    }, [shortcuts]);
    var res = resolvePattern(doc, perBar);
    var litLanes = head[0] == null ? [] : Object.keys(res.pattern).filter(function (l) { return res.pattern[l].indexOf(head[0]) >= 0; });
    /* Record: playback runs from the cursor with a click; every drum played on the kit (click or key) is written at the
       step nearest to when it was played. Not recording: the kit just sounds. A whole take is one undo step. */
    /* Play from the start: cursor to bar 1 and (re)start playback there — also while playing (Shift+Space) */
    function playFromStart() {
      headRef.current = null; cursor[1](0); cursorRef.current = 0;
      if (playing[0]) { playing[1](false); setTimeout(function () { cursorRef.current = 0; playing[1](true); }, 40); }
      else playing[1](true);
    }
    function toggleRec() {
      if (reading[0]) return;
      if (rec[0]) { rec[1](false); playing[1](false); return; }
      commit({});
      rec[1](true); if (!playing[0]) playing[1](true);
    }
    function recordHit(lane, mark) {
      var C = clockRef.current; if (!C.ms) return;
      var q = (C.step + Math.round((performance.now() - C.t) / C.ms)) % C.tot;
      hist[1](function (st) {
        var d = st.doc, pb2 = meterGrid(d.meter).beats * meterGrid(d.meter).spb;
        if ((d.repeats || []).indexOf(Math.floor(q / pb2)) >= 0) return st;
        var p = Object.assign({}, d.pattern), list = (p[lane] || []).slice();
        if (list.indexOf(q) < 0) list.push(q);
        p[lane] = list.sort(function (a, b) { return a - b; });
        var m = d.marks;
        if (mark && articFits(mark, lane)) { m = Object.assign({}, m); m[lane + ':' + q] = mark; }
        return { past: st.past, doc: Object.assign({}, d, { pattern: p, marks: m, updated: new Date().toISOString() }), future: [] };
      });
    }
    function hitKit(lane, forced, fromKey) {
      if (!rec[0]) {
        if (fromKey) { if (!props.mute) kitSound(lane, forced === 'open' ? 'open' : undefined); pulse[1](function (s) { return { id: lane, n: s.n + 1 }; }); }
        return;
      }
      recordHit(lane, forced);
      if (fromKey) { if (!props.mute) kitSound(lane, forced === 'open' ? 'open' : undefined); pulse[1](function (s) { return { id: lane, n: s.n + 1 }; }); }
      return;
      var t = forced || 'note', i = Math.min(cursor[0], total - 1);
      if (doc.repeats.indexOf(Math.floor(i / perBar)) >= 0) return;
      var list = (doc.pattern[lane] || []).slice(), p = Object.assign({}, doc.pattern), m = doc.marks;
      if (list.indexOf(i) < 0) list.push(i);
      p[lane] = list.sort(function (a, b) { return a - b; });
      if (t !== 'note' && articFits(t, lane)) { m = Object.assign({}, m); m[lane + ':' + i] = t; }
      commit({ pattern: p, marks: m });
      cursor[1]((i + 1) % total);
      if (fromKey) { if (!props.mute) kitSound(lane, m[lane + ':' + i]); pulse[1](function (s) { return { id: lane, n: s.n + 1 }; }); }
    }
    /* staff clicks: toggle that drum at that step with the current tool (same rules as a pad) */
    function toggleAt(lane, i) {
      if (doc.repeats.indexOf(Math.floor(i / perBar)) >= 0) { cursor[1](i); return; }
      var t = 'note', list = (doc.pattern[lane] || []).slice(), at = list.indexOf(i), key = lane + ':' + i, p = Object.assign({}, doc.pattern), m = doc.marks;
      if (t === 'note') { if (at >= 0) { list.splice(at, 1); if (m[key]) { m = Object.assign({}, m); delete m[key]; } } else list.push(i); }
      else { if (!articFits(t, lane)) { cursor[1](i); return; } if (at < 0) list.push(i); m = Object.assign({}, m); if (at >= 0 && m[key] === t) delete m[key]; else m[key] = t; }
      p[lane] = list.sort(function (a, b) { return a - b; });
      commit({ pattern: p, marks: m }); cursor[1](i);
      if (list.indexOf(i) >= 0 && !props.mute) kitSound(lane, m[key]);
    }
    /* right-click menu: how to play this note (only what fits the drum) */
    function openMenu(lane, step, x, y) {
      if (reading[0] || doc.repeats.indexOf(Math.floor(step / perBar)) >= 0) return;
      cursor[1](step); menu[1]({ lane: lane, step: step, x: x, y: y });
    }
    function applyMark(lane, i, id) {
      lane = menuLane.current || lane;
      if (id === 'swap') {
        var other = PAIR[lane], p2 = Object.assign({}, doc.pattern), m2 = Object.assign({}, doc.marks);
        p2[lane] = (p2[lane] || []).filter(function (s) { return s !== i; });
        p2[other] = (p2[other] || []).filter(function (s) { return s !== i; }).concat([i]).sort(function (a, b) { return a - b; });
        var mk2 = m2[lane + ':' + i]; delete m2[lane + ':' + i]; if (mk2 && (mk2 === 'accent' || articFits(mk2, other))) m2[other + ':' + i] = mk2;
        commit({ pattern: p2, marks: m2 });
        if (!props.mute) kitSound(other, m2[other + ':' + i]);
        return;
      }
      var list = (doc.pattern[lane] || []).slice(), at = list.indexOf(i), key = lane + ':' + i, p = Object.assign({}, doc.pattern), m = Object.assign({}, doc.marks);
      if (id === 'remove') { if (at >= 0) list.splice(at, 1); delete m[key]; }
      else { if (at < 0) list.push(i); if (id === 'normal' || id === 'closed') delete m[key]; else m[key] = id; }
      p[lane] = list.sort(function (a, b) { return a - b; });
      commit({ pattern: p, marks: m });
      if (id !== 'remove' && !props.mute) kitSound(lane, m[key]);
    }
    /* ride/ride bell and snare/cross stick share a staff position: the menu switches a note between them */
    var PAIR = { ride: 'ridebell', ridebell: 'ride', snare: 'xstick', xstick: 'snare' };
    function menuItems(lane, i) {
      if (PAIR[lane] && (doc.pattern[lane] || []).indexOf(i) < 0 && (doc.pattern[PAIR[lane]] || []).indexOf(i) >= 0) lane = PAIR[lane];
      menuLane.current = lane;
      var on = (doc.pattern[lane] || []).indexOf(i) >= 0, mk = on ? doc.marks[lane + ':' + i] : null, items = [];
      if (lane === 'hihat') {
        items.push({ id: 'closed', label: c.mm.closed, glyph: '×', key: 'C', on: on && !mk });
        items.push({ id: 'open', label: c.mm.open, glyph: 'OH', key: 'O', on: mk === 'open' });
      } else items.push({ id: 'normal', label: c.mm.normal, glyph: '●', key: 'N', on: on && !mk });
      items.push({ id: 'accent', label: c.mm.accent, glyph: '>', key: 'A', on: mk === 'accent' });
      if (articFits('ghost', lane)) items.push({ id: 'ghost', label: c.mm.ghost, glyph: 'G', key: 'G', on: mk === 'ghost' });
      if (articFits('flam', lane)) items.push({ id: 'flam', label: c.mm.flam, glyph: 'F', key: 'F', on: mk === 'flam' });
      if (lane === 'ride' || lane === 'ridebell') items.push({ id: 'swap', label: lane === 'ride' ? c.mm.toBell : c.mm.toRide, glyph: lane === 'ride' ? '\u25C6' : '\u00D7', key: 'B' });
      if (lane === 'snare' || lane === 'xstick') items.push({ id: 'swap', label: lane === 'snare' ? c.mm.toXstick : c.mm.toSnare, glyph: lane === 'snare' ? '\u2297' : '\u25CF', key: 'X' });
      if (on) { items.push({ id: 'sep', sep: true }); items.push({ id: 'remove', label: c.mm.remove, glyph: '', key: 'Del', danger: true }); }
      return items;
    }
    function toggleRepeat() {
      var b = Math.floor(cursor[0] / perBar); if (b < 1) return;
      var r = doc.repeats.slice(), at = r.indexOf(b);
      if (at >= 0) r.splice(at, 1); else r.push(b);
      commit({ repeats: r.sort(function (a, b2) { return a - b2; }) });
    }
    var curBar = Math.floor(cursor[0] / perBar);
    var hasNotes = Object.keys(doc.pattern || {}).some(function (l) { return (doc.pattern[l] || []).length; }) || (doc.repeats || []).length > 0;
    var PANEL_NAMES = { grid: c.gridShort, staff: c.staff, kit: c.kit };
    function isHidden(id) { return hiddenP[0].indexOf(id) >= 0; }
    function setHidden(id, on) { var cur = hiddenP[0].filter(function (x) { return x !== id; }); hiddenP[1](on ? cur.concat([id]) : cur); }
    var L = layout[0], slotOf = {};
    clickRef.current = !!L.click;
    var layoutRef = useRef(L); layoutRef.current = L;
    ['a', 'b', 'c'].forEach(function (s) { slotOf[L[s]] = s; });
    function setL(patch) { layout[1](Object.assign({}, layoutRef.current, patch)); }
    /* which sections show decides the layout:
       tri  — all three: slots a | b over c, resizable, everything fits the window (staff and pads turn pages);
       side — drum kit + one other: the other runs down the page in full, the kit stays pinned on the right;
       sp   — staff + pads: the staff runs down, the pads stay pinned on the right showing the current bar (2 bars in 2/4);
       one section alone fills the room (the kit scales to the window). */
    var S = !isHidden('staff'), K = !isHidden('kit'), P = !isHidden('grid');
    var mode = reading[0] ? 'read' : S && K && P ? 'tri' : K && (S !== P) ? 'side' : S && P ? 'sp' : S ? 'staff' : P ? 'pads' : K ? 'kit' : 'none';
    /* a staff that flows down the page (two sections, staff only, Reading mode): keep the playing line in view —
       when the playhead reaches a line whose next line is not fully visible, the page scrolls that line up under the toolbar */
    var followLine = useRef(null);
    useEffect(function () {
      if (head[0] == null || !rootRef.current || mode === 'tri') { followLine.current = null; return; }
      var ph = rootRef.current.querySelector('.tt-editor__staff .st-now, .tt-editor__read .st-now'); if (!ph) return;
      var line = ph.closest('svg'); if (!line || line === followLine.current) return;
      followLine.current = line;
      var sc = rootRef.current.closest('.tt-app__page') || document.scrollingElement; if (!sc) return;
      var headEl = rootRef.current.querySelector('.tt-editor__head'), top = headEl ? headEl.getBoundingClientRect().bottom + 10 : sc.getBoundingClientRect().top + 10;
      var bottom = Math.min(window.innerHeight, sc.getBoundingClientRect().bottom) - 10, r = line.getBoundingClientRect();
      /* look one line ahead: if the next line would not be fully visible, bring the playing line to the top now, so the
         eye never has to wait for the page to catch up */
      var lines = [].slice.call(line.parentNode.querySelectorAll(':scope > svg')), nx = lines[lines.indexOf(line) + 1], nr = nx ? nx.getBoundingClientRect() : null;
      if (r.top < top || r.bottom > bottom || (nr && nr.bottom > bottom)) sc.scrollTo({ top: sc.scrollTop + (r.top - top), behavior: 'smooth' });
    }, [head[0], mode]);
    /* the pads strip (all three shown) scrolls sideways: keep the playhead, or else the cursor, in view */
    useEffect(function () {
      if (mode !== 'tri' || !rootRef.current) return;
      var box = rootRef.current.querySelector('.tt-editor__body.is-tri [data-m="grid"]'); if (!box) return;
      var col = box.querySelector('.tt-grid__count.is-now') || box.querySelector('.tt-grid__count.is-cursor'); if (!col) return;
      var br = box.getBoundingClientRect(), cr = col.getBoundingClientRect(), pad = Math.min(160, br.width * 0.2);
      if (cr.left < br.left + pad || cr.right > br.right - pad) {
        var target = box.scrollLeft + (cr.left - br.left) - (head[0] != null ? pad : br.width / 2);
        box.scrollTo({ left: Math.max(0, target), behavior: head[0] != null ? 'auto' : 'smooth' });
      }
    }, [mode, head[0], cursor[0], doc.bars]);
    useEffect(function () {
      if (mode !== 'tri' || !rootRef.current) return;
      var box = rootRef.current.querySelector('.tt-editor__body.is-tri [data-m="grid"]'); if (!box) return;
      function mark() { box.classList.toggle('is-scrolled', box.scrollLeft > 2); }
      mark(); box.addEventListener('scroll', mark, { passive: true });
      return function () { box.removeEventListener('scroll', mark); };
    }, [mode, doc.bars, L.c, L.a, L.b]);
    var flow = mode === 'tri' || mode === 'side' || mode === 'sp' || mode === 'staff' || mode === 'pads' || mode === 'read';
    var TH = topH[0], SZ = sizes[0];
    var stepW = g.spb === 2 ? 56 : 40, barWst = perBar * stepW + 16;
    function autoBpl(w) { return Math.max(1, Math.min(4, Math.floor((Math.min(w, 1240) / 0.62 - 80) / barWst))); }
    var LANE_W = 132, PADX = 24, CG = 2;
    function cellForW(w, n) { return Math.floor((w - PADX - LANE_W - CG * (n * perBar + n - 1)) / (n * perBar)); }
    function cellForH(hh) { return Math.floor((hh - 16 - 20 - 30 - 4) / LANES.length); }
    function autoN(w) { var best = 1; for (var n = 1; n <= 4; n++) if (cellForW(w, n) >= 24) best = n; return best; }
    function clampN(v) { return Math.max(1, Math.min(doc.bars, v)); }
    var focusBar = playing[0] && head[0] != null ? Math.floor(head[0] / perBar) : curBar;
    /* staff */
    var staffW = (SZ.staff[0] || 800) - 34, bplOpt = L.staffBpl || 'auto';
    /* Auto: if the whole sheet can fit the staff's height, pick the bars-per-line that gives the biggest notes; otherwise go by width (up to 4) */
    function autoBplFit(w, hAvail) {
      var wr = Math.min(w, 1240), best = 0, bestS = 0;
      for (var b = 1; b <= 4; b++) {
        var s = wr / (80 + b * barWst), lines = Math.ceil(doc.bars / b);
        if (s < 0.5) continue;
        if (lines * (182 * s + 8) <= hAvail && s > bestS) { best = b; bestS = s; }
      }
      return best || autoBpl(w);
    }
    var staffHAvail = mode === 'tri' ? (SZ.staff[1] || 400) - 34 : TH - 96;
    /* Auto on a paged staff (all three sections): pick the bars-per-line whose lines fill the section's height best, so little space is left under the last line */
    function autoBplPaged(w, hAvail) {
      var wr = Math.min(w, 1240), best = 0, bestF = -1, bestS = 0;
      for (var b = 1; b <= Math.min(4, doc.bars); b++) {
        var s = wr / (80 + b * barWst); if (s < 0.45) continue;
        var lh = 182 * s + 8, lines = Math.max(1, Math.min(Math.ceil(doc.bars / b), Math.floor((hAvail + 8) / lh)));
        var f = Math.min(1, lines * lh / Math.max(1, hAvail));
        if (f > bestF + 0.04 || (Math.abs(f - bestF) <= 0.04 && s > bestS)) { best = b; bestF = f; bestS = s; }
      }
      return best || autoBpl(w);
    }
    var bpl = clampN(bplOpt === 'auto' ? (mode === 'tri' ? autoBplPaged(staffW, staffHAvail) : autoBplFit(staffW, staffHAvail)) : +bplOpt);
    /* reading mode shows the same bars per line as the staff while editing: the chosen number, or the last Auto result */
    if (mode !== 'read') lastBpl.current = bpl;
    var readBpl = clampN(bplOpt !== 'auto' ? +bplOpt : (lastBpl.current || autoBpl((SZ.staff[0] || SZ.bw || 1200) - 34)));
    var stPer = mode === 'tri' ? bpl * Math.max(1, staffFit[0]) : doc.bars;
    var stFrom = mode === 'tri' ? Math.min(staffStart[0], Math.max(0, doc.bars - 1)) : 0;
    /* pads */
    var padOpt = L.padBars || 'auto', padN, padCell, padCellH = 0, padFrom = 0, padCount = doc.bars, padBpl;
    var PAD_LINE_EXTRA = 38, PAD_LINE_GAP = 28, PAD_MIN = 40, PAD_MAX = 56, padFits = null;
    var spPadsW = 0;
    if (mode === 'sp') {
      /* pinned pads: 1 bar (2 in 2/4); their width is resizable — the pad size follows the width, capped by the height */
      padN = (g.beats === 2 && g.spb === 4) ? Math.min(2, doc.bars) : 1;
      var chS = cellForH(TH - 46), defCell = Math.max(16, Math.min(30, chS));
      var defW = LANE_W + PADX + padN * perBar * defCell + CG * (padN * perBar + padN - 1) + 30;
      var minW = LANE_W + PADX + padN * perBar * 14 + CG * (padN * perBar + padN - 1) + 30;
      spPadsW = Math.round(Math.max(minW, Math.min(Math.max(minW, SZ.bw - 360 - 44), live[0] && live[0].padsW != null ? live[0].padsW : (L.padsW || defW))));
      padCell = Math.max(14, Math.min(40, chS, cellForW(spPadsW - 30, padN)));
      padFrom = Math.min(padStart[0], Math.max(0, doc.bars - 1)); padCount = Math.min(padN, doc.bars - padFrom); padBpl = padN;
    } else {
      var pw = SZ.grid[0] || 1000;
      padN = clampN(padOpt === 'auto' ? autoN(pw) : +padOpt);
      var cw = cellForW(pw, padN);
      if (mode === 'tri') {
        /* the height decides the pad size; then show as many bars (up to 4) as fit at that size */
        var chH = Math.max(14, Math.min(36, cellForH(SZ.grid[1] || 300)));
        /* all three shown: the pads are one long row of every bar, as big as the section's height allows (square, 40–56px,
           smaller only when the height cannot fit 40px), scrolling sideways in their own themed scrollbar */
        var gh1 = SZ.grid[1] || 300;
        var cH1 = Math.floor((gh1 - 12 - PAD_LINE_EXTRA - 14) / LANES.length - CG);
        padN = doc.bars; padBpl = doc.bars; padFrom = 0; padCount = doc.bars; padCellH = 0;
        padCell = Math.max(18, Math.min(PAD_MAX, cH1));
        padFits = null;
      }
      else {
        /* pads flowing down the page: as many bars per line as keep pads at least PAD_MIN wide (a chosen number is a maximum) */
        var fitB = 1; for (var fb = 1; fb <= 4; fb++) if (cellForW(pw, fb) >= PAD_MIN) fitB = fb;
        padBpl = Math.max(1, Math.min(padOpt === 'auto' ? fitB : padN, fitB, doc.bars));
        padCell = Math.max(14, Math.min(PAD_MAX, cellForW(pw, padBpl)));
      }
    }
    var padsW = spPadsW || (LANE_W + PADX + (padN || 1) * perBar * (padCell || 26) + CG * ((padN || 1) * perBar + (padN || 1) - 1) + 30);
    /* pages follow the cursor (or the playhead while playing) */
    useEffect(function () {
      if (mode !== 'tri' && mode !== 'sp') return;
      if (mode === 'tri' && (focusBar < staffStart[0] || focusBar >= staffStart[0] + stPer)) staffStart[1](Math.floor(focusBar / stPer) * stPer);
      if (focusBar < padStart[0] || focusBar >= padStart[0] + padN) padStart[1](Math.floor(focusBar / padN) * padN);
    }, [mode, focusBar, stPer, padN]);
    /* measure after layout: head height, room under it, section boxes, staff lines that fit */
    useLayoutEffect(function () {
      var root = rootRef.current; if (!root) return;
      var sc = root.closest ? root.closest('.tt-app__page') : null;
      function measure() {
        var vh = sc ? sc.clientHeight : window.innerHeight, padB = 0, padT = 0;
        if (sc) { var cs = getComputedStyle(sc); padT = parseFloat(cs.paddingTop) || 0; padB = parseFloat(cs.paddingBottom) || 0; }
        var hd = root.querySelector('.tt-editor__head'), gap = 12;
        var hh = hd ? hd.getBoundingClientRect().height : 0;
        var v = Math.max(300, Math.round(vh - hh - gap - padB));
        topH[1](function (p) { return Math.abs(p - v) > 1 ? v : p; });
        headH[1](function (p) { return Math.abs(p - hh) > 1 ? Math.round(hh) : p; });
        root.style.setProperty('--head-h', Math.round(hh) + 'px');
        var bodyEl = root.querySelector('.tt-editor__body') || root.querySelector('.tt-editor__read');
        var st = Math.round(hh - padT + gap);
        if (bodyEl && sc) { var sr = sc.getBoundingClientRect(), br = bodyEl.getBoundingClientRect(); st = br.top - sr.top + sc.scrollTop - padT; }
        root.style.setProperty('--stick-top', st + 'px');
        if (sc) sc.style.scrollPaddingTop = Math.max(0, st + padT) + 'px';
        var body = root.querySelector('.tt-editor__body'), next = { bw: body ? body.clientWidth : 1200, staff: [0, 0], grid: [0, 0], kit: [0, 0] };
        ['staff', 'grid', 'kit'].forEach(function (id) { var el = root.querySelector('[data-m="' + id + '"]'); if (el) next[id] = [el.clientWidth, el.clientHeight]; });
        sizes[1](function (p) {
          var same = Math.abs(p.bw - next.bw) < 2 && ['staff', 'grid', 'kit'].every(function (id) { return Math.abs(p[id][0] - next[id][0]) < 2 && Math.abs(p[id][1] - next[id][1]) < 2; });
          return same ? p : next;
        });
        var svg = root.querySelector('[data-m="staff"] .tt-staff__svg'), sb = root.querySelector('[data-m="staff"]');
        if (svg && sb) {
          var lh = svg.getBoundingClientRect().height, fit = Math.max(1, Math.floor((sb.clientHeight - 34 + 8) / (lh + 8)));
          staffFit[1](function (p) { return p !== fit ? fit : p; });
        }
      }
      measure();
      var ro = window.ResizeObserver ? new ResizeObserver(measure) : null;
      if (ro) { if (sc) ro.observe(sc); ro.observe(root); }
      window.addEventListener('resize', measure);
      return function () { if (ro) ro.disconnect(); window.removeEventListener('resize', measure); if (sc) sc.style.scrollPaddingTop = ''; };
    }, [mode, reading[0], hiddenP[0].join(','), L.a, L.b, L.c, L.sideW, L.topF, L.staffBpl, L.padBars, L.headHidden, live[0] ? JSON.stringify(live[0]) : '', L.padsW, doc.bars, doc.meter, bpl]);
    /* resizing */
    var defKit = Math.round(Math.max(300, Math.min(620, (typeof window !== 'undefined' ? window.innerWidth : 1440) * 0.3)));
    var sideDefault = mode === 'tri' && L.b !== 'kit' ? Math.round(SZ.bw * 0.42) : defKit;
    var sideW = Math.max(260, Math.min(Math.max(300, SZ.bw - 380), live[0] && live[0].sideW != null ? live[0].sideW : (L.sideW || sideDefault)));
    /* default split leaves the bottom slot room for ten pad rows at ~24px (or a fair share for the staff or kit) */
    var topDefault = L.c === 'grid' ? Math.max(0.3, Math.min(0.62, (TH - 12 - 430) / Math.max(1, TH - 12))) : 0.55;
    var topF = live[0] && live[0].topF != null ? live[0].topF : (L.topF || topDefault);
    /* key: which size the splitter drives — sideW (right column), padsW (pinned pads), topF (row split) */
    function startSplit(kind, e, key) {
      if (e.button != null && e.button !== 0) return;
      e.preventDefault();
      key = key || (kind === 'x' ? 'sideW' : 'topF');
      var sx = e.clientX, sy = e.clientY, w0 = key === 'padsW' ? padsW : sideW, f0 = topF, bw = SZ.bw;
      function mv(ev) {
        var nv = {};
        if (key === 'topF') nv.topF = Math.max(0.25, Math.min(0.8, f0 + (ev.clientY - sy) / Math.max(240, TH)));
        else nv[key] = Math.max(260, Math.min(bw - 380, w0 - (ev.clientX - sx)));
        liveRef.current = nv; live[1](nv);
      }
      function up() {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
        if (liveRef.current) setL(liveRef.current); liveRef.current = null; live[1](null);
      }
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    }
    function splitKey(kind, e, key) {
      key = key || (kind === 'x' ? 'sideW' : 'topF');
      var d = { ArrowLeft: 1, ArrowRight: -1, ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (e.key === 'Home') { e.preventDefault(); var z = {}; z[key] = null; setL(z); return; }
      if (!d) return;
      e.preventDefault(); e.stopPropagation();
      if (kind === 'x' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { var o = {}; o[key] = Math.max(260, Math.min(SZ.bw - 380, (key === 'padsW' ? padsW : sideW) + d * 24)); setL(o); }
      if (kind === 'y' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) setL({ topF: Math.max(0.25, Math.min(0.8, topF + d * 0.04)) });
    }
    function splitter(kind, area, key, st) {
      key = key || (kind === 'x' ? 'sideW' : 'topF');
      return h('div', { key: 'split-' + area, className: cx('tt-split', 'tt-split--' + kind, live[0] && 'is-live'), style: Object.assign({ gridArea: area }, st), role: 'separator', tabIndex: 0, 'aria-orientation': kind === 'x' ? 'vertical' : 'horizontal', 'aria-label': c.resize, title: c.resize,
        onPointerDown: function (e) { startSplit(kind, e, key); }, onKeyDown: function (e) { splitKey(kind, e, key); }, onDoubleClick: function () { var z = {}; z[key] = null; setL(z); } }, h('span', { className: 'tt-split__grip', 'aria-hidden': true }));
    }
    /* drag a card by its grip onto another to swap their slots (all three shown) */
    var cardDrag = useState(null);
    function startCardDrag(id, e) {
      if (e.button != null && e.button !== 0) return;
      e.preventDefault();
      var sx = e.clientX, sy = e.clientY, moved = false, over = null;
      function mv(ev) {
        if (!moved && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 5) return;
        moved = true;
        var el = document.elementFromPoint(ev.clientX, ev.clientY), card = el && el.closest ? el.closest('.tt-editor__card') : null, tid = card ? card.getAttribute('data-sec') : null;
        over = tid && tid !== id ? tid : null;
        if (dropOver[0] !== over) dropOver[1](over);
        cardDrag[1]({ id: id, x: ev.clientX, y: ev.clientY, over: over });
      }
      function done() { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('keydown', esc, true); document.documentElement.classList.remove('tt-dragging'); cardDrag[1](null); dropOver[1](null); }
      function up() { var o = over; done(); if (moved && o) swap(id, o); }
      function esc(ev) { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); done(); } }
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('keydown', esc, true);
      document.documentElement.classList.add('tt-dragging');
    }
    function swap(id1, id2) { if (id1 === id2) return; var s1 = slotOf[id1], s2 = slotOf[id2], n = {}; n[s1] = id2; n[s2] = id1; setL(n); }
    function moveByKey(id, key) { var t = ({ a: { ArrowRight: 'b', ArrowDown: 'c' }, b: { ArrowLeft: 'a', ArrowDown: 'c' }, c: { ArrowUp: 'a' } })[slotOf[id]][key]; if (t) swap(id, L[t]); }
    /* each section folds toward its own edge and leaves a rail there: staff ←, drum kit →, pads ↓ */
    var FOLD = { staff: ['chevron-left', 'chevron-right'], kit: ['chevron-right', 'chevron-left'], grid: ['chevron-down', 'chevron-up'] };
    function panel(id, area, extraHead, content, opt) {
      var tri = mode === 'tri';
      return h('section', {
        key: id, 'data-sec': id, 'data-drop': dropOver[0] === id ? c.dropHere : undefined, className: cx('tt-editor__card', 'tt-editor__' + id, opt && opt.cls, dropOver[0] === id && 'is-drop', cardDrag[0] && cardDrag[0].id === id && 'is-dragged'), style: Object.assign({ gridArea: area }, opt && opt.style), 'aria-label': PANEL_NAMES[id]
      },
        h('div', { className: 'tt-panelhead' },
          tri ? h('button', { type: 'button', className: 'tt-panelhead__grip', 'data-tip': c.moveShort, 'aria-label': c.move + ' · ' + PANEL_NAMES[id],
            onPointerDown: function (e) { startCardDrag(id, e); },
            onKeyDown: function (e) { if (/^Arrow/.test(e.key)) { e.preventDefault(); e.stopPropagation(); moveByKey(id, e.key); } } }, h(Icon, { name: 'grip', size: 16 })) : null,
          h('h2', null, PANEL_NAMES[id]), extraHead,
          h(IconButton, { icon: FOLD[id][0], size: 'sm', className: 'tt-panelhead__toggle', label: c.hide + ' · ' + PANEL_NAMES[id], onClick: function () { setHidden(id, true); } })),
        h('div', { className: 'tt-editor__content', 'data-m': id }, content),
        opt && opt.float ? h('div', { className: 'tt-editor__float' }, opt.float) : null);
    }
    function rail(id, area, cls) {
      return h('button', { key: 'rail-' + id, type: 'button', className: cx('tt-rail', id === 'grid' ? 'tt-rail--h' : 'tt-rail--v', 'tt-rail--' + id, cls), style: area ? { gridArea: area } : undefined, 'aria-label': c.show + ' · ' + PANEL_NAMES[id], onClick: function () { setHidden(id, false); } },
        h(Icon, { name: FOLD[id][1], size: 18 }), h('span', { className: 'tt-rail__label' }, PANEL_NAMES[id]));
    }
    function pager(start, per, set) {
      if (doc.bars <= per) return null;
      var end = Math.min(doc.bars, start + per);
      return h('span', { key: 'pager', className: 'tt-pager' },
        h(IconButton, { icon: 'chevron-left', size: 'sm', label: c.prevBars, disabled: start <= 0, onClick: function () { set(Math.max(0, start - per)); } }),
        h('span', { className: 'tt-pager__lbl' }, (start + 1) + (end > start + 1 ? '–' + end : '') + ' / ' + doc.bars),
        h(IconButton, { icon: 'chevron-right', size: 'sm', label: c.nextBars, disabled: end >= doc.bars, onClick: function () { set(start + per); } }));
    }
    function barsCtl(key, label) {
      var v = String(L[key] || 'auto');
      return h('span', { key: 'ctl-' + key, className: 'tt-barsctl' }, h('span', { className: 'tt-barsctl__lbl' }, label),
        h(SegmentedControl, { size: 'sm', label: label, value: v, onChange: function (x) { var o = {}; o[key] = x === 'auto' ? 'auto' : +x; setL(o); }, options: ['auto', '1', '2', '3', '4'].map(function (o) { var off = key === 'padBars' && mode === 'tri' && padFits && o !== 'auto' && !padFits[+o]; return { value: o, disabled: off, title: off ? c.noRoom : undefined, label: o === 'auto' ? c.auto : o }; }) }));
    }
    function staffEl(o) {
      return h(DrumStaff, { value: doc.pattern, marks: doc.marks, repeats: doc.repeats, beatsPerBar: g.beats, stepsPerBeat: g.spb, bars: doc.bars, meter: doc.meter, playhead: head[0], cursor: reading[0] ? null : cursor[0], stepWidth: stepW,
        barsPerLine: o.bpl, fromBar: o.from, barCount: o.count, editable: !reading[0], onPick: function (step, lane) { toggleAt(lane, step); }, onCursor: function (step) { cursor[1](step); }, onContext: reading[0] ? undefined : openMenu, hoverText: { add: c.hoverAdd, remove: c.hoverRemove } });
    }
    function padsEl(o) {
      return h(DrumPadGrid, { onContext: openMenu, className: 'tt-grid--compact', cell: o.cell, cellH: o.cellH, showKeys: shortcuts && o.cell >= 20, fromBar: o.from, barCount: o.count, barsPerLine: o.bpl, barLabel: c.bar, value: doc.pattern, marks: doc.marks, repeats: doc.repeats, beatsPerBar: g.beats, stepsPerBeat: g.spb, bars: doc.bars, playhead: head[0], cursor: cursor[0], onCursorChange: cursor[1], onEdit: function (p, m) { commit({ pattern: p, marks: m }); } });
    }
    var posLabel = h('span', { key: 'pos', className: 'tt-editor__pos' }, c.bar + ' ' + (curBar + 1) + ' · ' + countLabel(cursor[0] % g.spb, g.spb, Math.floor(cursor[0] / g.spb) % g.beats + 1));
    var legend = h('span', { key: 'lg', className: 'tt-legend', 'aria-label': c.legend }, [['>', 'accent'], ['G', 'ghost'], ['F', 'flam'], ['OH', 'open']].map(function (m) { return h('span', { key: m[1], className: 'tt-legend__item' }, h('kbd', null, m[0]), c.marks[m[1]]); }));
    function staffPanel(area, opt) {
      var paged = mode === 'tri';
      /* pages sit in the section's bottom-right corner, faint until hovered */
      var o2 = Object.assign({}, opt, { float: paged ? pager(stFrom, stPer, staffStart[1]) : null });
      return panel('staff', area, [posLabel, barsCtl('staffBpl', c.perLine)],
        staffEl(paged ? { bpl: bpl, from: stFrom, count: Math.min(stPer, doc.bars - stFrom) } : { bpl: bpl }), o2);
    }
    function padsPanel(area, opt) {
      var strip = mode === 'tri', pinned = mode === 'sp';
      var extra = pinned ? [] : [h('span', { key: 'hint', className: 'tt-panelhead__hint' }, c.ctxHint), legend, strip ? null : barsCtl('padBars', c.perLine)];
      var o2 = Object.assign({}, opt, { float: pinned ? pager(padFrom, padN, padStart[1]) : null });
      return panel('grid', area, extra, padsEl({ cell: padCell, cellH: padCellH || undefined, from: padFrom, count: padCount, bpl: padBpl }), o2);
    }
    function kitPanel(area, opt) {
      var recBtn = reading[0] ? null : h(Button, { key: 'rec', size: 'sm', variant: rec[0] ? 'danger' : 'secondary', icon: rec[0] ? 'stop' : 'record', className: cx('tt-kit__rec', rec[0] && 'is-rec'), 'aria-keyshortcuts': shortcuts ? 'R' : undefined, 'aria-pressed': rec[0], onClick: toggleRec }, rec[0] ? c.recStop : c.rec, shortcuts ? h('kbd', { className: 'tt-seg__key' }, 'R') : null);
      return panel('kit', area, [recBtn, h('span', { key: 'hint', className: cx('tt-panelhead__hint', rec[0] && 'is-rec') }, rec[0] ? c.kitHintRec : c.kitHintIdle)], h(DrumKit, { active: litLanes, activeKey: head[0] == null ? null : head[0], onHit: function (id) { hitKit(id); }, sound: !props.mute, pulse: pulse[0], showKeys: shortcuts }), opt);
    }
    var RAIL = 44, pin = { cls: 'is-pinned', style: { height: TH + 'px' } };
    var bodyKids = [], tpl = null, bottomRail = !P && mode !== 'tri' && mode !== 'read';
    var bottomH = bottomRail ? RAIL + 12 : 0;
    if (mode === 'tri') {
      /* two screens: slots a | b fill the window under the head; slot c is its own screen below (the page snaps between them) */
      var bySlot = { staff: staffPanel, kit: kitPanel, grid: padsPanel };
      tpl = { areas: '"a sx b" "c c c"', cols: 'minmax(0, 1fr) 12px ' + sideW + 'px', rows: TH + 'px ' + TH + 'px' };
      bodyKids = [bySlot[L.a]('a', { cls: 'is-screen' }), splitter('x', 'sx'), bySlot[L.b]('b', { cls: 'is-screen' }), bySlot[L.c]('c', { cls: 'is-screen' })];
    } else if (mode === 'side') {
      tpl = { areas: '"' + (!S ? 'rl ' : '') + 'x sx k"', cols: (!S ? RAIL + 'px ' : '') + 'minmax(0, 1fr) 12px ' + sideW + 'px', rows: 'auto' };
      bodyKids = [!S ? rail('staff', 'rl', 'is-pinned') : null, S ? staffPanel('x', { cls: 'is-flow', style: { minHeight: (TH - bottomH) + 'px' } }) : padsPanel('x', { cls: 'is-flow', style: { minHeight: (TH - bottomH) + 'px' } }), splitter('x', 'sx', null, { height: (TH - bottomH) + 'px' }), kitPanel('k', { cls: 'is-pinned', style: { height: (TH - bottomH) + 'px' } })];
    } else if (mode === 'sp') {
      tpl = { areas: '"x sx p rr"', cols: 'minmax(0, 1fr) 12px ' + Math.round(padsW) + 'px ' + (RAIL + 12) + 'px', rows: 'auto' };
      bodyKids = [staffPanel('x', { cls: 'is-flow', style: { minHeight: TH + 'px' } }), splitter('x', 'sx', 'padsW'), padsPanel('p', pin), rail('kit', 'rr', 'is-pinned')];
    } else if (mode === 'staff') {
      tpl = { areas: '"x rr"', cols: 'minmax(0, 1fr) ' + RAIL + 'px', rows: 'auto' };
      bodyKids = [staffPanel('x', { cls: 'is-flow', style: { minHeight: (TH - bottomH) + 'px' } }), rail('kit', 'rr', 'is-pinned')];
    } else if (mode === 'pads') {
      tpl = { areas: '"rl x rr"', cols: RAIL + 'px minmax(0, 1fr) ' + RAIL + 'px', rows: 'auto' };
      bodyKids = [rail('staff', 'rl', 'is-pinned'), padsPanel('x', { cls: 'is-flow', style: { minHeight: TH + 'px' } }), rail('kit', 'rr', 'is-pinned')];
    } else if (mode === 'kit') {
      tpl = { areas: '"rl k"', cols: RAIL + 'px minmax(0, 1fr)', rows: (TH - bottomH) + 'px' };
      bodyKids = [rail('staff', 'rl'), kitPanel('k')];
    } else if (mode === 'none') {
      tpl = { areas: '"rl m rr"', cols: RAIL + 'px minmax(0, 1fr) ' + RAIL + 'px', rows: (TH - bottomH) + 'px' };
      bodyKids = [rail('staff', 'rl'), h('p', { key: 'm', className: 'tt-editor__allhidden', style: { gridArea: 'm' } }, c.allHidden), rail('kit', 'rr')];
    }
    var pinStyle = { '--pin-h': TH + 'px' };
    var headHidden = !!L.headHidden;
    return h('div', { ref: rootRef, className: cx('tt-editor', reading[0] && 'is-reading', 'is-' + mode, flow && 'is-flow', headHidden && 'is-headless'), style: pinStyle },
      headHidden ? h('div', { className: 'tt-editor__head tt-editor__head--mini' },
        h(Button, { variant: 'ghost', size: 'sm', icon: 'arrow-left', className: 'tt-editor__back tt-editor__miniback', onClick: props.onBack }, c.back),
        h(PlayButton, { size: 40, playing: playing[0], onChange: playing[1], playLabel: c.play, stopLabel: c.stop, className: 'tt-editor__miniplay' }),
        h(IconButton, { icon: 'tostart', variant: 'outline', label: c.fromStart, className: 'tt-editor__fromstart', onClick: playFromStart }),
        h(IconButton, { icon: 'metronome', variant: L.click ? 'accent' : 'outline', label: c.clickTip, className: cx('tt-editor__click', L.click && 'is-on'), 'aria-pressed': !!L.click, onClick: function () { setL({ click: !L.click }); } }),
        h('span', { className: 'tt-editor__minititle', title: doc.title }, doc.title),
        rec[0] ? h(Badge, { tone: 'danger', icon: 'record' }, c.recStop === 'Dừng' ? 'Đang ghi' : 'Recording') : null,
        h('span', { className: 'tt-editor__spacer' }),
        h(Button, { variant: 'accent', size: 'sm', icon: 'chevron-down', className: 'tt-editor__showbar', onClick: function () { setL({ headHidden: false }); } }, c.showBar)) : null,
      /* Toolbar, two rows with one job each.
         Row 1 — the document: Back · title · save state | history (Undo, Redo) · output (Export, Print) | view (Reading mode, Hide).
         Row 2 — playing and editing: transport (Play, Metronome) · tempo · meter | edit (Repeat bar, Clear all, Add bar).
         Every control is 36px tall with 15px labels; groups are separated by hairlines, not by size or colour changes. */
      headHidden ? null : h('div', { className: 'tt-editor__head' },
        h('div', { className: 'tt-editor__bar' },
          h('div', { className: 'tt-editor__left' },
            h(Button, { variant: 'ghost', size: 'sm', icon: 'arrow-left', className: 'tt-editor__back', onClick: props.onBack }, c.back),
            h('input', { className: 'tt-editor__title', 'aria-label': c.name, title: doc.title, value: doc.title, maxLength: 80, onChange: function (e) { commit({ title: e.target.value }); } }),
            save[0] === 'saving' ? h(Badge, { tone: 'neutral', icon: 'clock' }, c.saving) : save[0] === 'error' ? h(Badge, { tone: 'danger', icon: 'alert' }, c.saveErr.split('.')[0]) : h(Badge, { tone: 'accent', icon: 'check' }, c.saved)),
          h('div', { className: 'tt-editor__right' },
            h('div', { className: 'tt-editor__group', role: 'group', 'aria-label': c.undo + ' / ' + c.redo },
              h(IconButton, { icon: 'undo', variant: 'outline', label: c.undo, shortcut: shortcuts ? KEY_UNDO : undefined, disabled: !hist[0].past.length, onClick: undo }),
              h(IconButton, { icon: 'redo', variant: 'outline', label: c.redo, shortcut: shortcuts ? KEY_REDO : undefined, disabled: !hist[0].future.length, onClick: redo })),
            h('span', { className: 'tt-editor__sep', 'aria-hidden': true }),
            h(Button, { variant: 'secondary', size: 'sm', icon: 'download', onClick: function () { exportSheet(doc); } }, c.exp),
            h(Button, { variant: 'secondary', size: 'sm', icon: 'printer', onClick: function () { try { window.print(); } catch (e) { /* print unavailable */ } } }, c.print),
            h('span', { className: 'tt-editor__sep', 'aria-hidden': true }),
            h(Switch, { label: c.reading, checked: reading[0], onChange: reading[1] }),
            h(IconButton, { icon: 'chevron-up', variant: 'accent', label: c.hideBar, className: 'tt-editor__hidebar', onClick: function () { setL({ headHidden: true }); } }))),
        h('div', { className: 'tt-editor__tools' },
          h('div', { className: 'tt-editor__group tt-editor__transport' },
            h(PlayButton, { size: 40, playing: playing[0], onChange: playing[1], playLabel: c.play, stopLabel: c.stop, shortcut: shortcuts ? 'Space' : undefined }),
            h(IconButton, { icon: 'tostart', variant: 'outline', label: c.fromStart, className: 'tt-editor__fromstart', shortcut: shortcuts ? '⇧Space' : undefined, onClick: playFromStart }),
            h(IconButton, { icon: 'metronome', variant: L.click ? 'accent' : 'outline', label: c.clickTip, className: cx('tt-editor__click', L.click && 'is-on'), 'aria-pressed': !!L.click, shortcut: shortcuts ? 'M' : undefined, onClick: function () { setL({ click: !L.click }); } })),
          h('span', { className: 'tt-editor__sep', 'aria-hidden': true }),
          h('div', { className: 'tt-editor__tempo' },
            h(IconButton, Object.assign({ icon: 'minus', variant: 'outline', label: c.slower, disabled: doc.bpm <= BPM_MIN }, tempoPress(-1))),
            h('output', { className: 'tt-editor__bpm', 'aria-label': c.tempo }, doc.bpm, h('small', null, ' BPM')),
            h(IconButton, Object.assign({ icon: 'plus', variant: 'outline', label: c.faster, disabled: doc.bpm >= BPM_MAX }, tempoPress(1)))),
          h(SegmentedControl, { label: c.meter, value: doc.meter, onChange: function (v) { commit({ meter: v }); cursor[1](0); }, options: ['2/4', '3/4', '4/4', '6/8'].map(function (m) { return { value: m, label: m }; }) }),
          reading[0] ? null : h('span', { className: 'tt-editor__spacer', 'aria-hidden': true }),
          reading[0] ? null : h('div', { className: 'tt-editor__group tt-editor__edit' },
            h(Button, { variant: doc.repeats.indexOf(curBar) >= 0 ? 'primary' : 'secondary', size: 'sm', icon: 'repeat', disabled: curBar < 1, 'aria-pressed': doc.repeats.indexOf(curBar) >= 0, onClick: toggleRepeat }, c.repeat),
            h(Button, { variant: 'danger', size: 'sm', icon: 'trash', className: 'tt-editor__clear', disabled: !hasNotes, onClick: function () { confirmClear[1](true); } }, c.clear),
            h(Button, { variant: 'accent', size: 'sm', icon: 'plus', className: 'tt-editor__addbar', onClick: function () { commit({ bars: doc.bars + 1 }); } }, c.addBar)))),
      reading[0]
        ? h('div', { className: 'tt-editor__read', 'data-m': 'staff' }, staffEl({ bpl: readBpl }))
        : h('div', { className: cx('tt-editor__body', 'is-' + mode, live[0] && 'is-resizing'), style: { gridTemplateAreas: tpl.areas, gridTemplateColumns: tpl.cols, gridTemplateRows: tpl.rows } }, bodyKids),
      bottomRail ? h('div', { className: 'tt-editor__bottomrail' }, rail('grid')) : null,
      menu[0] ? h(NoteMenu, { key: menu[0].lane + menu[0].step + ':' + menu[0].x + ',' + menu[0].y, x: menu[0].x, y: menu[0].y,
        title: (LANES.filter(function (l) { return l.id === menu[0].lane; })[0] || {}).label + ' · ' + c.bar + ' ' + (Math.floor(menu[0].step / perBar) + 1) + ' · ' + countLabel(menu[0].step % g.spb, g.spb, Math.floor(menu[0].step / g.spb) % g.beats + 1),
        items: menuItems(menu[0].lane, menu[0].step), onClose: function () { menu[1](null); },
        onPick: function (id) { applyMark(menu[0].lane, menu[0].step, id); menu[1](null); } }) : null,
      cardDrag[0] ? toBody(h('div', { className: cx('tt-dragchip', cardDrag[0].over && 'is-over', cardDrag[0].x > window.innerWidth - 320 && 'is-left', cardDrag[0].y > window.innerHeight - 70 && 'is-up'), 'aria-hidden': true, style: { left: cardDrag[0].x + 'px', top: cardDrag[0].y + 'px' } },
        h('span', { className: 'tt-dragchip__dot' }), h('span', { className: 'tt-dragchip__body' }, h(Icon, { name: 'grip', size: 16 }), h('strong', null, PANEL_NAMES[cardDrag[0].id]),
          h('span', null, cardDrag[0].over ? '⇄ ' + PANEL_NAMES[cardDrag[0].over] : c.dragHint)))) : null,
      sToast[0] ? toBody(h('div', { key: sToast[0].n, className: cx('tt-savetoast', !sToast[0].ok && 'is-error'), role: 'status', 'aria-live': 'polite' },
        h(Icon, { name: sToast[0].ok ? 'check' : 'alert', size: 16 }), sToast[0].ok ? c.savedToast : c.saveErr)) : null,
      h(Dialog, { open: confirmClear[0], tone: 'danger', title: c.clearTitle, confirmLabel: c.clear, confirmIcon: 'trash', cancelLabel: c.cancel, onCancel: function () { confirmClear[1](false); }, onConfirm: function () { commit({ pattern: {}, marks: {}, repeats: [] }); cursor[1](0); confirmClear[1](false); } }, h('div', { className: 'tt-dialog__lines' }, c.clearLines.map(function (ln, k) { return h('p', { key: k }, typeof ln === 'string' ? ln : [ln[0], h('kbd', { key: 'k', className: 'tt-nowrap' }, ln[1]), ln[2]]); })))
    );
  }

  var api = {
    Wordmark: Wordmark, Icon: Icon, Button: Button, IconButton: IconButton, setDrumSamples: setDrumSamples, drumSamplesLoaded: drumSamplesLoaded, setDrumListener: setDrumListener, NavBar: NavBar, AppShell: AppShell, Tour: Tour, TOUR_STEPS: TOUR_STEPS, AppFooter: AppFooter, PageHeader: PageHeader, CursorTrail: CursorTrail, THEMES: THEMES, SegmentedControl: SegmentedControl, Switch: Switch,
    Badge: Badge, TextField: TextField, Dialog: Dialog, Toast: Toast, KeyHint: KeyHint, ShortcutBar: ShortcutBar,
    PlayButton: PlayButton, BeatIndicator: BeatIndicator, MetronomeArt: MetronomeArt, Metronome: Metronome, SheetCard: SheetCard, SheetLibrary: SheetLibrary,
    DrumPadGrid: DrumPadGrid, DrumStaff: DrumStaff, DrumKit: DrumKit, SheetEditor: SheetEditor,
    LANES: LANES, KIT: KIT, detectLang: detectLang, sheetToJson: sheetToJson, sheetFromJson: sheetFromJson
  };
  window.TapTap = Object.assign(window.TapTap || {}, api);
})();
