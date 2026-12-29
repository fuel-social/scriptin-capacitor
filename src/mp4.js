// scriptin Machine: /mp4, the scene as a typing video for phones (1080 x 1920, 30 frames a second, H.264, no sound).
// Built on its own into mp4.js (npm run build) and loaded by the editor on the first /mp4, like jsPDF for /pdf.
// The editor hands over the scene as elements (see mp4Scene in editor.js) and the colours and font of the script's
// mode; everything here is drawn on a canvas and encoded in this browser (WebCodecs through Mediabunny). Nothing
// leaves the browser.
//
// The scene is typed from the top: one character after the other, a little faster or slower each time, with a pause
// after a sentence and between elements, never twice in the same rhythm (but always equally long); sluglines, cues
// and transitions go faster. The text wraps for the phone, not for the page. The view scrolls up so the line being
// typed stays above TikTok's caption. An open cue at the end (a cue without dialogue as the last element) is typed
// too, and the cursor waits below it: the line someone else writes.
import {Output, Mp4OutputFormat, BufferTarget, CanvasSource, canEncodeVideo, QUALITY_HIGH} from 'mediabunny';

// ---- Look and timing: everything that can be adjusted ----
export var LOOK = {
  W: 1080, H: 1920, FPS: 30,
  SIZE: 46,               // font size in px (the editor's 21 px, scaled for the phone)
  // row height in px by element: S slugline, A action, D dialogue, P parenthetical, C cue, H shot, T transition
  LINES: {S:52, A:52, D:52, P:52, C:52, H:52, T:52},
  BAND: 54,              // height of every coloured band (slugline bar, cue box, shot and transition blocks) and the cursor: the same everywhere, centred on its row (it may reach past a 52 px row)
  X: 162,                 // left edge of the text
  // width of the text column. With its bars (12 px on each side) the column is 780 px wide and stands in the middle:
  // 150 px stay free on each side, for TikTok's buttons on the right and for tall phones that cut the sides off
  // (Substack fills the height and loses about 100 px on each side)
  TEXT_W: 756,
  CURSOR_W: 4,            // width of the cursor
  TOP: 260,               // first row (below TikTok's top bar)
  MAX_Y: 1240,            // the row being typed stays above this line (TikTok's caption sits below it)
  GAP: 52,               // space between two elements (a whole row)
  GAP_SCENE: 78,          // space before a slugline or a shot that follows other text (one and a half rows)
  SCROLL: 0.14,           // how quickly the view follows (share of the distance per frame)
  CPS: 32.5,              // characters per second in action and dialogue
  FAST: 1.8,              // sluglines, cues, shots and transitions are typed this much faster
  JITTER: 0.4,            // each character takes between 1 - JITTER and 1 + JITTER of its time
  DRIFT: 0.2,             // the typing speed drifts from word to word between 1 - DRIFT and 1 + DRIFT of CPS
  VARY: 0.3,              // every pause lasts between 1 - VARY and 1 + VARY of its length
  PAUSE_SENTENCE: 0.28,   // after . ? ! (seconds)
  PAUSE_COMMA: 0.096,     // after , ; : and a dash
  PAUSE_ELEMENT: 0.36,    // before the next element
  PAUSE_CUE: 0.2,         // between a cue and its dialogue
  // Pauses inside a sentence (action, dialogue, parentheticals; in sluglines, shots and transitions LIGHT of them, no
  // stop to think and no Shift for their capitals; cues stay fluent). The keys are those of a German Mac keyboard
  PAUSE_WORD: 0.048,      // before every word but the first of an element
  LONG_WORD: 8,           // a word of this many characters or more ...
  PAUSE_LONG: 0.064,      // ... waits this much longer before it
  PAUSE_SHIFT: 0.064,     // before a character typed with Shift: capitals and ! " $ % & / ( ) = ? * ' ; : _ > §
  PAUSE_ALT: 0.12,        // before a character typed with Alt (Option): [ ] { } | @ ~ \ \u2013 \u2014 \u2026 \u201e \u201c \u201d \u201a \u2018 \u2019 \u00ab \u00bb \u20ac
  THINK: 0.03,            // share of words before which the writer stops to think ...
  THINK_MIN: 0.24, THINK_MAX: 0.48, // ... for this long (seconds)
  LIGHT: 0.5,             // share of every pause in sluglines, shots and transitions
  START: 0.8,             // empty page with the cursor before the first letter
  HOLD_OPEN: 6.0,         // the cursor below an open cue stays this long at the end
  HOLD_END: 6.0           // without an open cue, the cursor after the last line stays this long
};

// ---- Layout: rows of characters, each with its emphasis ----
// An element is {k, segs:[{t, u, i}]}: k is S slugline, A action, H shot, T transition, C cue, D dialogue,
// P parenthetical (as /fuel sends them); u underlined, i italic
function chars(segs){
  var out = [];
  segs.forEach(function(g){ for (var k = 0; k < g.t.length; k++) out.push({c:g.t.charAt(k), u:!!g.u, i:!!g.i}); });
  return out;
}
// Wraps at spaces, cols characters a row; a word longer than a row is cut. The space at a break is dropped
function wrap(cs, cols){
  var rows = [], at = 0;
  while (at < cs.length){
    while (at < cs.length && cs[at].c === ' ' && rows.length) at++;
    if (at >= cs.length) break;
    if (cs.length - at <= cols){ rows.push(cs.slice(at)); break; }
    var cut = -1;
    for (var k = at + cols; k > at; k--){ if (cs[k] && cs[k].c === ' '){ cut = k; break; } }
    if (cut < 0) cut = at + cols;
    rows.push(cs.slice(at, cut));
    at = cut;
  }
  return rows.length ? rows : [[]];
}
// scene: {els, open}; open is true when the last element is a cue nobody has answered yet
export function layout(scene, cols){
  var rows = [], y = 0, prev = null;
  scene.els.forEach(function(el){
    // a cue's dialogue and parentheticals follow it without a gap; every other element after a gap
    var tight = prev && (el.k === 'D' || el.k === 'P') && (prev === 'C' || prev === 'D' || prev === 'P');
    if (prev && (el.k === 'S' || el.k === 'H')) y += LOOK.GAP_SCENE;
    else if (prev && !tight) y += LOOK.GAP;
    var h = LOOK.LINES[el.k] || LOOK.LINES.A;
    wrap(chars(el.segs), cols).forEach(function(cs, j){
      rows.push({k:el.k, cs:cs, y:y, h:h, first:j === 0});
      y += h;
    });
    prev = el.k;
  });
  // below an open cue: the empty dialogue row where the cursor waits
  if (scene.open) rows.push({k:'D', cs:[], y:y, h:LOOK.LINES.D, first:true, open:true});
  return rows;
}

// ---- Timeline: when each character appears ----
function rng(seed){
  var a = seed >>> 0;
  return function(){ a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Events [row, n, t]: from time t on, row shows its first n characters and the cursor stands after them.
// The rhythm is organic: the speed drifts from word to word, each character and each pause lasts a little more or less
// than its length (LOOK.JITTER, DRIFT, VARY); words, capitals and special characters cost a little extra (PAUSE_WORD,
// PAUSE_SHIFT, PAUSE_ALT), and now and then the writer stops to think (THINK). Then every step is scaled so the typing takes exactly as long as it would
// at the plain lengths: the video of a scene is always equally long, but each export (a new seed) has its own rhythm.
// The same seed gives the same rhythm (for tests)
var SHIFT = /[!"$%&\/()=?*';:_>\u00a7]/, ALT = /[\[\]{}|@~\\\u2013\u2014\u2026\u201e\u201c\u201d\u201a\u2018\u2019\u00ab\u00bb\u20ac]/;
// What a character costs before it appears beyond its own time: a modifier key (Alt before Shift)
function keyPause(c){
  if (ALT.test(c)) return LOOK.PAUSE_ALT;
  if (SHIFT.test(c) || (c !== c.toLowerCase() && c === c.toUpperCase())) return LOOK.PAUSE_SHIFT;
  return 0;
}
function steps(rows, r){
  // pause: what the last character asks for (after a sentence or a comma), added to the next step, also across rows
  var L = LOOK, out = [], last = null, sp = 1, pause = 0;
  function vary(x){ return r ? x * (1 - L.VARY + 2 * L.VARY * r()) : x; }
  rows.forEach(function(w, i){
    out.push([i, 0, pause + (i > 0 && w.first ? vary((last === 'C' && (w.k === 'D' || w.k === 'P')) ? L.PAUSE_CUE : L.PAUSE_ELEMENT) : 0)]);
    pause = 0;
    var fast = w.k === 'S' || w.k === 'C' || w.k === 'H' || w.k === 'T', cps = L.CPS * (fast ? L.FAST : 1);
    w.cs.forEach(function(c, n){
      var start = c.c !== ' ' && (n === 0 || w.cs[n - 1].c === ' ');
      // a new word: the speed takes a small step, kept within 1 +- DRIFT
      if (r && start) sp = Math.min(1 + L.DRIFT, Math.max(1 - L.DRIFT, sp + (r() - 0.5) * L.DRIFT));
      // sluglines, shots and transitions: the same pauses, lighter (their capitals are typed with Caps Lock)
      var light = w.k === 'S' || w.k === 'H' || w.k === 'T', f = light ? L.LIGHT : 1;
      if (w.k !== 'C'){
        if (start && (n > 0 || !w.first)){
          // between words: a short gap, longer before a long word, now and then a stop to think (without a seed: its
          // average, so the scaled video stays as long as the plain one)
          var len = 0;
          while (n + len < w.cs.length && w.cs[n + len].c !== ' ') len++;
          pause += vary(f * (L.PAUSE_WORD + (len >= L.LONG_WORD ? L.PAUSE_LONG : 0)));
          if (!light) pause += r ? (r() < L.THINK ? L.THINK_MIN + (L.THINK_MAX - L.THINK_MIN) * r() : 0) : L.THINK * (L.THINK_MIN + L.THINK_MAX) / 2;
        }
        // a modifier key: the hand moves before the character comes
        var kp = light && /[A-Z\u00c0-\u00de]/.test(c.c) ? 0 : keyPause(c.c);
        if (kp) pause += vary(f * kp);
      }
      var dt = (1 / cps) * (r ? (1 - L.JITTER + 2 * L.JITTER * r()) / sp : 1);
      out.push([i, n + 1, pause + dt]);
      pause = 0;
      if (w.k !== 'C'){
        if (/[.?!]/.test(c.c) && !(w.cs[n + 1] && /[.?!]/.test(w.cs[n + 1].c))) pause = vary(f * L.PAUSE_SENTENCE);
        else if (/[,;:\u2013\u2014]/.test(c.c)) pause = vary(f * L.PAUSE_COMMA);
      }
    });
    last = w.k;
  });
  return out;
}
export function timeline(rows, seed){
  var plain = steps(rows, null), lively = steps(rows, rng(seed === undefined ? (Math.random() * 4294967296) >>> 0 : seed));
  var sum = function(a){ return a.reduce(function(t, x){ return t + x[2]; }, 0); };
  var typing = sum(plain), k = typing / (sum(lively) || 1), t = LOOK.START, ev = [];
  lively.forEach(function(x){ t += x[2] * k; ev.push([x[0], x[1], t]); });
  var typed = LOOK.START + typing, open = rows.length && rows[rows.length - 1].open;
  return {ev:ev, typed:typed, end:typed + (open ? LOOK.HOLD_OPEN : LOOK.HOLD_END)};
}

// ---- Drawing ----
function fontOf(fam, italic){ return (italic ? 'italic ' : '') + LOOK.SIZE + 'px ' + fam; }
function drawFrame(ctx, st, rows, row, n, scroll, cursorOn){
  var L = LOOK, C = st.colors, cw = st.cw, band = L.BAND, cpad = 0;
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, L.W, L.H);
  var cx = L.X, cy = L.TOP;
  for (var i = 0; i <= row && i < rows.length; i++){
    var w = rows[i], cs = i < row ? w.cs : w.cs.slice(0, n), top = L.TOP + w.y - scroll, pad = (w.h - band) / 2;
    var x0 = w.k === 'T' ? L.X + L.TEXT_W - w.cs.length * cw : L.X;
    // Bands: the slugline and shot bars over the whole column, the cue and transition boxes behind their text.
    // A bar over several rows is one rectangle, drawn with its first row (also when that row has scrolled away) down to
    // the last row typed so far: two rectangles meeting edge to edge would leave a hairline between the rows
    if ((w.k === 'S' || w.k === 'H') && w.first){
      var last = i;
      while (last + 1 <= row && last + 1 < rows.length && !rows[last + 1].first && rows[last + 1].k === w.k) last++;
      var bot = L.TOP + rows[last].y - scroll + (rows[last].h - band) / 2 + band;
      if (bot >= 0 && top + pad <= L.H){ ctx.fillStyle = w.k === 'S' ? C.fg : C.frame; ctx.fillRect(L.X - 12, top + pad, L.TEXT_W + 24, bot - top - pad); }
    }
    if (top + w.h >= 0 && top <= L.H){
      if ((w.k === 'C' || w.k === 'T') && cs.length){ ctx.fillStyle = C.frame; ctx.fillRect(x0 - 8, top + pad, cs.length * cw + 16, band); }
      var ink = w.k === 'S' ? C.bg : (w.k === 'C' || w.k === 'T' || w.k === 'P') ? C.inactive : C.fg;
      ctx.fillStyle = ink; ctx.textBaseline = 'alphabetic';
      for (var k = 0; k < cs.length;){
        var j = k, s = '';
        while (j < cs.length && cs[j].i === cs[k].i && cs[j].u === cs[k].u){ s += cs[j].c; j++; }
        ctx.font = fontOf(st.family, cs[k].i);
        // a monospace face: every character on its own grid cell, so italic and plain never drift apart
        for (var q = 0; q < s.length; q++) ctx.fillText(s.charAt(q), x0 + (k + q) * cw, top + Math.round(w.h / 2 + st.cap / 2));
        if (cs[k].u) ctx.fillRect(x0 + k * cw, top + Math.round(w.h / 2 + st.cap / 2) + st.under, (j - k) * cw, Math.max(2, L.SIZE * 0.05));
        k = j;
      }
    }
    cx = x0 + cs.length * cw; cy = top; cpad = pad;
  }
  if (cursorOn){ ctx.fillStyle = C.blue; ctx.fillRect(Math.round(cx), cy + cpad, L.CURSOR_W, band); }
}

// ---- Encoding ----
// The best H.264 profile this browser encodes at 1080 x 1920; null when it cannot
export function supported(){
  if (typeof VideoEncoder === 'undefined') return Promise.resolve(false);
  return canEncodeVideo('avc', {width:LOOK.W, height:LOOK.H}).catch(function(){ return false; });
}
// opts: {colors:{bg, fg, frame, inactive, blue}, family (CSS font-family), progress(share 0..1), seed (a number for
// the same rhythm every time; without one each video has its own)}. Resolves with an MP4 Blob
export async function render(scene, opts){
  var L = LOOK, family = opts.family || 'monospace';
  if (!(await supported())) throw new Error('mp4: this browser cannot encode H.264 video');
  if (document.fonts && document.fonts.load){
    try { await Promise.all([document.fonts.load(fontOf(family, false), 'Aa'), document.fonts.load(fontOf(family, true), 'Aa')]); } catch (e){}
  }
  var canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(L.W, L.H) : Object.assign(document.createElement('canvas'), {width:L.W, height:L.H});
  var ctx = canvas.getContext('2d');
  ctx.font = fontOf(family, false);
  var cw = ctx.measureText('M').width, cols = Math.max(10, Math.floor(L.TEXT_W / cw));
  // Capitals sit in the middle of their band (sluglines and cues are in capitals): the baseline is half the height of
  // a capital below the band's middle, read from the font itself
  var cap = ctx.measureText('H').actualBoundingBoxAscent || L.SIZE * 0.7;
  var st = {colors:opts.colors, family:family, cw:cw, cap:cap, under:Math.max(3, Math.round(L.SIZE * 0.12))};
  var rows = layout(scene, cols), tl = timeline(rows, opts.seed);
  var frames = Math.ceil(tl.end * L.FPS);

  var target = new BufferTarget();
  var output = new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}), target:target});
  var source = new CanvasSource(canvas, {codec:'avc', bitrate:QUALITY_HIGH, keyFrameInterval:2});
  output.addVideoTrack(source, {frameRate:L.FPS});
  await output.start();

  var ei = 0, row = 0, n = 0, scroll = 0;
  for (var f = 0; f < frames; f++){
    var t = f / L.FPS;
    while (ei < tl.ev.length && tl.ev[ei][2] <= t){ row = tl.ev[ei][0]; n = tl.ev[ei][1]; ei++; }
    var goal = Math.max(0, L.TOP + rows[row].y + rows[row].h - L.MAX_Y);
    scroll = f === 0 ? goal : scroll + (goal - scroll) * L.SCROLL;
    // the cursor never blinks, as in the editor. Drawn on whole pixels: a half pixel blurs the text and the band edges
    drawFrame(ctx, st, rows, row, n, Math.round(scroll), true);
    await source.add(t, 1 / L.FPS);
    if (opts.progress && f % 15 === 0){ opts.progress(f / frames); await new Promise(function(r){ setTimeout(r, 0); }); }
  }
  await output.finalize();
  if (opts.progress) opts.progress(1);
  return new Blob([target.buffer], {type:'video/mp4'});
}

if (typeof window !== 'undefined') window.SM_MP4 = {render:render, supported:supported, layout:layout, timeline:timeline, LOOK:LOOK};
