// scriptin Machine editor (Capacitor). Colors come from window.SM_THEME, set in the Bubble element htmlCapacitor.
// Built with esbuild into capacitor.js (npm run build); the editor is CodeMirror 6 behind a CodeMirror 5 style layer
// (src/cm6compat.js), so only the lines in and near the window are drawn.
import {createEditor, Pass, cmpPos, changeEnd} from './cm6compat.js';
import {readFdx, writeFdx} from './fdx.js';
var CodeMirror = {Pass: Pass, cmpPos: cmpPos, changeEnd: changeEnd};
(function(){
  var T = window.SM_THEME || {};
  // Folder this file was loaded from (the same commit on jsDelivr): the PDF export loads jsPDF and Courier Prime from there
  var SELF = (function(){
    var c = document.currentScript, src = c && c.src;
    if (!src && document.querySelectorAll){ var all = document.querySelectorAll('script[src*="scriptin-capacitor"]'); src = all.length ? all[all.length - 1].src : ''; }
    return (src || '').replace(/[^\/]*$/, '');
  })();
  // Printed line lengths in characters (Cole & Haag, 10 cpi)
  var W_ACTION = 55, W_DIALOG = 35, W_PAREN = 19;
  // A cue wraps after 38 characters, as in Final Draft (a longer name or extension goes on in the next line)
  var W_CUE = 38;
  // A transition wraps after 16 characters, as in Final Draft, each line flush right
  var W_TRANS = 16;
  // A language whose own transitions (the list for .t) are longer gets its longest one as the width: ABBLENDE ZU SCHWARZ. 20
  function transW(L){ return Math.max(W_TRANS, Math.max.apply(null, ((L || LANGS[0]).trans || []).map(function(t){ return t.length; }))); }
  var PAD = 32; // 16px left + 16px right inside each line
  // Tab ring for empty elements: slug INT, slug EXT, action, dialogue, action
  var RING = ['.i ', '.e ', '', ',,', ''];
  var ORIGIN = '+smtab';
  var FIND_MS = 800, FIND_PX = 32;
  var SHOT = /^\.s(\s|$)/i;
  // Transition: .t at the start of a paragraph, right aligned at the page edge; not part of the Tab ring
  var TRANS = /^\.t(\s|$)/i;
  // Act lines (rare, so spelled out): .act_new ACT ONE and .act_end END OF ACT ONE, Final Draft's New Act and End of Act.
  // In the editor the command stands on a slugline bar and the title follows in capitals; printed centred, underlined and
  // in capitals, as long as a slugline, with two empty lines before it like a slugline; a new act begins a new page. Typing .act gives .act_new,
  // Up/Down switch between the two
  var ACT = /^\.act_(new|end)(?=\s|$)/i, ACT_CMD = 8;
  // the command's bar reaches this far (px) beyond its last letter, into the space before the title
  var ACT_PAD = 6;
  // Note: paragraph starting with //, belongs to the element above it; blue, hidden and shown with Cmd+Option+6 (Ctrl+Shift+6).
  // An AI paragraph (an answer to @ai, see AI_PARA) is a note too: never printed, hidden with the notes, a Note in /fdx
  var NOTE = /^(?:\/\/|\/ai (?:notes|versions|proof)(?: ·[^\/]*)?\/)/i;
  // @ai (see the scriptin @ai protocol): two fixed commands, @AI NOTES and @AI PROOF, each alone in a paragraph of its own
  // like every other command and element, anywhere below the title page, always about the whole script. Enter sends the
  // script to the relay (AI_URL, a Cloudflare Worker that checks the host code's reads in Bubble and asks Claude); the
  // answer streams into an AI paragraph where the command stood: its label (/AI NOTES · 17 credits left/), an en dash on
  // a line of its own, the answer, all in blue like every note. It never changes the script by itself
  var AI_URL = 'https://ai.fuel.social/';
  // written in capitals like their labels, read in any case
  var AI_CMDS = ['NOTES', 'PROOF'];
  var AI_CMD = /^@ai (notes|proof)\s*$/i;
  // a command line, also one of the earlier commands (@ai versions, and those with ↑): never printed, exported or shared
  var AI_LINE = /^@ai (?:notes|versions|proof)(?: ↑)?\s*$/i;
  // an AI paragraph's label (group 1: the command), and a label with nothing after it yet (the answer is on its way);
  // written in capitals, read in any case. After the command come the credits left, in the script's language (Language:
  // on the title page), like INT./EXT. in print. Earlier answers stay notes: /AI VERSIONS/, and labels that say what
  // they were about (/AI NOTES · ↑ ANNA · 2 credits left/)
  var AI_PARA = /^\/ai (notes|versions|proof)(?: ·[^\/]*)?\/\s*/i, AI_WAIT = /^\/ai (?:notes|versions|proof)(?: ·[^\/]*)?\/\s*$/i;
  var AI_WORDS = {
    en:{left:['{n} credit left', '{n} credits left'], none:'no credits left'},
    de:{left:['noch {n} Credit', 'noch {n} Credits'], none:'keine Credits mehr'},
    it:{left:['ancora {n} credito', 'ancora {n} crediti'], none:'crediti esauriti'}
  };
  function aiWords(code){ return AI_WORDS[code] || AI_WORDS.en; }
  // a label that says no credits are left waits for nothing (no dots)
  var AI_NONE = new RegExp('· (' + Object.keys(AI_WORDS).map(function(k){ return AI_WORDS[k].none; }).join('|') + ')\\/\\s*$', 'i');
  function aiLabel(cmd, left, code){
    var W = aiWords(code), n = left === undefined || left === null ? '' : left === 0 ? W.none : W.left[left === 1 ? 0 : 1].replace('{n}', String(left));
    return '/AI ' + cmd.toUpperCase() + (n ? ' · ' + n : '') + '/';
  }
  // The classes of line s in a note whose first line is hs (isHead: s is that first line; more: the paragraph goes on
  // below s; dlg: the note belongs to a dialogue block). An AI paragraph is a note with sm-t-ai; a label with nothing
  // after it and nothing below it is still waiting for its answer. Earlier versions of a line of dialogue are as wide as
  // dialogue (a parenthetical as a parenthetical), everything else as wide as action
  function noteClass(hs, s, isHead, more, dlg){
    if (!AI_PARA.test(hs)) return 'sm-t-act sm-t-note';
    if (isHead) return 'sm-t-act sm-t-note sm-t-ai' + (!more && AI_WAIT.test(hs) && !AI_NONE.test(hs) ? ' sm-ai-wait' : '');
    return (dlg && AI_VERSIONS.test(hs) ? (/^\s*\(/.test(s) ? 'sm-t-par' : 'sm-t-dlg') : 'sm-t-act') + ' sm-t-note sm-t-ai';
  }
  var AI_VERSIONS = /^\/ai versions\b/i;
  // The chapters of NOTES, in the three languages of a script: each begins with its name in capitals and a colon and
  // stands on its own, an en dash on a line of its own between them (and above the first one, see aiText). Only these
  // names begin a chapter, so a quoted ANNA: does not. Marks around a name (**VOICE:**) and lines of dashes go
  var AI_CHAPTERS = ['SUBTEXT', 'CHARACTERS', 'TENSION', 'VOICE', 'ECHOES', 'READY FOR FUEL.SOCIAL',
    'FIGUREN', 'SPANNUNG', 'SPRACHE', 'ANKLÄNGE', 'BEREIT FÜR FUEL.SOCIAL',
    'SOTTOTESTO', 'PERSONAGGI', 'TENSIONE', 'VOCE', 'ECHI', 'PRONTA PER FUEL.SOCIAL'];
  var AI_CHAPTER = new RegExp('^[#*_\\s]*(' + AI_CHAPTERS.map(function(c){ return c.replace(/\./g, '\\.'); }).join('|') + ')[*_]*:[*_]*\\s*');
  function aiChapters(t){
    var out = [];
    t.split('\n').forEach(function(l){
      if (/^\s*[-–—*_=]+\s*$/.test(l)) return;
      // a name alone on its line: its text begins on the next one
      if (out.length && /^[^a-z]+: $/.test(out[out.length - 1]) && !AI_CHAPTER.test(l)){ out[out.length - 1] += l; return; }
      var m = AI_CHAPTER.exec(l);
      if (m){ if (out.length) out.push('–'); l = m[1] + ': ' + l.slice(m[0].length); }
      out.push(l);
    });
    return out.join('\n').replace(/\s+$/, '');
  }
  // The findings of a proof, one per line: each on its own, an en dash on a line of its own between them (and above the
  // first one, see aiText); numbers or dashes in front of them and lines of dashes go
  function aiFindings(t){
    return t.split('\n').map(function(l){ return l.trim().replace(/^(?:\d+[.)]|[-–—•*])\s+/, ''); })
      .filter(function(l){ return l && !/^(?:[-–—•*_=]+|\d+[.)]?)$/.test(l); }).join('\n–\n');
  }
  // The answer as it goes into the AI paragraph: no empty lines (they would end the paragraph), no space at either end
  function aiClean(raw){ return raw.replace(/^\s+/, '').replace(/[ \t]*\n\s*/g, '\n').replace(/[ \t]{2,}/g, ' ').replace(/\s+$/, ''); }
  // An answer cut off at the length limit loses its unfinished last sentence
  function aiWhole(s){ var m = /^[\s\S]*[.!?…]["'”’)\]]*(?=\s|$)/.exec(s); return m ? m[0] : s; }
  // A note holds at most this many characters after its // (line breaks not counted)
  var NOTE_MAX = 400;
  // Title page: a block that starts with --- on the very first line and ends with the next ---; everything between the
  // two is title page, everything after the closing --- is script. One line per command: a line that starts with a word
  // and a colon (Title:, Author:) is a command, a line without one continues the command above (a second address line).
  // colorBlue, no space in the pagination, hidden until Cmd+Option+9 (Ctrl+Shift+9)
  var FENCE = /^---\s*$/, CMD = /^[A-Za-zÀ-ÿ][\wÀ-ÿ ]*:/;
  // Script settings on the title page. Language names the headings and commands of the title page in that language, and
  // (for the export, still to come) how .i .e .ie .ei are printed; English and A4 by default.
  // Of the paragraphs that are nothing else (no slugline, cue, dialogue, note ...) those that are action: the frame line
  // on the left runs beside them in colorForeground (sm-l-act). Not a cue with its dialogue on the same line, and not a
  // command on its way, alone in its paragraph (hs: the paragraph's first line, alone: it is the only one), so that the
  // line does not flash up while .i, /pdf or @AI is being typed
  var ON_ITS_WAY = /^(?:\.(?:[iest]|ie|ei|ac?|act\S*)?|\/[a-z0-9]*|\/fuel\s.*|@(?:a|ai|ai\s.*)?)\s*$/i;
  function isAction(hs, alone){ return !/^,[^,]*,/.test(hs) && !(alone && ON_ITS_WAY.test(hs)); }
  // Up/Down on an active Page size, Language, Autocomplete, Typing or Mode line steps through the values
  var LANGS = [
    {name:'English', code:'en', head:{title:'TITLE PAGE', settings:'SETTINGS'}, cmd:{title:'Title', author:'Author', size:'Page size', lang:'Language', auto:'Autocomplete', typing:'Typing', mode:'Mode'}, modes:['Day', 'Night'], autos:['On', 'Off'], typings:['Standard', 'Typewriter'], slug:{I:'INT.', E:'EXT.', IE:'I/E.', EI:'I/E.'}, credit:'Written by', more:'(MORE)',
     time:['DAY', 'NIGHT', 'MORNING', 'AFTERNOON', 'EVENING', 'DAWN', 'DUSK', 'MAGIC HOUR', 'CONTINUOUS', 'LATER', 'MOMENTS LATER', 'SAME', 'SAME TIME', 'THE NEXT DAY'], ext:['V.O.', 'O.S.', 'O.C.', "CONT'D"],
     trans:['CUT TO:', 'FADE IN:', 'FADE OUT.', 'FADE TO:', 'DISSOLVE TO:', 'BACK TO:', 'MATCH CUT TO:', 'JUMP CUT TO:', 'FADE TO BLACK.', 'SMASH CUT TO:', 'CUT TO BLACK.', 'TIME CUT:']},
    {name:'Deutsch', code:'de', head:{title:'TITELSEITE', settings:'EINSTELLUNGEN'}, cmd:{title:'Titel', author:'Autor:in', size:'Seitenformat', lang:'Sprache', auto:'Autovervollständigung', typing:'Tippen', mode:'Modus'}, modes:['Tag', 'Nacht'], autos:['Ein', 'Aus'], typings:['Standard', 'Schreibmaschine'], slug:{I:'INNEN.', E:'AUSSEN.', IE:'INNEN/AUSSEN.', EI:'INNEN/AUSSEN.'}, credit:'Drehbuch von', more:'(MEHR)',
     time:['TAG', 'NACHT', 'MORGEN', 'NACHMITTAG', 'ABEND', 'MORGENDÄMMERUNG', 'ABENDDÄMMERUNG', 'MAGIC HOUR', 'CONTINUOUS', 'SPÄTER', 'MOMENTE SPÄTER', 'GLEICH', 'GLEICHE ZEIT', 'AM NÄCHSTEN TAG'], ext:['OFF', 'OFF', 'OFF', 'WEITER'],
     trans:['SCHNITT AUF:', 'AUFBLENDE:', 'ABBLENDE.', 'BLENDE AUF:', 'ÜBERBLENDE AUF:', 'ZURÜCK ZU:', 'MATCH CUT AUF:', 'JUMP CUT AUF:', 'ABBLENDE ZU SCHWARZ.', 'SMASH CUT AUF:', 'SCHNITT ZU SCHWARZ.', 'ZEITSCHNITT:']},
    {name:'Italiano', code:'it', head:{title:'FRONTESPIZIO', settings:'IMPOSTAZIONI'}, cmd:{title:'Titolo', author:'Autore', size:'Formato', lang:'Lingua', auto:'Autocompletamento', typing:'Digitazione', mode:'Modalità'}, modes:['Giorno', 'Notte'], autos:['Attivo', 'Disattivo'], typings:['Standard', 'Macchina da scrivere'], slug:{I:'INT.', E:'EST.', IE:'INT./EST.', EI:'INT./EST.'}, credit:'Sceneggiatura di', more:'(CONTINUA)',
     time:['GIORNO', 'NOTTE', 'MATTINA', 'POMERIGGIO', 'SERA', 'ALBA', 'TRAMONTO', 'ORA MAGICA', 'CONTINUO', 'PIÙ TARDI', 'POCO DOPO', 'STESSO', 'STESSO MOMENTO', 'IL GIORNO DOPO'], ext:['V.O.', 'F.C.', 'F.C.', 'SEGUE'],
     trans:['STACCO SU:', 'DISSOLVENZA IN APERTURA:', 'DISSOLVENZA IN CHIUSURA.', 'DISSOLVENZA SU:', 'DISSOLVENZA INCROCIATA:', 'RITORNO A:', 'MATCH CUT SU:', 'JUMP CUT SU:', 'DISSOLVENZA AL NERO.', 'STACCO NETTO SU:', 'STACCO AL NERO.', 'STACCO TEMPORALE:']}
  ];
  var SIZES = ['A4', 'US Letter'];
  // Cue extensions: LANGS[].ext in the same order as English V.O., O.S., O.C., CONT'D (a language may use one word for
  // several, OFF in German); Up/Down cycle each word once, the last entry is also the printed (CONT'D)
  LANGS.forEach(function(L){ L.extList = L.ext.filter(function(x, i){ return L.ext.indexOf(x) === i; }); L.cont = '(' + L.ext[3] + ')'; });
  function extIndex(t){
    var u = t.trim().replace(/\s+/g, ' ').toUpperCase();
    for (var l = 0; l < LANGS.length; l++){ var i = LANGS[l].ext.indexOf(u); if (i >= 0) return i; }
    return -1;
  }
  var CONT_ANY = new RegExp('\\((' + LANGS.map(function(L){ return L.ext[3].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')\\)', 'i');
  // The headings of the title page begin with an arrow and a space (→ TITLE PAGE, → SETTINGS). Until 29 November 2026
  // they began with // (//TITLE PAGE): that form is still read and renamed (see headOf and preLabels)
  var HEAD = '\u2192 ';
  function preTemplate(L){
    return '---\n\n' + HEAD + L.head.title + '\n' + L.cmd.title + ': \n' + L.cmd.author + ': \n\n' + preSettings(L, 'A4') + '\n\n---';
  }
  function preSettings(L, size){ return HEAD + L.head.settings + '\n' + L.cmd.size + ': ' + size + '\n' + L.cmd.lang + ': ' + L.name + '\n' + L.cmd.auto + ': ' + L.autos[0] + '\n' + L.cmd.typing + ': ' + L.typings[0] + '\n' + L.cmd.mode + ': ' + L.modes[0]; }
  // Mode of this script: 0 day, 1 night (colours of OptS_theme_ui light and dark); the value in any language, Day by default
  var THEMES = ['light', 'dark'];
  function modeOf(v){
    var b = bare(v || '');
    for (var l = 0; l < LANGS.length; l++){ for (var i = 0; i < 2; i++){ if (b === bare(LANGS[l].modes[i])) return i; } }
    return b === 'dark' ? 1 : 0;
  }
  // Autocomplete of this script: 0 on, 1 off (names, slugline locations and times of day; transitions are not affected);
  // the value in any language, on by default
  function autoOf(v){
    var b = bare(v || '');
    for (var l = 0; l < LANGS.length; l++){ if (b === bare(LANGS[l].autos[1])) return 1; }
    return b === 'off' ? 1 : 0;
  }
  // Typing of this script: 0 standard, 1 typewriter (the line being typed stays at the middle of the window and the
  // text moves up, see the typewriter in cm6compat); the value in any language, standard by default
  function typingOf(v){
    var b = bare(v || '');
    for (var l = 0; l < LANGS.length; l++){ if (b === bare(LANGS[l].typings[1])) return 1; }
    return b === 'typewriter' ? 1 : 0;
  }
  function bare(v){ return v.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  // Language from a typed value: its own name or its two letter code, accents and case do not matter; null if unknown
  function langOf(v){
    var b = bare(v || '');
    for (var i = 0; i < LANGS.length; i++){ if (b === bare(LANGS[i].name) || b === LANGS[i].code) return LANGS[i]; }
    var hit = b ? LANGS.filter(function(L){ return bare(L.name).indexOf(b) === 0; }) : [];
    return hit.length === 1 ? hit[0] : null;
  }
  function sizeOf(v){ return /letter/i.test(v || '') ? 'US Letter' : 'A4'; }
  // Command on a title page line in any language: {key, label (as written, colon excluded), value}; the longest label
  // wins, so Autor:in: is read as Autor:in and not as Autor
  var CMD_LABELS = [];
  LANGS.forEach(function(L){ Object.keys(L.cmd).forEach(function(k){ CMD_LABELS.push({key:k, label:L.cmd[k]}); }); });
  CMD_LABELS.sort(function(a, b){ return b.label.length - a.label.length; });
  function cmdOf(s){
    for (var i = 0; i < CMD_LABELS.length; i++){
      var c = CMD_LABELS[i], n = c.label.length;
      if (s.length > n && s.charAt(n) === ':' && s.slice(0, n).toLowerCase() === c.label.toLowerCase()) return {key:c.key, label:s.slice(0, n), value:s.slice(n + 1)};
    }
    return null;
  }
  // A heading of the title page in any language: 'title' or 'settings', or null
  function headOf(s){
    var m = s.match(/^(?:\u2192|\/\/)\s*(.*?)\s*$/);
    if (!m) return null;
    for (var i = 0; i < LANGS.length; i++){
      for (var k in LANGS[i].head){ if (bare(LANGS[i].head[k]) === bare(m[1])) return k; }
    }
    // earlier names are still read (and renamed)
    if (['skripteinstellungen', 'script settings'].indexOf(bare(m[1])) >= 0) return 'settings';
    return null;
  }
  // Value of a setting ('size' or 'lang') on the title page; te is the line of the closing ---
  function preValue(get, te, key){
    for (var k = 1; k < te; k++){ var c = cmdOf(get(k)); if (c && c.key === key) return c.value.trim(); }
    return null;
  }
  // Line of the closing ---, or -1 when the script has no title page; get(i) returns line i
  function titleEnd(get, n){
    if (!n || !FENCE.test(get(0))) return -1;
    for (var k = 1; k < n; k++) if (FENCE.test(get(k))) return k;
    return -1;
  }
  // Page break: a line of only === (as in Fountain). Section to share: === with the section title after it, the first
  // one opens the section, the next one with the same title closes it. Both take no space in the pagination
  var BREAK = /^={3,}\s*$/, SECTION = /^===\s+\S/;
  function isMark(s){ return BREAK.test(s) || SECTION.test(s); }
  // Transitions: each language's list (LANGS[].trans) in the same order, so the same place means the same transition
  function normTrans(t){ return t.trim().replace(/\s+/g, ' ').toUpperCase(); }
  function transIndex(t){
    var u = normTrans(t);
    for (var l = 0; l < LANGS.length; l++){ var i = LANGS[l].trans.map(normTrans).indexOf(u); if (i >= 0) return i; }
    return -1;
  }
  // Time of day in a slugline; slugline completion ends with it and offers only times already used in this script
  // (LANGS[].time, the same order in every language); every language's words are recognised in every script
  function timeIndex(w){
    var u = w.trim().replace(/\s+/g, ' ').toUpperCase();
    for (var l = 0; l < LANGS.length; l++){ var i = LANGS[l].time.indexOf(u); if (i >= 0) return i; }
    return -1;
  }
  // Separator between slugline segments: a hyphen (or en/em dash) with a space on at least one side, so TWENTY-ONE stays one word
  var SLUG_SEP = /\s+[-–—]+\s*|[-–—]+\s+/g;
  // The script is kept in this browser's localStorage (no sync between browsers or devices)
  var STORE_KEY = 'scriptin.capacitor.text', SAVE_MS = 400;
  // The script is also kept in Bubble (DB Script), encrypted in this browser before it leaves:
  // the address ends in #<token>.<key>; the token names the record, the key stays in the URL fragment,
  // which browsers never send to a server, so the database only ever holds ciphertext
  var HASH = /^#([a-z0-9]{32})\.([A-Za-z0-9_-]{43})$/, SYNC_MS = 2000, LOAD_WAIT_MS = 15000, PEND_PREFIX = 'scriptin.capacitor.pending.';
  // The NOTES a script has been given (see makeSync), so the AI does not give the same one twice: in Bubble in the
  // script's field Notes, encrypted like the text, and in this browser. At most NOTES_CHARS characters, the oldest go first
  var NOTES_KEY = 'scriptin.capacitor.notes', NOTES_CHARS = 40000;
  function notesRead(k){
    try { var a = JSON.parse(window.localStorage.getItem(k) || '[]'); return notesTidy(a); } catch (e){ return []; }
  }
  // valid entries {at, text} only, each once, in the order they were given, within NOTES_CHARS
  function notesTidy(a){
    var seen = {}, n = 0;
    a = (Array.isArray(a) ? a : []).filter(function(x){
      if (!x || typeof x.text !== 'string' || !x.text) return false;
      var k = (Number(x.at) || 0) + '|' + x.text;
      return seen[k] ? false : (seen[k] = true);
    }).map(function(x){ return {at:Number(x.at) || 0, text:x.text}; }).sort(function(x, y){ return x.at - y.at; });
    for (var i = a.length - 1; i >= 0; i--){ n += a[i].text.length; if (n > NOTES_CHARS) return a.slice(i + 1); }
    return a;
  }
  // /fuel: the last save may take this long before publishing; without an answer from Bubble after FUEL_WAIT_MS in all,
  // nothing is locked and Enter tries again
  var FUEL_SAVE_MS = 15000, FUEL_WAIT_MS = 20000;
  // /fuel needs an access link (the writer's word for it; the link a host sends to followers is the invitation). Its
  // host code comes once with the address (?code=...) and is kept in this browser, together
  // with a random id of this browser (the device). Both go to Bubble (bubble_fn_hostCode('<code>|<device>'): j2bHostCode
  // on the page scriptin runs host-code-check, which notes the device for the code) and Bubble answers
  // window.smHostCode('yes'|'no'). The server checks the code again when it publishes (publish-on-fuel), so the copy
  // in this browser opens nothing by itself. HOST_MAIL is where a code is asked for
  var HOST_CODE_KEY = 'scriptin.capacitor.hostCode', HOST_DEVICE_KEY = 'scriptin.capacitor.hostDevice', HOST_OK_KEY = 'scriptin.capacitor.hostOk';
  // The AI credits (Bubble: AI_Reads) the code has left, as Bubble gave them with its yes or the relay after an answer ('<code>|<n>')
  var HOST_READS_KEY = 'scriptin.capacitor.hostReads';
  var HOST_CODE = /[?&]code=([A-Za-z0-9]{6,40})(?:&|$)/, HOST_STORED = /^[A-Za-z0-9]{6,40}$/, HOST_DEVICE = /^[a-f0-9]{32}$/;
  var HOST_MAIL = 'info@fuel.social', HOST_MAIL_SUBJECT = 'Access link request';
  // the code in the address wins over the one kept in this browser (a new invitation replaces the old one)
  function hostCodeFrom(search, stored){
    var m = HOST_CODE.exec(search || '');
    return m ? m[1] : HOST_STORED.test(stored || '') ? stored : '';
  }
  function hostDeviceNew(){
    var a = new Uint8Array(16), s = '';
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(a);
    else for (var i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
    for (var j = 0; j < a.length; j++) s += (a[j] < 16 ? '0' : '') + a[j].toString(16);
    return s;
  }
  function isBlank(s){ return s.trim() === ''; }
  function alpha(a, b){ return a.localeCompare(b, undefined, {sensitivity:'base'}); }
  // colorBlue of the other theme in OptS_theme_ui, used for the cursor on shot blocks
  function altBlue(){
    try {
      var v = window.app.option_sets._theme_ui.values, cur = (T.blue || '#009ECE').toUpperCase(), out = '';
      Object.keys(v).forEach(function(k){ var b = v[k].colorblue || ''; if (!out && b && b.toUpperCase() !== cur) out = b; });
      return out;
    } catch (e){ return ''; }
  }
  // Colours of one theme of OptS_theme_ui ('light' or 'dark'), or null
  function themeColors(name){
    try {
      var v = window.app.option_sets._theme_ui.values, out = null;
      Object.keys(v).forEach(function(k){ if (!out && v[k].db_value === name) out = v[k]; });
      return out && out.colorbackground ? out : null;
    } catch (e){ return null; }
  }
  // colorRed of the current theme (the one whose colorBlue is in use), when htmlCapacitor does not pass it
  function themeRed(){
    try {
      var v = window.app.option_sets._theme_ui.values, cur = (T.blue || '').toUpperCase(), out = '';
      Object.keys(v).forEach(function(k){ if (!out && v[k].colorred && (v[k].colorblue || '').toUpperCase() === cur) out = v[k].colorred; });
      return out;
    } catch (e){ return ''; }
  }
  // colorMagenta of the current theme (the one whose colorBlue is in use): everything that comes from @ai
  function themeMagenta(){
    try {
      var v = window.app.option_sets._theme_ui.values, cur = (T.blue || '').toUpperCase(), out = '';
      Object.keys(v).forEach(function(k){ if (!out && v[k].colormagenta && (v[k].colorblue || '').toUpperCase() === cur) out = v[k].colormagenta; });
      return out;
    } catch (e){ return ''; }
  }
  // colorType of the current theme (the one whose colorBlue is in use)
  function themeType(){
    try {
      var v = window.app.option_sets._theme_ui.values, cur = (T.blue || '#009ECE').toUpperCase(), out = '';
      Object.keys(v).forEach(function(k){ if (!out && v[k].colortype && (v[k].colorblue || '').toUpperCase() === cur) out = v[k].colortype; });
      return out;
    } catch (e){ return ''; }
  }
  // colorBlue of the night theme (the one with the darker colorBackground): the bars behind title page values
  function nightBlue(){
    try {
      var v = window.app.option_sets._theme_ui.values, best = null, lum = 2;
      Object.keys(v).forEach(function(k){
        var b = (v[k].colorbackground || '').replace('#', ''), n = parseInt(b, 16);
        if (b.length !== 6 || isNaN(n)) return;
        var l = ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 255000;
        if (l < lum && v[k].colorblue){ lum = l; best = v[k].colorblue; }
      });
      return best || '';
    } catch (e){ return ''; }
  }
  // How many characters longer the printed slugline word (INT., INNEN., I/E. ... in the script's language) is than
  // what is typed (.i .e .ie .ei); the slugline's first line is that much shorter, so the editor wraps it as printed
  function slugDelta(s, L){
    var m = s.match(/^\.(IE|EI|I|E)(\s|$)/i);
    if (!m) return -1;
    return (L || LANGS[0]).slug[m[1].toUpperCase()].length - m[1].length - 1;
  }
  // Language set on the title page of these lines, English when there is none
  function langIn(get, te){ return langOf(preValue(get, te, 'lang') || '') || LANGS[0]; }
  // ---- Reformat (Cmd+Option+Enter, Ctrl+Shift+Enter on Windows): capitals, single spaces, one empty line between elements ----
  function normLine(s){ return s.replace(/[ \t ]+/g, ' ').trim(); }
  function splitParens(l){
    var res = [], re = /\(([^()]*)\)/g, last = 0, mm;
    while ((mm = re.exec(l))){
      var before = l.slice(last, mm.index).trim();
      if (before) res.push(before);
      res.push('(' + mm[1].trim() + ')');
      last = re.lastIndex;
    }
    var after = l.slice(last).trim();
    if (after) res.push(after);
    return res.length ? res : [l];
  }
  // Empty cues (,, or ,(V.O.),) get a name on Reformat: the character who spoke before the one who spoke last, never the
  // one who spoke last, across scene boundaries; with only one character so far that one, with none the cue stays empty.
  // Returns the text and where names went in (offsets in the old text), so the cursor can stay in place
  function fillCues(text){
    var lines = text.split('\n'), te = titleEnd(function(k){ return lines[k]; }, lines.length), said = [], ins = [], off = 0;
    for (var i = 0; i < lines.length; i++){
      var l = lines[i], para = i > te && (i === 0 || lines[i - 1].trim() === '' || i - 1 === te), m;
      if (para && (m = l.match(/^,([^,]*),/))){
        var raw = m[1], o = raw.indexOf('('), name = (o < 0 ? raw : raw.slice(0, o)).trim().toUpperCase();
        if (name) said.push(name);
        else if (said.length){
          var last = said[said.length - 1], pick = last;
          for (var k = said.length - 2; k >= 0; k--){ if (said[k] !== last){ pick = said[k]; break; } }
          var add = pick + (o >= 0 ? ' ' : '');
          ins.push({at:off + 1 + (o >= 0 ? raw.length - raw.replace(/^\s+/, '').length : 0), text:add});
          lines[i] = ',' + (o >= 0 ? add + raw.replace(/^\s+/, '') : add) + l.slice(1 + raw.length);
          said.push(pick);
        }
      }
      off += l.length + 1;
    }
    return {text:lines.join('\n'), ins:ins};
  }
  function reformatText(text){
    var paras = [], cur = [], src = text.split('\n'), te = titleEnd(function(k){ return src[k]; }, src.length);
    src.map(normLine).forEach(function(l, k){
      if (l === ''){ if (cur.length){ paras.push(cur); cur = []; } }
      else cur.push(l);
      // the closing --- of the title page ends a paragraph, so the script below it is set off by an empty line
      if (k === te && cur.length){ paras.push(cur); cur = []; }
    });
    if (cur.length) paras.push(cur);
    // Slugline separators all become an en dash with one space on each side (HAUS – ZIMMER); a hyphen inside a word
    // (METRO-STATION) is no separator and stays
    var isSlugPara = function(p){ return /^\.(IE|EI|I|E)(\s|$)/i.test(p[0]); };
    var dash = '\u2013';
    return paras.map(function(p){
      var h = p[0], m;
      if (isSlugPara(p)){
        return p.map(function(l, i){
          l = l.toUpperCase().replace(new RegExp(SLUG_SEP.source, 'g'), ' ' + dash + ' ').trim();
          if (i === 0) l = l.replace(/^\.(IE|EI|I|E)\s*/, function(_, x){ return '.' + x.toLowerCase() + ' '; }).trim();
          return l;
        }).join('\n');
      }
      if (ACT.test(h)){
        // Act line: .act_new ACT ONE, the command stays lowercase, the title goes to capitals
        return p.map(function(l, i){
          if (i === 0){ var c = l.match(ACT)[0].toLowerCase(); return (c + ' ' + l.slice(c.length).toUpperCase().trim()).trim(); }
          return l.toUpperCase();
        }).join('\n');
      }
      if (SHOT.test(h)){
        // Shot: .s CLOSE ON THE LETTER, the .s stays lowercase, the description goes to capitals
        return p.map(function(l, i){
          if (i === 0) return ('.s ' + l.replace(/^\.s\s*/i, '').toUpperCase()).trim();
          return l.toUpperCase();
        }).join('\n');
      }
      if ((m = h.match(/^,([^,]*),(.*)$/))){
        // Cue: ,NAME (EXT), with the extension inside the commas
        var raw = m[1], o = raw.indexOf('('), ext = '', body = [];
        var name = (o < 0 ? raw : raw.slice(0, o)).trim().toUpperCase();
        if (o >= 0){
          var cl = raw.indexOf(')', o);
          ext = raw.slice(o + 1, cl < 0 ? raw.length : cl).trim().toUpperCase();
          if (cl >= 0 && raw.slice(cl + 1).trim()) body.push(raw.slice(cl + 1).trim());
        }
        if (m[2].trim() !== '') body.push(m[2].trim());
        var lines = [',' + name + (ext ? ' (' + ext + ')' : '') + ','];
        body.concat(p.slice(1)).forEach(function(l){ splitParens(l).forEach(function(x){ lines.push(x); }); });
        return lines.join('\n');
      }
      if (TRANS.test(h)){
        // Transition: .t CUT TO:, the .t stays lowercase
        return p.map(function(l, i){
          if (i === 0) return ('.t ' + l.replace(/^\.t\s*/i, '').toUpperCase()).trim();
          return l.toUpperCase();
        }).join('\n');
      }
      return p.join('\n');
    }).join('\n\n');
  }
  // ---- Pagination (reading script): where each printed page begins, as editor positions ----
  // The printed layout is built from the elements, not from the writer's own blank lines; notes (//) take no space.
  // Rules from the scriptin:flux documentation (Cole/Haag component): sluglines and shots never stand alone at the
  // bottom of a page; action breaks at the end of a sentence (or after ... or --); dialogue breaks at the end of a
  // sentence with (MORE) below and the cue with (CONT'D) on the next page, never right after a parenthetical;
  // a cue never stays alone at the bottom. Reading script: no (CONTINUED), page numbers from page 2.
  // Page size: DIN A4 (297 mm = 11.69 in), 1 inch top and bottom margin, 6 lines per inch (12 pt Courier) = 58 lines.
  // A4 is 210 mm wide: with 1.5 in left and 1 in right margin there is room for 57 characters, so the 55 character
  // line lengths stay as they are.
  var MAX_PAGES = 3;
  var PAGE_LINES = 58, SPACE_SLUG = 2, SPACE_OTHER = 1;
  // US Letter (11 in) by the same rule: 1 inch top and bottom, 6 lines per inch = 54 lines; the line lengths stay
  var LETTER_LINES = 54, A4_LINES = PAGE_LINES;
  var SENT_END = /(\.\.\.|--|[.!?]["'”’)\]]*)(?=\s+\S)/g, SENT_TAIL = /(\.\.\.|--|[.!?]["'”’)\]]*)\s*$/;
  // ---- Emphasis, as in Fountain: _underlined_, *italic*, both as _*underlined and italic*_ (or *_..._*) ----
  // A marker opens before a non-space (not inside a word) and closes after one, on the same line; \_ and \* stay plain, ** is not italic.
  // The markers stay in the text and look like any other character in the editor, where lines wrap as usual; they are
  // never printed and never count for the printed lines, so the page numbers (anchored at the first character of each
  // printed page) stand where the print really begins a page, now and then a row earlier than the editor's wrapping
  // inside a word (snake_case, 2*3) a marker is a plain character
  var WORDCH = /[0-9A-Za-z\u00C0-\u024F]/;
  // A text without its emphasis markers (_POLIZEI_ is POLIZEI): completion compares and offers names without them
  function noMarks(s){
    if (s.indexOf('_') < 0 && s.indexOf('*') < 0) return s;
    var mk = emphOf(s).mk, out = '';
    for (var k = 0; k < s.length; k++) if (!mk[k]) out += s.charAt(k);
    return out;
  }
  // Markers typed at the start of a word stay in front of the completion: _p completes to _POLIZEIWACHE
  function leadMarks(t){ return (t.match(/^[_*]+/) || [''])[0]; }
  function emphOf(s){
    var n = s.length, mk = [], u = [], it = [], pr = [];
    function pairs(c, arr){
      var open = -1;
      for (var k = 0; k < n; k++){
        if (s.charAt(k) !== c || mk[k] || (k > 0 && s.charAt(k - 1) === '\\')) continue;
        if (c === '*' && (s.charAt(k + 1) === '*' || (k > 0 && s.charAt(k - 1) === '*' && !mk[k - 1]))) continue;
        if (open < 0){ if (k + 1 < n && !/\s/.test(s.charAt(k + 1)) && s.charAt(k + 1) !== c && !WORDCH.test(s.charAt(k - 1))) open = k; }
        else if (!/\s/.test(s.charAt(k - 1)) && !WORDCH.test(s.charAt(k + 1))){ mk[open] = 'o'; mk[k] = 'c'; pr[open] = k; pr[k] = open; for (var j = open + 1; j < k; j++) arr[j] = true; open = -1; }
      }
    }
    if (s.indexOf('_') >= 0) pairs('_', u);
    if (s.indexOf('*') >= 0) pairs('*', it);
    return {mk:mk, u:u, i:it, pr:pr};
  }
  // Start offsets of the printed lines of s, wrapped word by word at width characters (emphasis markers take no width).
  // The same lines are wrapped again and again when the pages are counted after each change, so results are kept
  // (keyed by width and text; the store is emptied when it grows large)
  var wrapMemo = {}, wrapCount = 0;
  function wrapStarts(s, width){
    var m = wrapMemo[width] || (wrapMemo[width] = new Map()), hit = m.get(s);
    if (hit) return hit;
    if (++wrapCount > 60000){ wrapMemo = {}; wrapCount = 0; m = wrapMemo[width] = new Map(); }
    var r = wrapStartsRaw(s, width);
    m.set(s, r);
    return r;
  }
  function wrapStartsRaw(s, width){
    var out = [], len = -1, re = /\S+/g, m, mk = emphOf(s).mk;
    while ((m = re.exec(s))){
      var w = m[0].length, at = m.index;
      for (var q = at; q < at + m[0].length; q++) if (mk[q]) w--;
      if (len >= 0 && len + 1 + w <= width){ len += 1 + w; continue; }
      while (w > width){ out.push(at); at += width; w -= width; }
      out.push(at); len = w;
    }
    return out.length ? out : [0];
  }
  function runLines(runs){ var n = 0; for (var i = 0; i < runs.length; i++) n += wrapStarts(runs[i].s, runs[i].w).length; return n; }
  function piece(s, ln, ch, w, par){
    var lead = s.length - s.replace(/^\s+/, '').length;
    return {s:s.trim(), line:ln, ch:ch + lead, w:w, par:!!par};
  }
  // A dialogue line, split like Reformat does: every parenthetical on its own printed line
  function dialogPieces(s, ln, ch, out){
    if (/^\s*\(/.test(s) && s.indexOf(')') < 0){ out.push(piece(s, ln, ch, W_PAREN, true)); return; }
    var re = /\(([^()]*)\)?/g, last = 0, m;
    while ((m = re.exec(s))){
      if (s.slice(last, m.index).trim()) out.push(piece(s.slice(last, m.index), ln, ch + last, W_DIALOG));
      out.push(piece(m[0], ln, ch + m.index, W_PAREN, true));
      last = re.lastIndex;
    }
    if (s.slice(last).trim()) out.push(piece(s.slice(last), ln, ch + last, W_DIALOG));
  }
  function pageElements(text){
    var lines = text.split('\n'), get = function(k){ return lines[k]; }, te = titleEnd(get, lines.length);
    var it = elemReader(get, lines.length, te, langIn(get, te), te + 1), els = [], el;
    while ((el = it())) els.push(el);
    return els;
  }
  // The printed elements one after the other, read from line `from` on (the first line after the title page, or the
  // first line of a paragraph); get(k) returns line k of n. Returns a function that gives the next element, or null
  function elemReader(get, n, te, L, from){
    var i = from, brk = false, speaker = null;
    return function(){
    while (i < n){
      var li = get(i);
      if (li.trim() === ''){ i++; continue; }
      if (isMark(li)){ if (BREAK.test(li)) brk = true; i++; continue; }
      var s0 = i, ps = [];
      while (i < n && get(i).trim() !== '' && !isMark(get(i))) ps.push(get(i++));
      var h = ps[0], el = {pos:{line:s0, ch:0}, space:SPACE_OTHER, keep:false, split:false, cue:false, brk:false, runs:[], kind:'act'}, d, m;
      // notes are never printed, and neither is an export command (or an @ai command) alone in its paragraph, typed out or on its way
      // (/, /p, /pd, /pdf ...): they take no room, so the page limit never keeps one from being written
      if (NOTE.test(h) || (ps.length === 1 && (CMD_TYPING.test(h) || FUEL_ANY.test(h) || AI_LINE.test(h)))) continue;
      el.brk = brk; brk = false;
      if ((d = slugDelta(h, L)) >= 0){
        speaker = null;
        el.keep = true; el.space = SPACE_SLUG; el.kind = 'slug'; el.slug = L.slug[h.match(/^\.(IE|EI|I|E)/i)[1].toUpperCase()];
        ps.forEach(function(l, k){ el.runs.push(piece(l, s0 + k, 0, k ? W_ACTION : W_ACTION - d)); });
      } else if (ACT.test(h)){
        // An act line: printed like a slugline (two empty lines before it, as long), centred; New Act keeps with what follows
        speaker = null;
        el.kind = 'actl'; el.space = SPACE_SLUG; el.keep = /new/i.test(h.match(ACT)[1]);
        // a new act always begins a page (as Final Draft's New Act does); End of Act does not
        if (el.keep) el.brk = true;
        ps.forEach(function(l, k){
          var off = k ? 0 : l.match(/^\.act_(new|end)\s*/i)[0].length;
          if (l.slice(off).trim()) el.runs.push(piece(l.slice(off), s0 + k, off, W_ACTION));
        });
        if (!el.runs.length) el.runs.push(piece('', s0, 0, W_ACTION));
      } else if (SHOT.test(h) || TRANS.test(h)){
        // A shot keeps with the element after it, but has one empty line before it like action
        el.keep = SHOT.test(h); el.kind = el.keep ? 'act' : 'trans'; el.shot = el.keep;
        // A shot has two empty lines before it, like a slugline (Final Draft PDF of 25.10.)
        if (el.shot) el.space = SPACE_SLUG;
        // (CONT'D) only within the same scene and not across a shot
        if (el.shot) speaker = null;
        ps.forEach(function(l, k){
          var off = k ? 0 : l.match(/^\.[st]\s*/i)[0].length;
          if (l.slice(off).trim()) el.runs.push(piece(l.slice(off), s0 + k, off, el.shot ? W_ACTION : transW(L)));
        });
        if (!el.runs.length) el.runs.push(piece('', s0, 0, el.shot ? W_ACTION : transW(L)));
      } else if ((m = h.match(/^,([^,]*),(.*)$/))){
        el.cue = true; el.split = true; el.kind = 'cue'; el.name = m[1];
        // The same character speaking again in the same scene (no other cue in between) is printed with (CONT'D)
        var who = noMarks(m[1]).replace(/\([^)]*\)?/g, '').trim().toUpperCase();
        el.contd = !!who && who === speaker; speaker = who;
        var off = m[1].length + 2;
        if (m[2].trim()) dialogPieces(m[2], s0, off, el.runs);
        for (var k = 1; k < ps.length; k++) dialogPieces(ps[k], s0 + k, 0, el.runs);
      } else {
        el.split = true;
        ps.forEach(function(l, k){ el.runs.push(piece(l, s0 + k, 0, W_ACTION)); });
      }
      return el;
    }
    return null;
    };
  }
  function elLines(el){ return cueLines(el) + runLines(el.runs); }
  // Allowed breaks of an action or dialogue element, from the smallest first part to the largest
  function breakOptions(el){
    var out = [], runs = el.runs;
    for (var j = 0; j < runs.length; j++){
      var r = runs[j], m, re = new RegExp(SENT_END.source, 'g');
      if (!r.par){
        while ((m = re.exec(r.s))){
          var e = m.index + m[0].length, rs = e + (r.s.slice(e).length - r.s.slice(e).replace(/^\s+/, '').length);
          out.push({first:runs.slice(0, j).concat([{s:r.s.slice(0, e), w:r.w, par:false, line:r.line, ch:r.ch}]),
            rest:[{s:r.s.slice(rs), w:r.w, par:false, line:r.line, ch:r.ch + rs}].concat(runs.slice(j + 1))});
        }
      }
      if (j < runs.length - 1 && !r.par && (SENT_TAIL.test(r.s) || (el.cue && runs[j + 1].par)))
        out.push({first:runs.slice(0, j + 1), rest:runs.slice(j + 1)});
    }
    // Dialogue: the part left at the bottom holds at least one line of dialogue
    if (el.cue) out = out.filter(function(o){ return o.first.some(function(r){ return !r.par; }); });
    return out;
  }
  // Lines a break leaves at the bottom: the cue and (MORE) come with dialogue
  function firstLines(el, o){ return runLines(o.first) + (el.cue ? cueLines(el) + 1 : 0); }
  function minHead(el){
    var o = el.split ? breakOptions(el) : [];
    return o.length ? Math.min(firstLines(el, o[0]), elLines(el)) : elLines(el);
  }
  // Last resort for an element taller than a page: break after as many printed lines as fit
  function forceBreak(el, room){
    var first = [], left = Math.max(1, room - (el.cue ? cueLines(el) + 1 : 0));
    for (var j = 0; j < el.runs.length; j++){
      var r = el.runs[j], st = wrapStarts(r.s, r.w);
      if (st.length <= left){ first.push(r); left -= st.length; if (!left) return {first:first, rest:el.runs.slice(j + 1)}; continue; }
      var cut = st[left];
      first.push({s:r.s.slice(0, cut), w:r.w, par:r.par, line:r.line, ch:r.ch});
      return {first:first, rest:[{s:r.s.slice(cut), w:r.w, par:r.par, line:r.line, ch:r.ch + cut}].concat(el.runs.slice(j + 1))};
    }
    return null;
  }
  // Printed lines of a run: wrapped as in the editor, words one space apart
  function runText(s, w){ return runRows(s, w).map(function(r){ return r.t; }); }
  // The printed lines of a run with their emphasis: {t: text, segs: [{t, u, i}]}, markers left out, words one space apart
  function runRows(s, w){
    var st = wrapStarts(s, w), E = emphOf(s);
    return st.map(function(a, r){
      var b = r + 1 < st.length ? st[r + 1] : s.length, segs = [], t = '', sp = null;
      for (var k = a; k < b; k++){
        if (E.mk[k]) continue;
        var c = s.charAt(k);
        if (/\s/.test(c)){ if (t && !sp) sp = {u:!!E.u[k], i:!!E.i[k]}; continue; }
        if (sp){ add(' ', sp.u, sp.i); sp = null; }
        add(c, !!E.u[k], !!E.i[k]);
      }
      function add(c, u, i){
        var g = segs[segs.length - 1];
        if (g && g.u === u && g.i === i) g.t += c; else segs.push({t:c, u:u, i:i});
        t += c;
      }
      return {t:t, segs:segs};
    });
  }
  function upSegs(r){ return {t:r.t.toUpperCase(), segs:r.segs.map(function(g){ return {t:g.t.toUpperCase(), u:g.u, i:g.i}; })}; }
  // The printed cue: the name in capitals with its emphasis (*BEAMTER* in italics, markers left out), (CONT'D) added
  // (rows of W_CUE characters, see W_CUE)
  function cueStr(name, cont, L){
    var n = (name || '').trim().replace(/\s+/g, ' ');
    return cont && !CONT_ANY.test(noMarks(n).toUpperCase().replace(/[\u2019\u2018\u02bc`\u00b4]/g, "'")) ? (n ? n + ' ' : '') + (L || LANGS[0]).cont : n;
  }
  function cueRows(name, cont, L){ var c = cueStr(name, cont, L); return c ? runRows(c, W_CUE).map(upSegs) : [{t:'', segs:[]}]; }
  function cueLines(el){ return el.cue ? wrapStarts(cueStr(el.name, el.contd), W_CUE).length : 0; }
  // The printed script: where each page begins (editor positions) and, with print, every printed line of every page as
  // {y: line on the page from the top margin, kind: act, slug, trans, cue, dlg or par, s: text}; the page numbers
  // beside the editor and the PDF both come from here, so they always agree
  function layout(text, print){
    var lines = text.split('\n'), get = function(k){ return lines[k]; }, te = titleEnd(get, lines.length);
    var size = sizeOf(preValue(get, te, 'size')), L = langIn(get, te);
    var r = layoutFrom(get, lines.length, te, L, size === 'US Letter' ? LETTER_LINES : A4_LINES, te + 1, print, null);
    return {starts:r.starts, pages:r.pages, size:size, lang:L, title:(preValue(get, te, 'title') || '').trim(), author:(preValue(get, te, 'author') || '').trim()};
  }
  // The layout loop from line `from` on, as if a page began there; stop(pos), when given, is asked at every new page
  // and ends the run when it returns a number (the editor's incremental page count uses this to stop where the pages
  // meet the ones it already knows); r.stop is that number, -1 when the run went to the end, -2 when stop cut it short
  function layoutFrom(get, n, te, L, PAGE_LINES, from, print, stop){
    var next = elemReader(get, n, te, L, from), y = 0, starts = [], pages = [[]], halt = -1;
    function newPage(pos){ starts.push(pos); y = 0; if (print) pages.push([]); if (stop && halt === -1){ var h = stop(pos); if (typeof h === 'number') halt = h; } }
    function emit(el, runs, at, more, cont){
      if (!print) return;
      var pg = pages[pages.length - 1];
      if (el.cue) cueRows(el.name, cont || el.contd, L).forEach(function(cr){ pg.push({y:at++, kind:'cue', s:cr.t, segs:cr.segs}); });
      runs.forEach(function(r){
        var kind = el.cue ? (r.par ? 'par' : 'dlg') : el.kind, out = runRows(r.s, r.w);
        if (kind === 'slug' || kind === 'trans' || el.shot) out = out.map(upSegs);
        // act lines: capitals, underlined as a whole
        if (kind === 'actl') out = out.map(upSegs).map(function(x){ return {t:x.t, segs:x.segs.map(function(g){ return {t:g.t, u:true, i:g.i}; })}; });
        // the typed .i .e .ie .ei becomes the slugline word of the script's language
        if (kind === 'slug' && !cont && r.line === el.pos.line && r.ch === 0 && out[0].segs.length){
          var SW = /^\.(IE|EI|I|E)(?=\s|$)/i;
          out[0].t = out[0].t.replace(SW, el.slug); out[0].segs[0].t = out[0].segs[0].t.replace(SW, el.slug);
        }
        out.forEach(function(x){ pg.push({y:at++, kind:kind === 'slug' ? 'act' : kind, s:x.t, segs:x.segs}); });
      });
      if (more) pg.push({y:at, kind:'cue', s:L.more});
    }
    var cur = next(), ahead = cur ? next() : null;
    for (; cur && halt === -1; cur = ahead, ahead = ahead ? next() : null){
      var el = cur, guard = 0, cont = false;
      if (el.brk && y > 0) newPage(el.pos);
      while (guard++ < 1000 && halt === -1){
        var sp = y === 0 ? 0 : el.space, h = elLines(el);
        if (el.keep){
          var nx = ahead, need = sp + h + (nx && !nx.keep ? nx.space + minHead(nx) : 0);
          if (y > 0 && y + need > PAGE_LINES){ newPage(el.pos); continue; }
          emit(el, el.runs, y + sp, false, cont); y += sp + h; break;
        }
        if (y + sp + h <= PAGE_LINES || (y === 0 && !el.split)){ emit(el, el.runs, y + sp, false, cont); y += sp + h; break; }
        var room = PAGE_LINES - y - sp, best = null;
        if (el.split) breakOptions(el).forEach(function(o){ if (firstLines(el, o) <= room) best = o; });
        if (!best && y > 0){ newPage(el.pos); continue; }
        if (!best) best = forceBreak(el, room);
        if (!best || !best.rest.length){ emit(el, el.runs, y + sp, false, cont); y += sp + h; break; }
        emit(el, best.first, y + sp, el.cue, cont);
        // the rest on the next page: a cue comes again with (CONT'D)
        el = {pos:{line:best.rest[0].line, ch:best.rest[0].ch}, space:0, keep:false, split:true, cue:el.cue, runs:best.rest, kind:el.kind, name:el.name, slug:el.slug, shot:el.shot, contd:el.contd || !!el.cue};
        cont = true;
        newPage(el.pos);
      }
    }
    return {starts:starts, pages:pages, stop:halt, y:y};
  }
  function paginate(text){ return layout(text, false).starts; }
  // ---- PDF export (/pdf + Enter on a line of its own): the reading script, Courier Prime 12 pt, page size from the
  // title page. 1 inch top and bottom, 1.5 inch left, 1 inch right; sluglines, shots and action at 1.5 inch, dialogue
  // 2.5, parentheticals 2.9, cues 3.5 inch from the edge, transitions flush right; page number top right from page 2,
  // 0.5 inch from the top, with a period. Title page only when Title and Author are both filled in: the title in
  // capitals on line 25, the credit (Written by ...) on line 30, the author on line 32, all centred. Notes, section
  // marks and scene numbers are never printed.
  // Export commands alone on a line: /pdf (the printed reading script), /txt (the script as written, with its
  // markup, title page and settings, plain text in UTF-8, nothing added or wrapped; dropped on the page it comes back as
  // it was, see importTxt), /fdx (a Final Draft file, see fdxDoc) and /mp4 (the scene typed out as a video for
  // phones, see src/mp4.js; nothing is published)
  // The commands, written after a / alone in a paragraph. A new command is added here (and where it is carried out):
  // the patterns below and the number of characters that can be typed after a / follow from this list. /pdf, /txt, /fdx
  // and /mp4 export; /fuel hands the scene to fuel.social (see CMD_FUEL)
  var COMMANDS = ['pdf', 'txt', 'fdx', 'mp4', 'fuel'];
  var EXPORTS = ['pdf', 'txt', 'fdx', 'mp4'];
  var CMD_EXPORT = new RegExp('^\\s*\\/(' + EXPORTS.join('|') + ')\\s*$', 'i');
  // /fuel, a space and the name of the role the group takes on (at most FUEL_NAME_MAX characters, the space not counted).
  // One letter after /fuel and its space makes it a command; /fuel and /fuel with its space alone are a command on its
  // way (CMD_TYPING). FUEL_ANY is every form of it, with a name or without: none of them takes room on the pages
  var FUEL_NAME_MAX = 38;
  var CMD_FUEL = /^\s*\/fuel (\S.*)$/i, FUEL_ANY = /^\s*\/fuel(\s.*)?$/i;
  // A command while it is typed: / and every beginning of one (/p, /pd, /pdf ...)
  function cmdPrefixes(list){ return list.reduce(function(a, c){ for (var k = 1; k <= c.length; k++) if (a.indexOf(c.slice(0, k)) < 0) a.push(c.slice(0, k)); return a; }, []); }
  var CMD_TYPING = new RegExp('^\\s*\\/(' + cmdPrefixes(COMMANDS).join('|') + ')?\\s*$', 'i');
  // An export command while it is typed (/, /p, /pd, /pdf, /t ... /fdx), without /fuel: all a locked script takes
  var EXPORT_TYPING = new RegExp('^\\s*\\/(' + cmdPrefixes(EXPORTS).join('|') + ')?\\s*$', 'i');
  // A locked script (after /fuel) takes a change only when the text afterwards (next) is the locked text (base) with
  // lines added in one place below the title page: empty lines, and at most one export command on its way, alone in
  // its paragraph. An empty line of the locked text may become that command's line, no other line changes or goes
  function lockedExtra(base, next){
    if (next === base) return true;
    var a = base.split('\n'), b = next.split('\n'), p = 0, s = 0;
    while (p < a.length && p < b.length && a[p] === b[p]) p++;
    while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
    var gone = a.slice(p, a.length - s), added = b.slice(p, b.length - s), te = titleEnd(function(k){ return b[k]; }, b.length);
    if (p <= te || added.length < gone.length || gone.some(function(l){ return !isBlank(l); })) return false;
    var cmds = 0;
    for (var k = 0; k < added.length; k++){
      if (isBlank(added[k])) continue;
      if (!EXPORT_TYPING.test(added[k]) || ++cmds > 1) return false;
      var at = p + k;
      if (!(at === 0 || at - 1 === te || isBlank(b[at - 1])) || !(at + 1 >= b.length || isBlank(b[at + 1]))) return false;
    }
    return true;
  }
  // After a / that begins a paragraph no more characters can be typed than the longest command has; after /fuel and its
  // space the name of the role as well
  var CMD_MAX = Math.max.apply(null, COMMANDS.map(function(c){ return c.length; }));
  var FUEL_MAX = 'fuel '.length + FUEL_NAME_MAX;
  // An export command only works when there is something to export below the title page: /pdf needs a printed element
  // (notes, section marks and page breaks are never printed), /txt and /fdx need any text, notes included (marks and the
  // export commands themselves do not count). Paragraphs are read as the exports read them: split at empty lines and marks
  // /fuel needs something to share: what /pdf prints, without act lines and without cues that have no dialogue (a cue
  // with only a parenthetical below it has none)
  function exportContent(get, n, te){
    var any = false, print = false, share = false, i = te + 1;
    while (i < n){
      var s = get(i);
      if (s.trim() === '' || isMark(s)){ i++; continue; }
      var j = i;
      while (j < n && get(j).trim() !== '' && !isMark(get(j))) j++;
      if (!(j === i + 1 && (CMD_EXPORT.test(s) || FUEL_ANY.test(s) || AI_LINE.test(s)))){
        any = true;
        if (!NOTE.test(s)){
          print = true;
          if (!share && !ACT.test(s)){
            var cue = /^,[^,]*,(.*)$/.exec(s);
            if (!cue || cue[1].trim() !== '') share = true;
            else for (var k = i + 1; k < j; k++){ if (!/^\s*\(/.test(get(k))){ share = true; break; } }
          }
          if (share) return {pdf:true, txt:true, fuel:true};
        }
      }
      i = j;
    }
    return {pdf:print, txt:any, fuel:share};
  }
  // /mp4 needs what /pdf needs: something printed below the title page
  function exportKind(s){ return /pdf|mp4/i.test(s) ? 'pdf' : 'txt'; }
  var PT = 72, LH = 12, INDENT = {act:1.5, dlg:2.5, par:2.9, cue:3.5};
  var pdfKit = null;
  function fetchB64(url){
    return fetch(url).then(function(r){ if (!r.ok) throw new Error(url + ' ' + r.status); return r.arrayBuffer(); }).then(function(buf){
      var b = new Uint8Array(buf), s = '';
      for (var i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
      return btoa(s);
    });
  }
  function loadPdfKit(){
    if (pdfKit) return pdfKit;
    pdfKit = new Promise(function(res, rej){
      if (window.jspdf) return res();
      var s = document.createElement('script'); s.src = SELF + 'vendor/jspdf.umd.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s);
    }).then(function(){ return Promise.all([fetchB64(SELF + 'fonts/CourierPrime-Regular.ttf'), fetchB64(SELF + 'fonts/CourierPrime-Italic.ttf')]); })
      .then(function(f){ return {jsPDF:window.jspdf.jsPDF, font:f[0], italic:f[1]}; });
    pdfKit.catch(function(){ pdfKit = null; });
    return pdfKit;
  }
  // /mp4: src/mp4.js, built into mp4.js next to capacitor.js and loaded on the first /mp4 (window.SM_MP4)
  var mp4Kit = null;
  function loadMp4Kit(){
    if (mp4Kit) return mp4Kit;
    mp4Kit = new Promise(function(res, rej){
      if (window.SM_MP4) return res(window.SM_MP4);
      var s = document.createElement('script'); s.src = SELF + 'mp4.js';
      s.onload = function(){ if (window.SM_MP4) res(window.SM_MP4); else rej(new Error('mp4.js loaded without SM_MP4')); };
      s.onerror = rej; document.head.appendChild(s);
    });
    mp4Kit.catch(function(){ mp4Kit = null; });
    return mp4Kit;
  }
  // The editor's own /mp4 texts, in the language of the interface like the /fuel texts; {p} is the share done in percent
  var MP4_TEXT = {
    en:{busy:'Creating video \u2026 {p}\u00a0%', unsupported:'This browser can\u2019t create videos. Try a current version of Chrome, Edge, or Safari.', error:'The video couldn\u2019t be created. Type /mp4 to try again.'},
    de:{busy:'Video wird erstellt \u2026 {p}\u00a0%', unsupported:'Dieser Browser kann keine Videos erstellen. Versuch es mit einer aktuellen Version von Chrome, Edge oder Safari.', error:'Das Video konnte nicht erstellt werden. Tipp /mp4, um es noch einmal zu versuchen.'},
    it:{busy:'Creazione del video \u2026 {p}\u00a0%', unsupported:'Questo browser non pu\u00f2 creare video. Prova con una versione recente di Chrome, Edge o Safari.', error:'Non \u00e8 stato possibile creare il video. Scrivi /mp4 per riprovare.'}
  };
  function mp4Say(key, p){ var T = MP4_TEXT[uiLang()] || MP4_TEXT.en; return T[key].replace('{p}', String(Math.round((p || 0) * 100))); }
  // File name of every export from the title on the title page: never a space (The Ask -> The_Ask.pdf), characters
  // no file system takes become an underscore too, several in a row one; script.<ext> without a title
  function fileName(title, ext){ return (title.replace(/[\\/:*?"<>|\u0000-\u001f\s]+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '') || 'script') + '.' + (ext || 'pdf'); }
  function exportTxt(text){
    var lay = layout(text, false), a = document.createElement('a');
    var url = URL.createObjectURL(new Blob([text.replace(/\s+$/, '') + '\n'], {type:'text/plain;charset=utf-8'}));
    a.href = url; a.download = fileName(lay.title, 'txt'); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
  }
  // A line's text with its emphasis, markers left out: [{t, u, i}]
  function emphSegs(s, up){
    var E = emphOf(s), out = [];
    for (var k = 0; k < s.length; k++){
      if (E.mk[k]) continue;
      var c = up ? s.charAt(k).toUpperCase() : s.charAt(k), u = !!E.u[k], i = !!E.i[k], g = out[out.length - 1];
      if (g && g.u === u && g.i === i) g.t += c; else out.push({t:c, u:u, i:i});
    }
    return out;
  }
  // ---- /fuel: what goes to fuel.social ----
  // The scene as marked plain text for the server (it builds the phone's HTML itself, so no HTML ever leaves the
  // browser): one element per line, a letter and a space: S slugline, A action, H shot, T transition, C cue, D dialogue,
  // P parenthetical. Underline and italic travel as private use characters (U+E000/U+E001 open and close underline,
  // U+E002/U+E003 italic). What /pdf prints, without act lines: empty cues get names as with Reformat, cues without
  // dialogue (also one with only a parenthetical) are left out, and so are notes, marks, page breaks and command lines.
  // From the title page: title, author and the script language (as en_us, de_de, it_it)
  var FUEL_LANG = {en:'en_us', de:'de_de', it:'it_it'};
  // The scene as elements {k, segs} (segs as emphSegs gives them), read as /fuel reads it, and the open cue: a cue
  // without dialogue (also one with only parentheticals below it) as the last element, as elements, or null. /fuel leaves
  // such a cue out like every other one; /mp4 types it and lets the cursor wait below it
  function sceneEls(text){
    text = fillCues(text).text;
    var lines = text.split('\n'), get = function(k){ return lines[k]; }, te = titleEnd(get, lines.length), L = langIn(get, te);
    var els = [], pend = null, i = te + 1;
    function segs(s, up){ return emphSegs(s.replace(/\s+/g, ' ').trim(), up); }
    function add(k, s, up){ var g = segs(s, up); pend = null; if (g.length) els.push({k:k, segs:g}); }
    while (i < lines.length){
      if (lines[i].trim() === ''){ i++; continue; }
      if (isMark(lines[i])){ i++; continue; }
      var p = [];
      while (i < lines.length && lines[i].trim() !== '' && !isMark(lines[i])) p.push(lines[i++]);
      var h = p[0], rest = p.slice(1).join(' '), m;
      if (p.length === 1 && (CMD_TYPING.test(h) || CMD_EXPORT.test(h) || FUEL_ANY.test(h) || AI_LINE.test(h))) continue;
      if (NOTE.test(h) || ACT.test(h)) continue;
      if ((m = h.match(/^\.(IE|EI|I|E)(\s+|$)/i))) add('S', L.slug[m[1].toUpperCase()] + ' ' + h.slice(m[0].length) + ' ' + rest, true);
      else if (SHOT.test(h)) add('H', h.replace(/^\.s\s*/i, '') + ' ' + rest, true);
      else if (TRANS.test(h)) add('T', h.replace(/^\.t\s*/i, '') + ' ' + rest, true);
      else if ((m = h.match(/^,([^,]*),(.*)$/))){
        var said = [], spoken = false;
        [m[2]].concat(p.slice(1)).forEach(function(l){
          if (!l.trim()) return;
          splitParens(l.trim()).forEach(function(x){ var par = /^\(/.test(x); if (!par) spoken = true; said.push([par ? 'P' : 'D', x]); });
        });
        if (!spoken){
          var cs = segs(m[1], true);
          pend = cs.length ? [{k:'C', segs:cs}].concat(said.map(function(d){ return {k:d[0], segs:segs(d[1], false)}; }).filter(function(e){ return e.segs.length; })) : null;
          continue;
        }
        add('C', m[1], true);
        said.forEach(function(d){ add(d[0], d[1], false); });
      }
      else p.forEach(function(l){ add('A', l, false); });
    }
    return {els:els, open:pend, L:L, title:(preValue(get, te, 'title') || '').trim(), author:(preValue(get, te, 'author') || '').trim()};
  }
  function fuelScene(text){
    var sc = sceneEls(text), U0 = '\uE000', U1 = '\uE001', I0 = '\uE002', I1 = '\uE003';
    var out = sc.els.map(function(e){
      return e.k + ' ' + e.segs.map(function(g){
        var t = g.t;
        if (g.i) t = I0 + t + I1;
        if (g.u) t = U0 + t + U1;
        return t;
      }).join('');
    });
    return {scene:out.join('\n'), language:FUEL_LANG[sc.L.code] || 'en_us', title:sc.title, author:sc.author};
  }
  // What /mp4 types: the elements, then the open cue (with its parentheticals) if there is one
  function mp4Scene(text){
    var sc = sceneEls(text);
    return {els:sc.els.concat(sc.open || []), open:!!sc.open, title:sc.title};
  }
  // The editor's own /fuel texts, in the language of the interface (the address's lang, read once on load; the language
  // switch reloads the page), English without one. {title}, {author}, {keys} are filled in
  var FUEL_TEXT = {
    en:{
      both:'Press Enter again to publish “{title}” with your name, {author}, on fuel.social and share it with your friends and followers. After publishing, only people you invite can see it, and you can no longer edit it. By pressing Enter again, you accept the [[terms:Terms of Use]] and acknowledge the [[privacy:Privacy Policy]]. Press any other key to cancel.',
      title:'Press Enter again to publish “{title}” on fuel.social, without your name, and share it with your friends and followers. After publishing, only people you invite can see it, and you can no longer edit it. By pressing Enter again, you accept the [[terms:Terms of Use]] and acknowledge the [[privacy:Privacy Policy]]. Press any other key to cancel. To add your name, open the title page ({keys}).',
      name:'Press Enter again to publish this scene with your name, {author}, but without a title, on fuel.social and share it with your friends and followers. After publishing, only people you invite can see it, and you can no longer edit it. By pressing Enter again, you accept the [[terms:Terms of Use]] and acknowledge the [[privacy:Privacy Policy]]. Press any other key to cancel. To add a title, open the title page ({keys}).',
      none:'Press Enter again to publish this scene on fuel.social, without a title or your name, and share it with your friends and followers. After publishing, only people you invite can see it, and you can no longer edit it. By pressing Enter again, you accept the [[terms:Terms of Use]] and acknowledge the [[privacy:Privacy Policy]]. Press any other key to cancel. To add a title and your name, open the title page ({keys}).',
      error:'fuel.social couldn’t be reached. Press Enter to try again.',
      ready:'Your access to fuel.social is active.',
      readyAi:'Your access to fuel.social is active, including {n} AI credits.',
      readyAi1:'Your access to fuel.social is active, including 1 AI credit.',
      invite:'You need an access link to publish on fuel.social. Ask for one at [[mail]].',
      badcode:'Your access link to fuel.social isn’t valid. Ask for a new one at [[mail]].'
    },
    de:{
      both:'Drück noch einmal Enter, um «{title}» mit deinem Namen, {author}, auf fuel.social zu veröffentlichen und mit deinen Freunden und Followern zu teilen. Danach können nur Eingeladene die Szene sehen, und du kannst sie nicht mehr bearbeiten. Mit dem erneuten Drücken von Enter akzeptierst du die [[terms:Nutzungsbedingungen]] und nimmst die [[privacy:Datenschutzerklärung]] zur Kenntnis. Drück eine andere Taste, um abzubrechen.',
      title:'Drück noch einmal Enter, um «{title}» ohne deinen Namen auf fuel.social zu veröffentlichen und mit deinen Freunden und Followern zu teilen. Danach können nur Eingeladene die Szene sehen, und du kannst sie nicht mehr bearbeiten. Mit dem erneuten Drücken von Enter akzeptierst du die [[terms:Nutzungsbedingungen]] und nimmst die [[privacy:Datenschutzerklärung]] zur Kenntnis. Drück eine andere Taste, um abzubrechen. Deinen Namen trägst du im Kopfbereich ein ({keys}).',
      name:'Drück noch einmal Enter, um diese Szene mit deinem Namen, {author}, aber ohne Titel auf fuel.social zu veröffentlichen und mit deinen Freunden und Followern zu teilen. Danach können nur Eingeladene die Szene sehen, und du kannst sie nicht mehr bearbeiten. Mit dem erneuten Drücken von Enter akzeptierst du die [[terms:Nutzungsbedingungen]] und nimmst die [[privacy:Datenschutzerklärung]] zur Kenntnis. Drück eine andere Taste, um abzubrechen. Den Titel trägst du im Kopfbereich ein ({keys}).',
      none:'Drück noch einmal Enter, um diese Szene ohne Titel und ohne deinen Namen auf fuel.social zu veröffentlichen und mit deinen Freunden und Followern zu teilen. Danach können nur Eingeladene die Szene sehen, und du kannst sie nicht mehr bearbeiten. Mit dem erneuten Drücken von Enter akzeptierst du die [[terms:Nutzungsbedingungen]] und nimmst die [[privacy:Datenschutzerklärung]] zur Kenntnis. Drück eine andere Taste, um abzubrechen. Titel und Namen trägst du im Kopfbereich ein ({keys}).',
      error:'fuel.social ist nicht erreichbar. Drück Enter, um es noch einmal zu versuchen.',
      ready:'Dein Zugang zu fuel.social ist aktiv.',
      readyAi:'Dein Zugang zu fuel.social ist aktiv, inklusive {n} KI-Credits.',
      readyAi1:'Dein Zugang zu fuel.social ist aktiv, inklusive 1 KI-Credit.',
      invite:'Um auf fuel.social zu veröffentlichen, brauchst du einen eigenen Zugang. Schreib dafür an [[mail]].',
      badcode:'Dein Zugang zu fuel.social ist nicht gültig. Schreib für einen neuen an [[mail]].'
    },
    it:{
      both:'Premi di nuovo Invio per pubblicare la scena “{title}” con il tuo nome, {author}, su fuel.social e condividerla con i tuoi amici e follower. Dopo la pubblicazione, solo chi inviterai potrà vederla e non potrai più modificarla. Premendo di nuovo Invio accetti i [[terms:Termini d’uso]] e prendi atto della [[privacy:Privacy Policy]]. Premi un altro tasto per annullare.',
      title:'Premi di nuovo Invio per pubblicare la scena “{title}” su fuel.social, senza il tuo nome, e condividerla con i tuoi amici e follower. Dopo la pubblicazione, solo chi inviterai potrà vederla e non potrai più modificarla. Premendo di nuovo Invio accetti i [[terms:Termini d’uso]] e prendi atto della [[privacy:Privacy Policy]]. Premi un altro tasto per annullare. Per aggiungere il tuo nome, apri il frontespizio ({keys}).',
      name:'Premi di nuovo Invio per pubblicare questa scena con il tuo nome, {author}, ma senza titolo, su fuel.social e condividerla con i tuoi amici e follower. Dopo la pubblicazione, solo chi inviterai potrà vederla e non potrai più modificarla. Premendo di nuovo Invio accetti i [[terms:Termini d’uso]] e prendi atto della [[privacy:Privacy Policy]]. Premi un altro tasto per annullare. Per aggiungere un titolo, apri il frontespizio ({keys}).',
      none:'Premi di nuovo Invio per pubblicare questa scena su fuel.social, senza titolo e senza il tuo nome, e condividerla con i tuoi amici e follower. Dopo la pubblicazione, solo chi inviterai potrà vederla e non potrai più modificarla. Premendo di nuovo Invio accetti i [[terms:Termini d’uso]] e prendi atto della [[privacy:Privacy Policy]]. Premi un altro tasto per annullare. Per aggiungere titolo e nome, apri il frontespizio ({keys}).',
      error:'fuel.social non è raggiungibile. Premi Invio per riprovare.',
      ready:'Il tuo accesso a fuel.social è attivo.',
      readyAi:'Il tuo accesso a fuel.social è attivo, inclusi {n} crediti IA.',
      readyAi1:'Il tuo accesso a fuel.social è attivo, incluso 1 credito IA.',
      invite:'Per pubblicare su fuel.social ti serve un link di accesso. Richiedilo a [[mail]].',
      badcode:'Il tuo link di accesso a fuel.social non è valido. Richiedine uno nuovo a [[mail]].'
    }
  };
  function uiLang(){
    var m = /[?&]lang=([a-z]{2})/i.exec(window.location.search || '');
    return m && FUEL_TEXT[m[1].toLowerCase()] ? m[1].toLowerCase() : 'en';
  }
  // Cmd+Option on a Mac (an iPad with a keyboard too), Ctrl+Shift everywhere else (Windows, Linux, ChromeOS); the editor
  // takes both everywhere
  function isMac(){
    var nav = window.navigator || {}, p = (nav.userAgentData && nav.userAgentData.platform) || nav.platform || nav.userAgent || '';
    return /Mac|iPhone|iPad|iPod/i.test(p);
  }
  // A /fuel text in pieces: plain text, fuel.social (slanted), the links to the Terms of Use and the Privacy Policy
  // ([[terms:words]], [[privacy:words]]) and the address a host code is asked for ([[mail]], shown as the address
  // itself, so it can be read where a mail link opens nothing). The template is cut up before {title}, {author} and
  // {keys} are filled in, so a title never turns into a link or a slanted fuel.social
  var FUEL_LEGAL = {terms:'terms-of-use', privacy:'privacy-policy'};
  function fuelParts(key, vals, lang){
    var T = FUEL_TEXT[lang || uiLang()] || FUEL_TEXT.en, t = T[key] || FUEL_TEXT.en[key], out = [], at = 0, m;
    var RE = /fuel\.social|\[\[(terms|privacy):([^\]]+)\]\]|\{(title|author|keys|n)\}|(\[\[mail\]\])/g;
    function text(s){ if (!s) return; if (out.length && out[out.length - 1].k === 'text') out[out.length - 1].s += s; else out.push({k:'text', s:s}); }
    while ((m = RE.exec(t))){
      text(t.slice(at, m.index)); at = RE.lastIndex;
      if (m[1]) out.push({k:'link', s:m[2], doc:FUEL_LEGAL[m[1]]});
      else if (m[4]) out.push({k:'mail', s:HOST_MAIL});
      else if (m[3]) text(vals && vals[m[3]] !== undefined ? String(vals[m[3]]) : '');
      else out.push({k:'url', s:'fuel.social'});
    }
    text(t.slice(at));
    return out;
  }
  function fuelSay(key, vals, lang){ return fuelParts(key, vals, lang).map(function(p){ return p.s; }).join(''); }
  // The legal pages on fuel.social in the language of the interface (as the notice below the input on m_join)
  function fuelLegalUrl(doc, lang){ return 'https://fuel.social/legal/' + doc + '?lang=' + (FUEL_LANG[lang || uiLang()] || 'en_us'); }
  // The script as Final Draft elements (src/fdx.js writes the file): sluglines with the script language's INT./EXT.
  // words, cues with their extension (empty ones get names as Reformat gives them), every parenthetical on its own,
  // act lines as New Act and End of Act, // notes as Note, shots and transitions; each line of an action paragraph is
  // an Action; a page break (===) starts the next element on a new page; section marks and export commands are left out
  function fdxDoc(text){
    text = fillCues(text).text;
    var lines = text.split('\n'), get = function(k){ return lines[k]; }, te = titleEnd(get, lines.length), L = langIn(get, te);
    var paras = [], brk = false, i = te + 1;
    function add(type, s, up){ paras.push({type:type, segs:emphSegs(s.replace(/\s+/g, ' ').trim(), up), newPage:brk}); brk = false; }
    while (i < lines.length){
      if (lines[i].trim() === ''){ i++; continue; }
      if (isMark(lines[i])){ if (BREAK.test(lines[i])) brk = true; i++; continue; }
      var p = [];
      while (i < lines.length && lines[i].trim() !== '' && !isMark(lines[i])) p.push(lines[i++]);
      var h = p[0], rest = p.slice(1).join(' '), m;
      if ((CMD_EXPORT.test(h) || FUEL_ANY.test(h) || AI_LINE.test(h)) && p.length === 1) continue;
      if ((m = h.match(/^\.(IE|EI|I|E)(\s+|$)/i))) add('Scene Heading', L.slug[m[1].toUpperCase()] + ' ' + h.slice(m[0].length) + ' ' + rest, true);
      else if ((m = h.match(/^\.act_(new|end)\s*/i))) add(/new/i.test(m[1]) ? 'New Act' : 'End of Act', h.slice(m[0].length) + ' ' + rest, true);
      else if (SHOT.test(h)) add('Shot', h.replace(/^\.s\s*/i, '') + ' ' + rest, true);
      else if (TRANS.test(h)) add('Transition', h.replace(/^\.t\s*/i, '') + ' ' + rest, true);
      else if (NOTE.test(h)){
        // an AI paragraph is a Note that says which command wrote it: AI NOTES:, AI VERSIONS:, AI PROOF:
        var am = AI_PARA.exec(h), body = am ? [h.slice(am[0].length)].concat(p.slice(1)) : null;
        while (body && body.length && /^\s*–?\s*$/.test(body[0])) body.shift();
        add('Note', am ? 'AI ' + am[1].toUpperCase() + ': ' + body.join(' ') : h.replace(/^\/\/\s*/, '') + ' ' + rest, false);
      }
      else if ((m = h.match(/^,([^,]*),(.*)$/))){
        add('Character', m[1], true);
        [m[2]].concat(p.slice(1)).forEach(function(l){ if (l.trim()) splitParens(l.trim()).forEach(function(x){ add(/^\(/.test(x) ? 'Parenthetical' : 'Dialogue', x, false); }); });
      }
      else p.forEach(function(l){ add('Action', l, false); });
    }
    var title = (preValue(get, te, 'title') || '').trim(), author = (preValue(get, te, 'author') || '').trim();
    return {title:title, author:author, credit:L.credit, letter:sizeOf(preValue(get, te, 'size')) === 'US Letter', paras:paras};
  }
  function exportFdx(text){
    var d = fdxDoc(text), a = document.createElement('a');
    var url = URL.createObjectURL(new Blob([writeFdx(d)], {type:'application/xml;charset=utf-8'}));
    a.href = url; a.download = fileName(d.title, 'fdx'); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
  }
  function buildPdf(kit, lay){
    var doc = new kit.jsPDF({unit:'pt', format:lay.size === 'US Letter' ? 'letter' : 'a4', compress:true});
    doc.addFileToVFS('CourierPrime-Regular.ttf', kit.font);
    doc.addFont('CourierPrime-Regular.ttf', 'CourierPrime', 'normal');
    doc.addFileToVFS('CourierPrime-Italic.ttf', kit.italic);
    doc.addFont('CourierPrime-Italic.ttf', 'CourierPrime', 'italic');
    doc.setFont('CourierPrime', 'normal'); doc.setFontSize(12); doc.setLineWidth(0.6);
    doc.setProperties({title:lay.title || 'script', author:lay.author || ''});
    var W = doc.internal.pageSize.getWidth(), right = W - PT, used = false;
    function page(){ if (used) doc.addPage(); used = true; }
    function at(s, x, y){ if (s) doc.text(s, x, y, {baseline:'top'}); }
    function flushRight(s, y){ at(s, right - doc.getTextWidth(s), y); }
    // A printed line with emphasis: italic in Courier Prime Italic, underlined with a line just below the letters
    function segs(it, x, y){
      if (!it.segs || !it.segs.some(function(g){ return g.u || g.i; })){ at(it.s, x, y); return; }
      it.segs.forEach(function(g){
        if (g.i) doc.setFont('CourierPrime', 'italic');
        at(g.t, x, y);
        var w = doc.getTextWidth(g.t);
        if (g.i) doc.setFont('CourierPrime', 'normal');
        if (g.u){ var t = g.t.replace(/\s+$/, ''), lead = g.t.length - g.t.replace(/^\s+/, '').length, cw = w / g.t.length; doc.line(x + lead * cw, y + 10.6, x + t.length * cw, y + 10.6); }
        x += w;
      });
    }
    function centred(s, y){ at(s, (W - doc.getTextWidth(s)) / 2, y); }
    var titled = !!(lay.title && lay.author);
    if (titled){
      page();
      var tl = runText(lay.title.toUpperCase(), W_ACTION), credit = Math.max(29, 24 + tl.length + 3);
      tl.forEach(function(s, i){ centred(s, (24 + i) * LH); });
      centred(lay.lang.credit, credit * LH);
      runText(lay.author, W_ACTION).forEach(function(s, i){ centred(s, (credit + 2 + i) * LH); });
    }
    var pages = lay.pages;
    if (titled && pages.length === 1 && !pages[0].length) pages = [];
    pages.forEach(function(items, n){
      page();
      if (n > 0) flushRight((n + 1) + '.', PT / 2);
      items.forEach(function(it){
        var y = PT + it.y * LH;
        if (it.kind === 'trans') segs(it, right - doc.getTextWidth(it.s), y);
        else if (it.kind === 'actl') segs(it, (W - doc.getTextWidth(it.s)) / 2, y);
        else segs(it, INDENT[it.kind] * PT, y);
      });
    });
    if (!used) page();
    return doc;
  }
  // What /pdf lays out: empty cues get names as with Reformat, as in /fdx, /fuel and /mp4 (/txt stays as typed)
  function pdfLayout(text){ return layout(fillCues(text).text, true); }
  function exportPdf(text){
    var lay = pdfLayout(text);
    return loadPdfKit().then(function(kit){ buildPdf(kit, lay).save(fileName(lay.title)); })
      .catch(function(e){ if (window.console) console.error('scriptin PDF export failed', e); });
  }
  // ---- Marks inside the lines (what CodeMirror 5's mode did): cue blocks, the .s of a shot, title page values,
  // emphasis. tokensOf(s, from, out) adds [start, end, classes] for the emphasis in s from `from` on ----
  function emphRuns(s, from, out){
    if (s.indexOf('_') < 0 && s.indexOf('*') < 0) return;
    var E = emphOf(s), key = function(k){ return E.mk[k] ? 'm' + E.mk[k] : (E.u[k] ? 'u' : '') + (E.i[k] ? 'i' : ''); };
    for (var p = from; p < s.length;){
      var k0 = key(p), q = p + 1;
      while (q < s.length && key(q) === k0) q++;
      var cls = k0.charAt(0) === 'm' ? 'cm-smmk cm-smmk-' + k0.charAt(1) : k0 ? [k0.indexOf('u') >= 0 ? 'cm-smu' : '', k0.indexOf('i') >= 0 ? 'cm-smi' : ''].filter(Boolean).join(' ') : '';
      if (cls) out.push([p, q, cls]);
      p = q;
    }
  }
  function widthStyles(){
    // A line is as wide as the editor (its bar or block may reach the frame lines); the text wraps at the printed line
    // length, so the right padding takes the rest
    function w(n){ return '{padding-right:calc(100% - ' + n + 'ch - ' + (PAD / 2) + 'px) !important}\n'; }
    // a cue: the leading comma takes one character in front of the name
    var css = '#sm-editor .cm-line.sm-t-cue' + w(W_CUE + 1) + '#sm-editor .cm-line.sm-t-act' + w(W_ACTION) + '#sm-editor .cm-line.sm-t-dlg' + w(W_DIALOG) + '#sm-editor .cm-line.sm-t-par' + w(W_PAREN);
    for (var d = 0; d <= 12; d++) css += '#sm-editor .cm-line.sm-t-s' + d + w(W_ACTION - d);
    // act line: the command and its space are not printed, so the first row has room for them as well
    css += '#sm-editor .cm-line.sm-t-acth' + w(W_ACTION + ACT_CMD + 1);
    // the placeholder of an empty script (see hostHint) wraps where action lines wrap, a space after the cursor or not
    css += '#sm-editor .cm-line.sm-ready{position:relative}\n#sm-editor .cm-line.sm-ready::before{white-space:normal;width:' + W_ACTION + 'ch;max-width:calc(100% - ' + PAD + 'px)}\n';
    css += '#sm-editor .cm-line.sm-ready.sm-ready-cur::before{width:' + (W_ACTION - 1) + 'ch;max-width:calc(100% - ' + PAD + 'px - 1ch)}\n';
    // Transition: text flush right at the page width, transW characters per row (--sm-trans-w, set for the script's language); the first row has room for the .t
    // and its space as well (they are not printed). The block behind it is drawn by the editor (see blocks below)
    css += '#sm-editor .cm-line.sm-t-trans{padding-right:var(--sm-trans-tail,67px) !important;padding-left:calc(100% - var(--sm-trans-w,' + W_TRANS + ') * 1ch - var(--sm-trans-tail,67px)) !important;text-indent:-3ch;text-align:right;color:var(--sm-inactive)}\n';
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  }
  // ---- Database sync, encrypted (AES-GCM, 256 bit key made in this browser) ----
  // Bridge to Bubble through Toolbox "JavaScript to Bubble" elements and "Run javascript" actions on the page scriptin:
  //   bubble_fn_scriptCreate('new')            -> Bubble runs script-create, then calls window.smCreated('<token>')
  //   bubble_fn_scriptSave('<token>|<notes>|<cipher>') -> Bubble runs script-save, then calls window.smSaved('yes'|'no')
  //   bubble_fn_scriptLoad('<token>')          -> Bubble runs script-load, then calls window.smLoaded('yes'|'no',
  //                                               <cipher as JSON-safe text>, 'yes'|'no' for locked, '<notes>')
  // The text is the last item and the token the first. <notes>: the NOTES given so far ({"n": [{at, text}]}), encrypted
  // the same way, or - when there are none (an empty item could get lost in Bubble's split). A page that does not hand
  // over the notes yet leaves the fourth value out: then the copy in this browser counts
  // Cipher format: v2.<iv>.<ciphertext>, both base64url; the ciphertext holds {"t": text, "at": save time} (v1: text only)
  // in pieces of 32 KB: a long script is over a megabyte, and one character at a time takes long
  function b64u(bytes){
    var s = '', a = new Uint8Array(bytes);
    for (var i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64u(str){
    str = str.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    var s = atob(str), a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a;
  }
  function makeSync(cm, localText, onLocked, startLink, example){
    var m = HASH.exec(startLink || window.location.hash || '');
    var token = m ? m[1] : '', keyStr = m ? m[2] : '', key = null;
    var state = m ? 'loading' : 'idle', dirty = false, timer = null, quiet = false, inflight = false, inflightTimer = null, inflightAt = 0, inflightToken = '';
    // After /fuel the script is locked: the server takes no more saves, so none go out
    var locked = false;
    // the NOTES given for this script (see NOTES_KEY). A script without a link takes them from the copy beside its text
    function localNotes(){ return localText && !example ? notesRead(NOTES_KEY) : []; }
    var notes = m ? [] : localNotes();
    function keepNotes(){
      if (!token || !notes.length) return;
      try { window.localStorage.setItem(NOTES_KEY + '.' + token, JSON.stringify(notes)); } catch (e){}
    }
    function dropNotes(t){ try { window.localStorage.removeItem(NOTES_KEY + '.' + t); } catch (e){} }
    var subtle = window.crypto && window.crypto.subtle;
    function getKey(){
      if (key) return Promise.resolve(key);
      if (!keyStr) keyStr = b64u(window.crypto.getRandomValues(new Uint8Array(32)));
      return subtle.importKey('raw', unb64u(keyStr), {name:'AES-GCM'}, false, ['encrypt', 'decrypt']).then(function(k){ key = k; return k; });
    }
    // v2 packs the text with its save time, so the time stays as private as the text; v1 (text only) is still read
    function encrypt(text, at){ return seal(JSON.stringify({t:text, at:at})); }
    function seal(plain){
      var iv = window.crypto.getRandomValues(new Uint8Array(12));
      return getKey().then(function(k){ return subtle.encrypt({name:'AES-GCM', iv:iv}, k, new TextEncoder().encode(plain)); })
        .then(function(ct){ return 'v2.' + b64u(iv) + '.' + b64u(ct); });
    }
    function unseal(payload){
      var p = String(payload || '').split('.');
      if (p.length !== 3 || (p[0] !== 'v1' && p[0] !== 'v2')) return Promise.reject(new Error('format'));
      return getKey().then(function(k){ return subtle.decrypt({name:'AES-GCM', iv:unb64u(p[1])}, k, unb64u(p[2])); })
        .then(function(buf){ return new TextDecoder().decode(buf); });
    }
    function decrypt(payload){
      return unseal(payload).then(function(s){
        if (/^v1\./.test(payload)) return {t:s, at:0};
        var o = JSON.parse(s);
        return {t:String(o.t || ''), at:Number(o.at) || 0};
      });
    }
    // A save not yet confirmed by Bubble is kept in this browser under the script's token until smSaved('yes')
    function pendKey(t){ return PEND_PREFIX + t; }
    function readPending(t){
      try { var o = JSON.parse(window.localStorage.getItem(pendKey(t)) || 'null'); return o && typeof o.t === 'string' ? o : null; } catch (e){ return null; }
    }
    function writePending(t, o){ try { window.localStorage.setItem(pendKey(t), JSON.stringify(o)); } catch (e){} }
    function dropPending(t, at){
      var o = readPending(t);
      if (o && (at === undefined || o.at === at)) { try { window.localStorage.removeItem(pendKey(t)); } catch (e){} }
    }
    function bridge(name, value){
      var fn = window['bubble_fn_' + name];
      if (typeof fn !== 'function') return false;
      fn(value); return true;
    }
    // the script arrives: the cursor goes where it was before the page was loaded anew (language switch, reload), once
    function setText(text){
      quiet = true;
      cm.setValue(text); cm.clearHistory();
      quiet = false;
      cm.setOption('readOnly', false);
      if (startCursor){ cm.setCursor(startCursor); startCursor = null; }
      cm.focus();
    }
    function unlink(){
      token = ''; keyStr = ''; key = null; notes = localNotes();
      try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e){}
    }
    // the save runs when the page is idle (a long script takes a moment to pack and encrypt), at the latest a second later
    function schedule(){ clearTimeout(timer); timer = setTimeout(function(){ if (window.requestIdleCallback) window.requestIdleCallback(flush, {timeout:1000}); else flush(); }, SYNC_MS); }
    function flush(){
      clearTimeout(timer);
      if (locked || !subtle || !dirty || state !== 'idle') return;
      if (!token){
        // The first real text asks Bubble for a new record
        if (cm.getValue().trim() === '') return;
        state = 'creating';
        if (!bridge('scriptCreate', 'new')){ state = 'idle'; schedule(); return; }
        setTimeout(function(){ if (state === 'creating'){ state = 'idle'; schedule(); } }, LOAD_WAIT_MS);
        return;
      }
      // One save at a time: changes made meanwhile stay dirty and go out once Bubble has answered with smSaved
      if (inflight) return;
      dirty = false; inflight = true;
      var t = token, text = cm.getValue(), at = Date.now();
      inflightAt = at; inflightToken = t;
      writePending(t, {t:text, at:at});
      Promise.all([notes.length ? seal(JSON.stringify({n:notes})) : '-', encrypt(text, at)]).then(function(c){
        if (!bridge('scriptSave', t + '|' + c[0] + '|' + c[1])){ settle(false); return; }
        inflightTimer = setTimeout(function(){ settle(false); }, LOAD_WAIT_MS);
      }, function(){ settle(false); });
    }
    function settle(ok){
      clearTimeout(inflightTimer);
      inflight = false;
      if (ok) dropPending(inflightToken, inflightAt);
      else dirty = true;
      if (dirty) schedule();
    }
    window.smCreated = function(t){
      t = String(t || '').trim();
      if (!/^[a-z0-9]{32}$/.test(t)){ state = 'idle'; return; }
      token = t; keepNotes();
      getKey().then(function(){
        try { window.history.replaceState(null, '', window.location.pathname + window.location.search + '#' + token + '.' + keyStr); } catch (e){}
        state = 'idle'; dirty = true; flush();
      });
    };
    window.smSaved = function(ok){ if (inflight) settle(String(ok).trim() === 'yes'); };
    // The third value says whether the script is locked (published with /fuel): then it opens read only, without the
    // /fuel line, and no newer copy from this browser is laid over it
    window.smLoaded = function(found, payload, isLocked, notesPayload){
      if (state !== 'loading') return;
      var done = function(text){ state = 'idle'; setText(text); };
      if (String(found) !== 'yes' || !payload){ unlink(); done(localText); return; }
      var t = token;
      // the notes from the database and those only this browser has (a save that did not get through)
      var kept = notesRead(NOTES_KEY + '.' + t), own = false;
      unseal(notesPayload).then(function(s){ return notesTidy(JSON.parse(s).n); }).catch(function(){ return []; }).then(function(fromDb){
        notes = notesTidy(fromDb.concat(kept));
        own = notes.length > fromDb.length;
        if (!own) dropNotes(t);
        return decrypt(payload);
      }).then(function(srv){
        if (String(isLocked).trim() === 'yes'){
          done(srv.t.split('\n').map(function(l){ return FUEL_ANY.test(l) ? '' : l; }).join('\n'));
          locked = true; dirty = false; dropPending(t); dropNotes(t);
          if (onLocked) onLocked();
          return;
        }
        done(srv.t);
        // A newer unconfirmed save from this browser goes on top as one undoable change (Cmd+Z returns to the server version)
        var p = readPending(t);
        if (p && p.at > srv.at && p.t !== srv.t){
          cm.replaceRange(p.t, {line:0, ch:0}, {line:cm.lastLine(), ch:cm.getLine(cm.lastLine()).length}, '+restore');
        } else dropPending(t);
        // only once Bubble hands the notes over: they go into the database with the next save
        if (own && notesPayload !== undefined){ dirty = true; schedule(); }
      }, function(){ unlink(); done(localText); });
    };
    if (state === 'loading'){
      // Wait for Bubble's bridge elements, then ask for the record; without an answer the editor stays read only
      var start = Date.now();
      (function ask(){
        if (bridge('scriptLoad', token)) return;
        if (Date.now() - start < LOAD_WAIT_MS) setTimeout(ask, 100);
        else if (window.console) console.warn('scriptin: script could not be loaded');
      })();
    }
    return {
      changed: function(){
        if (locked || quiet || state === 'loading') return;
        // emptied before it became a script of its own: what comes next is a new one
        if (!token && notes.length && cm.getValue().trim() === '') notes = [];
        dirty = true; schedule();
      },
      // the NOTES given for this script, oldest first; a new one is saved with the script
      notes: function(){ return notes.map(function(x){ return x.text; }); },
      addNotes: function(text){
        if (locked || !text) return;
        notes = notesTidy(notes.concat([{at:Date.now(), text:text}]));
        keepNotes(); dirty = true; schedule();
      },
      notesCopy: function(){ return JSON.stringify(notes); },
      flush: flush,
      // Calls back with the token once the script is in the database exactly as it is now (created if it had no record
      // yet, the last change saved), or with '' when that does not happen within FUEL_SAVE_MS
      ready: function(cb){
        if (!subtle || locked){ cb(''); return; }
        var t0 = Date.now();
        if (!token) dirty = true;
        flush();
        (function wait(){
          if (token && !dirty && !inflight && state === 'idle'){ cb(token); return; }
          if (Date.now() - t0 > FUEL_SAVE_MS){ cb(''); return; }
          if (dirty && !inflight && state === 'idle') flush();
          setTimeout(wait, 100);
        })();
      },
      lock: function(){ locked = true; clearTimeout(timer); dirty = false; if (token){ dropPending(token); dropNotes(token); } },
      // the script's own address part, #<token>.<key>, once it has one
      link: function(){ return token && keyStr ? '#' + token + '.' + keyStr : ''; }
    };
  }
  // The script's link survives a page that Bubble loads anew without it (the language switch loads scriptin again with
  // a new lang and no # part) and a reload: while the page is open, the link is kept in this tab's sessionStorage with
  // the page and the time; a page loading without a link gets it back when it is the same page, loaded within LINK_KEEP_MS, by a
  // reload or from fuel.social itself (Bubble sends only the origin as the referrer). Opening scriptin from elsewhere (a
  // typed address, a bookmark) still starts without a link. Returns the # part to put back, or ''
  var LINK_KEY = 'scriptin.capacitor.link', LINK_KEEP_MS = 5000, startCursor = null;
  // the cursor kept with the link: {line, ch}, or null
  function keptCursor(stored){
    try { var c = JSON.parse(stored || 'null').cur; return c && c.line >= 0 && c.ch >= 0 ? {line:+c.line, ch:+c.ch} : null; } catch (e){ return null; }
  }
  function keptLink(stored, hash, referrer, path, navType, now){
    var o = null;
    try { o = JSON.parse(stored || 'null'); } catch (e){}
    if (!o || !HASH.test(o.link || '') || HASH.test(hash || '') || o.path !== path || !(now - o.at >= 0 && now - o.at <= LINK_KEEP_MS)) return '';
    var same = false;
    try { same = !!referrer && new URL(referrer).origin === window.location.origin; } catch (e){}
    return navType === 'reload' || same ? o.link : '';
  }
  function restoreLink(){
    try {
      var stored = window.sessionStorage.getItem(LINK_KEY);
      var nav = window.performance && window.performance.getEntriesByType ? (window.performance.getEntriesByType('navigation')[0] || {}).type : '';
      var put = keptLink(stored, window.location.hash, document.referrer, window.location.pathname, nav, Date.now());
      if (put) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search + put);
      // the cursor goes back to where it was, too (see makeSync)
      if (put) startCursor = keptCursor(stored);
      return put;
    } catch (e){ return ''; }
  }
  // ?example=1 (the link «Hier ein Beispiel ↗» in the Guide, opened in a new tab): the example scene, from Bubble's App
  // Text scriptin Example, which htmlCapacitor puts in <script type="text/plain" id="smExample"> in the page's language.
  // Only when the address has no script link of its own. It opens like a new script: nothing is saved and no link is
  // made until something is typed, and the copy in this browser is never written with it (see save), so a script
  // without a link in another tab stays as it is. Returns the scene, or ''
  var EXAMPLE = /[?&]example=1(?:&|$)/;
  function exampleText(search, hash, el){
    if (!EXAMPLE.test(search || '') || HASH.test(hash || '') || !el) return '';
    return String(el.textContent || '').replace(/\r\n?/g, '\n').replace(/^\s+|\s+$/g, '');
  }
  function init(){
    var host = document.getElementById('sm-editor');
    if (!host || host.getAttribute('data-ready')) return;
    host.setAttribute('data-ready', '1');
    // Bubble may still rewrite the address while it starts, so the link is taken from here, not read again later
    var example = exampleText(window.location.search, window.location.hash, document.getElementById('smExample'));
    var startLink = example ? '' : restoreLink() || (HASH.test(window.location.hash || '') ? window.location.hash : '');
    if (T.bg) host.style.setProperty('--sm-bg', T.bg);
    if (T.fg) host.style.setProperty('--sm-fg', T.fg);
    if (T.blue) host.style.setProperty('--sm-blue', T.blue);
    if (T.frame) host.style.setProperty('--sm-frame', T.frame);
    if (T.inactive) host.style.setProperty('--sm-inactive', T.inactive);
    var red = T.red || themeRed(); if (red) host.style.setProperty('--sm-red', red);
    var mag = T.magenta || themeMagenta(); if (mag) host.style.setProperty('--sm-magenta', mag);
    // colorType of the current theme (kept as --sm-type for blocks that need a darker colour)
    var typ = T.type || themeType(); if (typ) host.style.setProperty('--sm-type', typ);
    var alt = altBlue(); if (alt) host.style.setProperty('--sm-blue-alt', alt);
    var night = nightBlue(); if (night) host.style.setProperty('--sm-blue-night', night);
    widthStyles();
    var saved = '';
    try { saved = window.localStorage.getItem(STORE_KEY) || ''; } catch (e){}
    if (example) saved = example;
    // An address ending in #<token>.<key> opens a script from the database: start empty and read only until it has arrived
    var linked = !!startLink;
    // The editor grows with its text and has no scroll bar of its own: the browser page has the only one, and CodeMirror 6
    // draws only the lines in and near the window
    var cm = null;
    // Typing: Typewriter on the title page (see applyTyping); cm6compat asks for it on every keystroke, so it is a variable
    var typingOn = 0;
    cm = createEditor(host, {value:linked ? '' : saved, readOnly:linked, lineTokens:function(n, s){ return cm ? lineTokens(n, s) : []; },
      // Typing: Typewriter on; with a text and a cursor in it: not on the title page (its opening --- down to its closing
      // ---), where the text never moves. The title page's end is found as everywhere else: the first --- after line 0
      typewriter:function(st, pos){
        if (typingOn !== 1) return false;
        if (!st) return true;
        var d = st.doc, te = titleEnd(function(k){ return d.line(k + 1).text; }, d.lines);
        return d.lineAt(pos).number - 1 > te;
      },
      // the colour bands behind the text (see cm6compat): slugline bars from frame to frame, cue boxes around the name,
      // shot blocks 16px beyond the text on both sides, transition blocks from 16px before the text to the frame
      bands:function(n, s){
        if (!cm) return null;
        var out = [], w = cm.lineClass(n, 'wrap'), x = cm.lineClass(n, 'text');
        if (/\bsm-l-slug\b/.test(w)) out.push({from:0, to:s.length, cls:'sm-band-slug', z:0, l:'start', r:'end', spaces:true});
        // action: the frame line beside it, in every row as high as the cursor
        else if (/\bsm-l-act\b/.test(w)) out.push({from:0, to:s.length, cls:'sm-band-act', z:0, edge:2, spaces:true});
        // the empty lines between two action paragraphs too, so the line runs on from one to the next
        else if (isBlank(s) && besideAction(n, -1) && besideAction(n, 1)) out.push({cls:'sm-band-act', z:0, edge:2, blank:true});
        // act line: only the command stands on a slugline bar, from the frame line
        if (/\bsm-t-acth\b/.test(x)) out.push({from:0, to:Math.min(ACT_CMD, s.length), cls:'sm-band-slug', z:0, l:'start', r:ACT_PAD});
        if (/\bsm-t-shot\b/.test(x)) out.push({from:0, to:s.length, cls:'sm-band-shot', z:1, l:16, r:16});
        else if (/\bsm-t-trans\b/.test(x)) out.push({from:0, to:s.length, cls:'sm-band-trans', z:1, l:16, r:'end'});
        else if (s.charAt(0) === ','){
          var t = lineTokens(n, s);
          for (var k = 0; k < t.length; k++) if (t[k][2] === 'cm-smcue'){ out.push({from:t[k][0], to:t[k][1], cls:'sm-band-cue', z:1, spaces:true}); break; }
        }
        return out;
      },
      // measured again right here when font, size or line height changed since (no redraw needed: this is the drawing)
      bandBox:function(){ if (BAND.k !== bandKeyNow()) measureBand(true); return BAND; }});
    // Is the nearest paragraph above (d -1) or below (d 1) the empty line n action? What is hidden does not count
    function besideAction(n, d){
      for (var j = n + d, c = cm.lineCount(); j >= 0 && j < c; j += d) if (!hid[j] && !isBlank(line(j))) return /\bsm-l-act\b/.test(cm.lineClass(j, 'wrap'));
      return false;
    }
    // Marks inside line n (text s): see emphRuns; the title page, cues and shots as CodeMirror 5's mode had them
    function lineTokens(n, s){
      var out = [], te = preEnd();
      if (FENCE.test(line(0) || '') && n === 0) return out;
      if (FENCE.test(line(0) || '') && (te < 0 || n < te)){
        var c = cmdOf(s);
        if (!c) return out;
        var at = c.label.length + 1;
        while (at < s.length && s.charAt(at) === ' ') at++;
        if (at < s.length) out.push([at, s.length, c.key === 'size' || c.key === 'lang' || c.key === 'auto' || c.key === 'typing' || c.key === 'mode' ? 'cm-smsetval' : 'cm-smfield']);
        return out;
      }
      if (n === te || isBlank(s)) return out;
      var para = n === 0 || isBlank(line(n - 1)) || n - 1 === te;
      // a cue only with both commas and nothing after them (as isCueLn): ",MARTIN" without its second comma is action,
      // dark and without the cue box
      var ce = para && s.charAt(0) === ',' ? s.indexOf(',', 1) : -1;
      if (ce > 0 && isBlank(s.slice(ce + 1))){
        out.push([0, ce + 1, 'cm-smcue']);
        emphRuns(s, 0, out);
        return out;
      }
      if (para && /^\.s(?=\s|$)/i.test(s)){ out.push([0, 2, 'cm-smshotcmd']); emphRuns(s, 2, out); return out; }
      // the command's underscore is drawn inside its bar (see capacitor.css): the glyph reaches lower than the bar in most fonts
      if (para && ACT.test(s)){ out.push([0, 4, 'cm-smactcmd'], [4, 5, 'cm-smactcmd cm-smactus'], [5, ACT_CMD, 'cm-smactcmd']); emphRuns(s, ACT_CMD, out); return out; }
      // parentheticals: the brackets and what is between them (to the end of the line while the bracket is open); coloured
      // in dialogue lines only (see capacitor.css)
      for (var pr = /\([^()]*\)?/g, pm; (pm = pr.exec(s));) out.push([pm.index, pr.lastIndex, 'cm-smpar']);
      emphRuns(s, 0, out);
      // a recognised @ai command is blue like the export commands, so Enter is known to send it
      var ai = /@ai /i.test(s) ? aiCheck(n, s) : null;
      if (ai) out.push([0, ai.end, 'cm-smai']);
      return out;
    }
    // the marks are drawn now that the editor exists (they need the text); the cursor is in the editor at once
    cm.refresh();
    cm.focus();
    host.smCM = cm;
    // ?dbg in the address: a small box at the bottom left with the build, the cursor line as the text holds it and as
    // the page shows it, and the last keys and inputs (whether they were stopped); for checking a browser by eye
    if (/[?&]dbg\b/.test(location.search)) (function(){
      var box = document.createElement('div'), ev = [];
      box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;max-width:96vw;background:#000;color:#0f0;font:12px/1.4 monospace;padding:6px 8px;white-space:pre-wrap;pointer-events:none';
      document.body.appendChild(box);
      function show(){
        var c = cm.getCursor(), t = line(c.line), dl = cm.view.domAtPos(cm.view.state.doc.line(c.line + 1).from).node, el = dl.nodeType === 1 ? dl : dl.parentNode;
        while (el && !(el.classList && el.classList.contains('cm-line'))) el = el.parentNode;
        var d = el ? el.textContent : '?';
        box.textContent = 'build ' + BUILD + '\ntext ' + JSON.stringify(t) + ' ch ' + c.ch + '\npage ' + JSON.stringify(d) + (d === t ? '  (same)' : '  (DIFFERENT)') + '\n' + ev.slice(-14).join('\n');
      }
      window.addEventListener('keydown', function(e){ if (/^(Meta|Shift|Control|Alt)$/.test(e.key)) return; ev.push('key ' + JSON.stringify(e.key)); }, true);
      window.addEventListener('beforeinput', function(e){
        var r = e.getTargetRanges ? e.getTargetRanges().map(function(g){ return g.startOffset + '-' + g.endOffset; }).join(',') : '';
        var dt = e.dataTransfer ? e.dataTransfer.getData('text/plain') : null;
        ev.push('bi ' + e.inputType + ' data=' + JSON.stringify(e.data) + (dt != null ? ' dt=' + JSON.stringify(dt) : '') + ' r=' + r);
        setTimeout(function(){ ev.push('  stopped=' + e.defaultPrevented); show(); }, 0);
      }, true);
      cm.on('beforeChange', function(_c, ch){ ev.push('chg ' + (ch.origin || '-') + ' ' + ch.from.ch + '-' + ch.to.ch + ' ' + JSON.stringify(ch.text.join('\\n'))); });
      cm.on('changes', function(_c, cs){ cs.forEach(function(c){ ev.push('  done ' + (c.origin || '-') + ' ' + c.from.ch + ' ' + JSON.stringify(c.text.join('\\n')) + ' removed ' + JSON.stringify(c.removed.join('\\n'))); }); setTimeout(show, 0); });
      cm.on('cursorActivity', function(){ setTimeout(show, 0); });
      show();
    })();
    cm.smBand = function(){ return BAND; };
    // The width of transitions in the editor follows the script's language (see transW)
    var transWidth = -1;
    function setTransW(){
      var w = transW(langIn(line, preEnd()));
      if (w === transWidth) return;
      transWidth = w; host.style.setProperty('--sm-trans-w', String(w)); cm.refresh();
    }
    setTransW();
    // With a selection (a completion offered, words marked) the cursor is hidden, so it covers no letter
    cm.on('cursorActivity', function(){ var w = cm.getWrapperElement(), on = cm.somethingSelected(); if (w.classList.contains('sm-has-sel') !== on) w.classList.toggle('sm-has-sel', on); });
    cm.on('changes', function(_cm, list){ if (list.some(function(c){ return c.from.line <= preEnd() + 1; })) setTransW(); });
    var cyc = null, lastAuto = -1, saveTimer = null;
    // Active cue (or transition): plain Up/Down pick names, extensions or transitions only where the writer is working
    // (created with Tab or comma, clicked into, typed in); moving onto a cue with the arrow keys never changes it
    var activeCue = -1, clicked = false;
    // The copy in this browser is written when the page is idle (a long script takes a moment to write), at the latest
    // after a second; on leaving the page at once
    // the example (?example=1) writes no copy until it has become a script of its own, with a link
    function save(){ if (locked || (example && !(sync && sync.link()))) return; try { window.localStorage.setItem(STORE_KEY, cm.getValue()); if (sync) window.localStorage.setItem(NOTES_KEY, sync.notesCopy()); } catch (e){} }
    function saveIdle(){ if (window.requestIdleCallback) window.requestIdleCallback(save, {timeout:1000}); else save(); }
    window.addEventListener('pagehide', save);
    var sync = makeSync(cm, saved, function(){ lockScript(); }, startLink, !!example);
    cm.smSync = sync;
    // Bubble changes the address without the # part when it goes to the current page (the menu Editor, About, Guide sets
    // view=..., a missing lang is added on load): the script's link would be gone from the address bar, and a reload
    // would open the copy in this browser instead of the script. The link is put back at once, in the same history entry
    ['pushState', 'replaceState'].forEach(function(name){
      var orig = window.history && window.history[name];
      if (typeof orig !== 'function') return;
      window.history[name] = function(st, title, url){
        var r = orig.apply(window.history, arguments), link = sync.link();
        if (link && window.location.hash !== link){
          try { window.history.replaceState.orig.call(window.history, window.history.state, '', window.location.pathname + window.location.search + link); } catch (e){}
        }
        return r;
      };
      window.history[name].orig = orig;
    });
    // Bubble may also use history functions it kept before the editor started; a light check twice a second puts the
    // link back in that case too
    // link back too; the same check keeps the link in sessionStorage up to date, so it is there however the page goes
    setInterval(function(){
      var link = sync.link(), rs = window.history.replaceState.orig || window.history.replaceState;
      if (link && window.location.hash !== link){ try { rs.call(window.history, window.history.state, '', window.location.pathname + window.location.search + link); } catch (e){} }
      keepLink();
    }, 500);
    window.addEventListener('pagehide', function(){ sync.flush(); keepLink(); });
    // the link, its page and the time go into this tab's sessionStorage while the page is open (see keptLink)
    function keepLink(){
      var link = sync.link();
      try { if (link) window.sessionStorage.setItem(LINK_KEY, JSON.stringify({link:link, path:window.location.pathname, at:Date.now(), cur:cm.getCursor()})); else window.sessionStorage.removeItem(LINK_KEY); } catch (e){}
    }
    // ---- /fuel: confirm, publish, lock ----
    // The first Enter on /fuel NAME shows the confirmation below the line; any other key (or leaving the line) takes it
    // away. The second Enter makes the editor read only, saves the last change and hands the scene to Bubble
    // (bubble_fn_fuel with the six values and the host code as JSON, once Bubble has said yes to the code, see hostAsk).
    // Bubble answers with window.smFueled('yes'|'no'): yes locks the script,
    // no gives it back. Without any answer the editor gives itself back after FUEL_WAIT_MS and says so below the line.
    // Bubble shows the progress, the QR code and its own error in a popup
    var locked = false, fuelSt = 'idle', fuelLn = -1, fuelTimer = null, fuelBox = null, fuelOwn = false, fuelTry = 0;
    // ---- Host code (see HOST_CODE_KEY) ----
    // hostOk: null until Bubble has answered, then true or false. The code is asked about once when the page has loaded
    // (that is when a new device is noted for it) and again on every /fuel
    // hostKnown: Bubble said yes to this very code the last time (kept in this browser as HOST_OK_KEY). It only lets the
    // placeholder of an empty script show at once, before the answer of this visit is in; /fuel goes by hostOk alone
    var hostCode = '', hostDevice = '', hostOk = null, hostKnown = false, hostWait = [], hostTimer = null, hostTries = 0;
    // hostReads: the AI credits left on the code (null: not known), shown in the placeholder when there are any. Only
    // with credits is @ a command (see aiOn); without them it is a plain character
    var hostReads = null, aiWasOn = null;
    (function(){
      var stored = '';
      try { stored = window.localStorage.getItem(HOST_CODE_KEY) || ''; } catch (e){}
      hostCode = hostCodeFrom(window.location.search, stored);
      if (hostCode && hostCode !== stored){ try { window.localStorage.setItem(HOST_CODE_KEY, hostCode); } catch (e){} }
      try { hostDevice = window.localStorage.getItem(HOST_DEVICE_KEY) || ''; } catch (e){}
      if (!HOST_DEVICE.test(hostDevice)){ hostDevice = hostDeviceNew(); try { window.localStorage.setItem(HOST_DEVICE_KEY, hostDevice); } catch (e){} }
      try { hostKnown = !!hostCode && window.localStorage.getItem(HOST_OK_KEY) === hostCode; } catch (e){}
      try { var kr = (window.localStorage.getItem(HOST_READS_KEY) || '').split('|'); if (hostKnown && kr[0] === hostCode && /^\d+$/.test(kr[1] || '')) hostReads = Number(kr[1]); } catch (e){}
    })();
    aiWasOn = !!hostCode && hostReads > 0;
    // A new count of credits (from Bubble or the relay); null forgets it
    function hostSetReads(n){
      hostReads = n === null || isNaN(n) ? null : Math.max(0, Math.floor(n));
      try { if (hostReads !== null && hostCode) window.localStorage.setItem(HOST_READS_KEY, hostCode + '|' + hostReads); else window.localStorage.removeItem(HOST_READS_KEY); } catch (e){}
      hostHint(); aiOnCheck();
    }
    // @ai works only with a host code Bubble has not refused and credits left on it
    function aiOn(){ return !!hostCode && hostOk !== false && hostReads > 0; }
    // when that changes, commands already in the script turn blue or plain at once
    function aiOnCheck(){ var on = aiOn(); if (on !== aiWasOn){ aiWasOn = on; aiComp = null; refresh(); cm.refresh(); } }
    // Asks Bubble about the code; cb (if any) gets true or false with the answer. False when Bubble cannot be asked
    // (the bridge is not there, or not yet); cb then stays in line for the next answer
    function hostAsk(cb){
      if (cb) hostWait.push(cb);
      var fn = window.bubble_fn_hostCode;
      if (!hostCode || typeof fn !== 'function') return false;
      fn(hostCode + '|' + hostDevice); return true;
    }
    // Bubble's answer: 'yes' or 'no', and with a yes the code's AI reads (any number format; empty means none). Without the
    // second value (an older Bubble workflow) the count known so far stays
    window.smHostCode = function(ok, reads){
      hostOk = String(ok).trim() === 'yes';
      try { if (hostOk && hostCode) window.localStorage.setItem(HOST_OK_KEY, hostCode); else window.localStorage.removeItem(HOST_OK_KEY); } catch (e){}
      if (!hostOk) hostSetReads(null);
      else if (reads !== undefined && reads !== null){ var d = String(reads).replace(/[^\d]/g, ''); hostSetReads(d ? Number(d) : 0); }
      var w = hostWait; hostWait = [];
      w.forEach(function(cb){ cb(hostOk); });
      hostHint(); aiOnCheck();
    };
    // Once Bubble has said yes to the code, an empty script says so where the first letter will go: a placeholder in
    // the script's own type and in the inactive colour (grey, as placeholders are). With the cursor on its line it
    // stands a space after the cursor; with the cursor elsewhere (in the title page, Cmd+Option+9) it starts where the
    // cursor was, at the left edge like every other line. It is no text (not saved, not exported, the cursor stays where it is) and goes with the first
    // character typed; a script emptied again shows it again. A yes from the last visit shows it at once (hostKnown),
    // so it is there before anyone types; a no in this visit's answer takes it away again
    var hintLn = -1, hintCur = false, hintText = '';
    function hostHint(){
      var ln = -1, cur = false, t = hostReads > 0 ? fuelSay(hostReads === 1 ? 'readyAi1' : 'readyAi', {n:hostReads}) : fuelSay('ready');
      if ((hostOk === true || (hostOk === null && hostKnown)) && !locked && scriptEmpty()){
        var c = cm.getCursor().line;
        cur = c > preEnd();
        ln = cur ? c : cm.lastLine();
        if (ln <= preEnd()) ln = -1; // never on the closing --- itself
      }
      if (ln === hintLn && cur === hintCur && t === hintText) return;
      hintLn = ln; hintCur = cur; hintText = t;
      cm.setLineMark(ln, cur ? 'sm-ready sm-ready-cur' : 'sm-ready', ln < 0 ? null : {'data-ready': t});
    }
    cm.on('changes', hostHint);
    cm.on('cursorActivity', hostHint);
    // Bubble may not have made bubble_fn_hostCode yet while the page loads, so it is tried again for a while
    function hostTell(){
      clearTimeout(hostTimer);
      if (!hostCode || hostOk !== null) return;
      if (!hostAsk(null) && hostTries++ < 40) hostTimer = setTimeout(hostTell, 250);
    }
    hostTell();
    cm.smHost = function(){ return {code:hostCode, device:hostDevice, ok:hostOk}; };
    // fuel.social slanted and never broken, as in About (<slanted class="url">); Terms of Use and Privacy Policy as
    // underlined links that open in a new tab, as below the input on m_join. A link never takes the focus (no Tab stop,
    // a press on it keeps the focus in the editor), so the next Enter still publishes and does not open the link again;
    // the click itself neither moves the cursor nor takes the confirmation away (the block ignores the editor's events)
    // bad: a note that says /fuel did not work (no access link, a refused one, fuel.social not reached) is drawn in the
    // theme's colorRed (--sm-red, which follows the script's mode like the blue), and so are its /fuel line and that
    // line's ↵ in the margin while the note shows; the confirmation stays blue
    function fuelMark(ln){
      if (!cmdLayer) return;
      [].forEach.call(cmdLayer.children, function(el){ el.classList.remove('sm-fuel-bad'); });
      if (ln < 0) return;
      for (var k = 0; k < cmdStarts.length; k++) if (cmdStarts[k].line === ln && cmdLayer.children[k]) cmdLayer.children[k].classList.add('sm-fuel-bad');
    }
    // takes the note away, and the red with it
    function fuelClear(){ cm.setBelow(-1, null); fuelMark(-1); }
    function fuelNote(ln, parts, bad){
      if (!fuelBox){
        fuelBox = document.createElement('div'); fuelBox.className = 'sm-fuel-note'; fuelBox.contentEditable = 'false';
        fuelBox.addEventListener('mousedown', function(e){ if (e.target && e.target.closest && e.target.closest('a')) e.preventDefault(); });
      }
      fuelBox.textContent = '';
      fuelBox.classList.toggle('sm-fuel-bad', !!bad);
      parts.forEach(function(p){
        if (p.k === 'url'){ var u = document.createElement('span'); u.className = 'sm-fuel-url'; u.textContent = p.s; fuelBox.appendChild(u); }
        else if (p.k === 'link'){
          var a = document.createElement('a'); a.className = 'sm-fuel-link'; a.href = fuelLegalUrl(p.doc);
          a.target = '_blank'; a.rel = 'noopener noreferrer'; a.tabIndex = -1; a.textContent = p.s; fuelBox.appendChild(a);
        }
        else if (p.k === 'mail'){
          var ml = document.createElement('a'); ml.className = 'sm-fuel-link'; ml.href = 'mailto:' + p.s + '?subject=' + encodeURIComponent(HOST_MAIL_SUBJECT);
          ml.tabIndex = -1; ml.textContent = p.s; fuelBox.appendChild(ml);
        }
        else fuelBox.appendChild(document.createTextNode(p.s));
      });
      cm.setBelow(ln, fuelBox, bad ? 'sm-fuel-bad-line' : '');
      fuelMark(bad ? ln : -1);
    }
    function fuelHide(){ if (fuelSt === 'confirm' || fuelSt === 'error') fuelSt = 'idle'; fuelClear(); }
    function fuelConfirm(ln){
      var sc = fuelScene(cm.getValue());
      var keys = isMac() ? 'Cmd+Option+9' : 'Ctrl+Shift+9';
      var key = sc.title && sc.author ? 'both' : sc.title ? 'title' : sc.author ? 'name' : 'none';
      fuelSt = 'confirm'; fuelLn = ln;
      fuelNote(ln, fuelParts(key, {title:sc.title, author:sc.author, keys:keys}));
    }
    function fuelEnter(ln){
      if (locked || fuelSt === 'sending') return;
      // without a host code, or with one the server has refused, the note says so and nothing is sent.
      // A refused code is asked about again meanwhile (it may have been switched on since), for the next Enter
      if (!hostCode || hostOk === false){
        fuelSt = 'error'; fuelLn = ln; fuelNote(ln, fuelParts(hostCode ? 'badcode' : 'invite'), true);
        if (hostCode) hostAsk(null);
        return;
      }
      if (fuelSt === 'confirm' && fuelLn === ln){ fuelSend(ln); return; }
      fuelConfirm(ln);
    }
    function fuelSend(ln){
      var role = CMD_FUEL.exec(line(ln))[1].trim(), my = ++fuelTry;
      fuelSt = 'sending'; fuelLn = ln; fuelClear();
      cm.setOption('readOnly', true);
      clearTimeout(fuelTimer);
      fuelTimer = setTimeout(function(){ fuelFail(true); }, FUEL_WAIT_MS);
      sync.ready(function(token){
        if (fuelSt !== 'sending' || my !== fuelTry) return;
        if (!token){ fuelFail(true); return; }
        var sc = fuelScene(cm.getValue()), fn = window.bubble_fn_fuel;
        if (typeof fn !== 'function'){ fuelFail(true); return; }
        // The code is asked about once more (it may have been switched off since the page loaded): no says so below the
        // line and sends nothing. A page without the bridge sends at once; the server refuses a bad code there.
        // An answer that comes after this try has ended (timer, a later try) is not for it
        var go = function(ok){
          if (fuelSt !== 'sending' || my !== fuelTry) return;
          if (ok === false){ fuelFail('badcode'); return; }
          fn(JSON.stringify({token:token, role:role, scene_text:sc.scene, language:sc.language, title:sc.title, author:sc.author, code:hostCode}));
        };
        if (!hostAsk(go)){ hostWait = hostWait.filter(function(f){ return f !== go; }); go(null); }
      });
    }
    // say: true for the "couldn't be reached" note, the key of another note (badcode), or false for none
    function fuelFail(say){
      clearTimeout(fuelTimer);
      if (locked) return;
      cm.setOption('readOnly', false);
      if (say && fuelLn >= 0 && fuelLn < cm.lineCount()){ fuelSt = 'error'; fuelNote(fuelLn, fuelParts(say === true ? 'error' : say), true); }
      else { fuelSt = 'idle'; fuelClear(); }
    }
    // ---- /mp4: the scene typed out as a video (src/mp4.js), downloaded as <title>.mp4 ----
    // Nothing is published or locked. While the video is made, the share done shows below the /mp4 line (in the place
    // and the look of the /fuel confirmation); the script can be edited meanwhile, a second /mp4 waits for the first.
    // Colours from the script's mode (the --sm-* the editor is drawn with), the font the editor's text uses
    var mp4Busy = false, mp4Box = null, mp4Shown = false, mp4Timer = null;
    function mp4Note(ln, s){
      if (!mp4Box){ mp4Box = document.createElement('div'); mp4Box.className = 'sm-fuel-note sm-mp4-note'; mp4Box.contentEditable = 'false'; }
      mp4Box.textContent = s;
      if (ln >= 0){ cm.setBelow(ln, mp4Box); mp4Shown = true; }
    }
    // Takes the note away, unless the /fuel confirmation has taken its place meanwhile
    function mp4Hide(){ clearTimeout(mp4Timer); if (mp4Shown && mp4Box && mp4Box.isConnected) cm.setBelow(-1, null); mp4Shown = false; }
    function mp4Colors(){
      var cs = getComputedStyle(host), v = function(n, d){ return cs.getPropertyValue('--sm-' + n).trim() || d; };
      return {bg:v('bg', '#F9F9F9'), fg:v('fg', '#1C2F42'), frame:v('frame', '#E2E2E2'), inactive:v('inactive', '#929BA4'), blue:v('blue', '#009ECE')};
    }
    function exportMp4(text, ln){
      if (mp4Busy) return;
      var sc = mp4Scene(text);
      if (!sc.els.length) return;
      mp4Busy = true; clearTimeout(mp4Timer);
      mp4Note(ln, mp4Say('busy', 0));
      var family = getComputedStyle(cm.getInputField()).fontFamily || "'GTPressuraMonoRegular', monospace", kit = null;
      loadMp4Kit().then(function(k){ kit = k; return k.supported(); }).then(function(ok){
        if (!ok){ var e = new Error('mp4: no H.264 encoder'); e.unsupported = true; throw e; }
        return kit.render(sc, {colors:mp4Colors(), family:family, progress:function(p){ if (mp4Box) mp4Box.textContent = mp4Say('busy', p); }});
      }).then(function(blob){
        var a = document.createElement('a'), url = URL.createObjectURL(blob);
        a.href = url; a.download = fileName(sc.title, 'mp4'); document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
        mp4Hide();
      }).catch(function(e){
        if (window.console) console.error('scriptin MP4 export failed', e);
        if (mp4Shown && mp4Box && mp4Box.isConnected) mp4Box.textContent = mp4Say(e && e.unsupported ? 'unsupported' : 'error');
        mp4Timer = setTimeout(mp4Hide, 10000);
      }).then(function(){ mp4Busy = false; });
    }
    // Locked: the /fuel line is emptied, Cmd+Z cannot go back past it, the copy in this browser is gone (scriptin without
    // a link opens empty), and nothing is saved any more. Still possible: moving, selecting, copying, views, showing and
    // hiding notes, page and scene numbers and the title page, the Mode setting (it only changes colours), and the
    // exports: a new paragraph takes only what is on the way to /pdf, /txt or /fdx (see lockedExtra and the check at the
    // end of init). lockedText is the text as published, with later Mode and title page changes
    var lockedText = null, lockedNext = null;
    function lockScript(){
      clearTimeout(fuelTimer);
      if (fuelSt === 'sending' && fuelLn >= 0 && fuelLn < cm.lineCount() && CMD_FUEL.test(line(fuelLn))){ fuelOwn = true; try { put('', {line:fuelLn, ch:0}, {line:fuelLn, ch:line(fuelLn).length}); } finally { fuelOwn = false; } }
      locked = true; fuelSt = 'locked'; fuelClear();
      lockedText = cm.getValue(); lockedNext = null;
      cm.clearHistory();
      clearTimeout(saveTimer);
      try { window.localStorage.removeItem(STORE_KEY); window.localStorage.removeItem(NOTES_KEY); } catch (e){}
      sync.lock();
      cm.setOption('readOnly', false);
    }
    window.smFueled = function(ok){
      if (locked) return;
      // a late yes still locks: the server has published and locked the script
      if (String(ok).trim() === 'yes') lockScript();
      else if (fuelSt === 'sending') fuelFail(false);
    };
    cm.smLocked = function(){ return locked; };
    cm.smFuelScene = fuelScene;
    cm.smFuelSay = fuelSay;
    cm.smFuelLegalUrl = fuelLegalUrl;
    cm.smMp4Scene = mp4Scene; cm.smMp4Say = mp4Say; cm.smFileName = fileName;
    cm.smKeptLink = keptLink;
    cm.smExampleText = exampleText;
    cm.smKeptCursor = keptCursor;
    // While publishing nothing changes the text (once locked, see the check at the end of init)
    cm.on('beforeChange', function(_cm, ch){
      if (fuelOwn || locked || fuelSt !== 'sending') return;
      if ((ch.origin || '') === 'setValue') return;
      ch.cancel();
    });
    // Never two spaces in a row (see the space rule in the beforeChange checks below): print puts words one space apart.
    // A space next to a space is swallowed here, at the key, and at the input, so the browser never draws it in the page
    // first (a space it had drawn and CodeMirror then refused could stay on the screen); Safari's "period with double
    // space" (it replaces the space before the cursor with ". ", insertReplacementText) is stopped the same way
    function spaceBeside(){
      var c = cm.getCursor(), s = line(c.line);
      return (c.ch > 0 && /\s/.test(s.charAt(c.ch - 1))) || /\s/.test(s.charAt(c.ch));
    }
    host.addEventListener('keydown', function(e){
      if (e.key !== ' ' || e.metaKey || e.ctrlKey || e.altKey || e.isComposing || !cm.hasFocus() || cm.somethingSelected()) return;
      if (spaceBeside()){ e.preventDefault(); e.stopPropagation(); }
    }, true);
    host.addEventListener('beforeinput', function(e){
      if (e.isComposing || cm.somethingSelected()) return;
      var t = e.inputType === 'insertText' ? e.data : e.inputType === 'insertReplacementText' && e.dataTransfer ? e.dataTransfer.getData('text/plain') : null;
      if (!t || !/^\.?\s+$/.test(t) || (e.inputType === 'insertText' && !isBlank(t))) return;
      var c = cm.getCursor(), s = line(c.line);
      if (e.inputType === 'insertText' ? spaceBeside() : c.ch > 0 && /\s/.test(s.charAt(c.ch - 1))){
        e.preventDefault(); e.stopPropagation();
        // Safari has already selected the space it meant to replace and leaves it selected: the cursor goes back
        if (e.inputType === 'insertReplacementText'){
          var back = function(){ if (cm.somethingSelected() && cm.getCursor().line === c.line) cm.setCursor(c); };
          setTimeout(back, 0); setTimeout(back, 50);
        }
      }
    }, true);
    // ---- @ai (see AI_URL and the scriptin @ai protocol) ----
    // Typing @ at the start of an empty paragraph completes to @AI NOTES; Up/Down then step to @AI PROOF and back (like
    // .t), Backspace takes the completion back to a plain @. An @ anywhere else (the end of a line, anna@) stays as typed.
    // Enter on a recognised (blue) command sends the whole script, the command taken out, with the host code and this
    // browser's device id: the relay uses one of the code's reads. For NOTES the ones this script has been given before go
    // along (said), so they are not given twice. The command becomes the AI paragraph and the answer streams into it; its
    // label shows the credits left. All of it is one step for Cmd+Z. One request at a time. Without a
    // host code or credits @ is a plain character (see aiOn). When the credits were used up elsewhere in the meantime, or the
    // relay cannot be reached, the command comes back and a note below it says so
    var aiBusy = false, aiComp = null, aiBox = null, aiShown = false, aiLn = -1, aiSeq = 0, AI_WAIT_MS = 120000;
    var AI_TEXT = {
      en:{error:'The AI couldn’t be reached. Press Enter to try again.', busy:'One moment: the AI is still answering.'},
      de:{error:'Die KI ist nicht erreichbar. Drück Enter, um es noch einmal zu versuchen.', busy:'Einen Moment: Die KI antwortet noch.'},
      it:{error:'L’IA non è raggiungibile. Premi Invio per riprovare.', busy:'Un momento: l’IA sta ancora rispondendo.'}
    };
    function aiSay(key){ return (AI_TEXT[uiLang()] || AI_TEXT.en)[key]; }
    // A recognised command on line ln if its text were s (the line itself, or the line about to be): {cmd, end}, or null.
    // Alone in a paragraph of its own below the title page, not in a locked script, and only with something to read: any
    // text below the title page, as for /txt and /fdx (see exportContent)
    function aiReady(ln, s){
      return (s === line(ln) ? exportReadyAll() : exportContent(function(k){ return k === ln ? s : line(k); }, cm.lineCount(), preEnd())).txt;
    }
    function aiCheck(ln, s){
      if (!aiOn() || locked || ln <= preEnd() || ln >= cm.lineCount() || !paraStart(ln)) return null;
      var m = AI_CMD.exec(s);
      return m && (ln + 1 >= cm.lineCount() || isBlank(line(ln + 1))) && aiReady(ln, s) ? {cmd:m[1].toLowerCase(), end:4 + m[1].length} : null;
    }
    function aiCmdOn(ln){ return aiCheck(ln, line(ln)); }
    // the commands line ln can hold, in the order Up/Down step through them
    function aiChoices(ln){ return AI_CMDS.filter(function(c){ return !!aiCheck(ln, '@AI ' + c); }); }
    // @ typed alone at the start of an empty paragraph: completed to the first command that place allows
    function aiComplete(at){
      var ln = at.line, list;
      if (cm.somethingSelected() || at.ch !== 0 || line(ln) !== '@' || !(list = aiChoices(ln)).length) return;
      put('AI ' + list[0], {line:ln, ch:1});
      caret(ln, 4 + list[0].length);
      aiComp = {ln:ln, v:cm.version()};
    }
    // the completion just made, with the cursor still at its end and nothing changed since: the command, or null
    function aiFresh(){
      if (!aiComp || cm.somethingSelected() || aiComp.v !== cm.version()) return null;
      var c = cm.getCursor(), ac = c.line === aiComp.ln ? aiCmdOn(c.line) : null;
      return ac && c.ch === ac.end ? ac : null;
    }
    function aiArrow(dir){
      var ac = aiFresh();
      if (!ac) return false;
      var list = aiChoices(aiComp.ln), now = ac.cmd.toUpperCase(), next = list[(list.indexOf(now) + dir + list.length) % list.length];
      put('@AI ' + next, {line:aiComp.ln, ch:0}, {line:aiComp.ln, ch:ac.end});
      caret(aiComp.ln, 4 + next.length);
      aiComp.v = cm.version();
      return true;
    }
    function aiUncomplete(){
      var ac = aiFresh();
      if (!ac) return false;
      put('@', {line:aiComp.ln, ch:0}, {line:aiComp.ln, ch:ac.end});
      caret(aiComp.ln, 1);
      aiComp = null;
      return true;
    }
    // the note below a command line (in the place and look of the /fuel notes); it goes with the next change or
    // when the cursor leaves the line
    function aiNote(ln, key){
      if (!aiBox){ aiBox = document.createElement('div'); aiBox.className = 'sm-fuel-note sm-ai-note'; aiBox.contentEditable = 'false'; }
      aiBox.textContent = aiSay(key);
      cm.setBelow(ln, aiBox); aiShown = true; aiLn = ln;
    }
    function aiHide(){ if (aiShown && aiBox && aiBox.isConnected) cm.setBelow(-1, null); aiShown = false; aiLn = -1; }
    cm.on('changes', function(_c, list){ if (aiShown && list.some(function(c){ return !/^\*ai/.test(c.origin || ''); })) aiHide(); });
    cm.on('cursorActivity', function(){ if (aiShown && cm.getCursor().line !== aiLn) aiHide(); });
    function aiSend(ln, ac){
      if (aiBusy){ aiNote(ln, 'busy'); return; }
      aiHide();
      // the answer is a note: it shows in the whole script with the notes on
      if (view !== 1) setView(1);
      if (notesOff) toggleNotes();
      var s = line(ln), n = cm.lineCount(), te = preEnd(), L = [], code = langIn(line, te).code;
      for (var k = 0; k < n; k++) L.push(k === ln ? '' : line(k));
      var script = L.join('\n');
      var id = ++aiSeq, st = {cmd:ac.cmd, code:code, label:aiLabel(ac.cmd, null, code), origin:'*ai' + id, raw:'', done:'', stop:null, err:false, wrote:false, over:false, timer:null, mark:null, reader:null};
      aiBusy = true; aiComp = null;
      // the command becomes the AI paragraph; the cursor goes to the end of the paragraph above
      cm.operation(function(){
        cm.replaceRange(st.label, {line:ln, ch:0}, {line:ln, ch:s.length}, st.origin);
        st.mark = cm.markText({line:ln, ch:0}, {line:ln, ch:st.label.length}, {inclusiveLeft:true, inclusiveRight:true});
        var pl = ln - 1;
        while (pl > te && isBlank(line(pl))) pl--;
        if (pl > te) caret(pl, line(pl).length); else caret(ln, 0);
      });
      st.timeout = setTimeout(function(){ if (st.reader && st.reader.cancel) try { st.reader.cancel(); } catch (e){} aiFail(st, 'error'); }, AI_WAIT_MS);
      var env = /^\/version-test(\/|$)/.test(window.location.pathname || '') ? 'test' : 'live';
      // language: the answer comes in the Language set on the title page. Without one nothing is sent, and it comes in
      // the language the script is written in
      var ask = {env:env, code:hostCode, device:hostDevice, command:ac.cmd, scope:'script', script:script};
      if (preValue(line, te, 'lang') !== null) ask.language = code;
      if (ac.cmd === 'notes') ask.said = sync.notes();
      var body = JSON.stringify(ask);
      if (typeof window.fetch !== 'function'){ aiFail(st, 'error'); return; }
      window.fetch(AI_URL, {method:'POST', headers:{'Content-Type':'application/json'}, body:body}).then(function(r){
        if (st.over) return;
        if (!r.ok || !r.body){ if (r.status === 402) hostSetReads(0); aiFail(st, r.status === 402 ? 'noreads' : 'error'); return; }
        var left = r.headers && r.headers.get ? r.headers.get('X-AI-Left') : null;
        if (left !== null && left !== '' && !isNaN(Number(left))){ hostSetReads(Number(left)); aiRelabel(st, aiLabel(st.cmd, Number(left), st.code)); }
        return aiRead(st, r.body.getReader());
      }).catch(function(e){
        if (window.console) console.error('scriptin @ai failed', e);
        aiFail(st, 'error');
      });
    }
    // the stream (Anthropic's server-sent events, passed through by the relay): text arrives as content_block_delta
    function aiRead(st, reader){
      st.reader = reader;
      var dec = new window.TextDecoder(), buf = '';
      function pump(){
        return reader.read().then(function(r){
          if (st.over) return;
          if (r.done){ aiFinish(st); return; }
          if (!st.mark.find()){ try { reader.cancel(); } catch (e){} aiEnd(st); return; }
          buf += dec.decode(r.value, {stream:true});
          var lines = buf.split('\n');
          buf = lines.pop();
          lines.forEach(function(l){
            if (l.indexOf('data:') !== 0) return;
            var d;
            try { d = JSON.parse(l.slice(5)); } catch (e){ return; }
            if (d.type === 'content_block_delta' && d.delta && d.delta.type === 'text_delta') st.raw += d.delta.text || '';
            else if (d.type === 'message_delta' && d.delta && d.delta.stop_reason) st.stop = d.delta.stop_reason;
            else if (d.type === 'error') st.err = true;
          });
          if (!st.timer) st.timer = setTimeout(function(){ st.timer = null; if (!st.over) aiWrite(st, aiText(st)); }, 60);
          return pump();
        });
      }
      return pump();
    }
    // where the answer begins: right after the label (and the line break after it)
    function aiTextFrom(st, pos){ return cm.posFromIndex(cm.indexFromPos(pos.from) + st.label.length); }
    // puts text into the AI paragraph after its label: only what is new when it goes on from what is there
    function aiWrite(st, text){
      var pos = st.mark && st.mark.find();
      if (!pos || !text) return;
      if (st.done && text.indexOf(st.done) === 0){
        if (text.length > st.done.length) cm.replaceRange(text.slice(st.done.length), pos.to, null, st.origin);
      } else cm.replaceRange('\n' + text, aiTextFrom(st, pos), pos.to, st.origin);
      st.done = text; st.wrote = true;
    }
    function aiRelabel(st, label){
      var pos = st.mark && st.mark.find();
      if (!pos) return;
      var to = {line:pos.from.line, ch:pos.from.ch + st.label.length};
      if (cm.getRange(pos.from, to) !== st.label) return;
      cm.replaceRange(label, pos.from, to, st.origin);
      st.label = label;
    }
    // the answer as it goes into the AI paragraph so far, below an en dash on a line of its own (the chapters
    // of NOTES and the findings of a proof one below the other, see aiChapters and aiFindings)
    function aiText(st){ var t = aiClean(st.raw); t = st.cmd === 'proof' ? aiFindings(t) : aiChapters(t); return t ? '–\n' + t : ''; }
    function aiFinish(st){
      clearTimeout(st.timer); st.timer = null;
      var text = aiText(st);
      if (!text){ aiFail(st, 'error'); return; }
      if (st.stop === 'max_tokens' || st.err) text = aiWhole(text);
      st.done = '';
      aiWrite(st, text);
      aiEnd(st);
      // remembered from now on, also when its paragraph is deleted or taken back
      if (st.cmd === 'notes') sync.addNotes(text.replace(/^–\n/, ''));
    }
    function aiEnd(st){
      st.over = true;
      clearTimeout(st.timer); clearTimeout(st.timeout);
      if (st.mark) st.mark.clear();
      aiBusy = false;
    }
    // Nothing came: the AI paragraph becomes the command again, with a note below it. Some text came
    // before it broke off: it stays, without its unfinished last sentence. No credits left (used up elsewhere in the
    // meantime): the AI paragraph stays, blue, and its label says so where the credits left would stand
    // (/AI NOTES · no credits left/); Cmd+Z brings the command back
    function aiFail(st, key){
      if (st.over) return;
      if (st.wrote){ st.err = true; aiFinish(st); return; }
      if (key === 'noreads' && st.mark && st.mark.find()){ aiRelabel(st, aiLabel(st.cmd, 0, st.code)); aiEnd(st); return; }
      var pos = st.mark && st.mark.find(), back = -1;
      if (pos){
        cm.replaceRange('@AI ' + st.cmd.toUpperCase(), {line:pos.from.line, ch:0}, pos.to, st.origin);
        back = pos.from.line;
      }
      aiEnd(st);
      if (back >= 0){ caret(back, line(back).length); if (key) aiNote(back, key); }
    }
    // ---- ↑ in the left margin beside each finding of a proof (see jumpLayer): a press puts the cursor on the words it quotes and selects them for a moment
    // (the selection shows them in blue). Only where those words are still in the script, below the title page and outside the AI paragraphs; a
    // finding whose words have been corrected gets none. The mark is not text: never saved, printed or exported ----
    var jumpMemo = {};
    function aiQuotes(s){ var out = [], re = /"([^"]{2,})"|“([^”]{2,})”|„([^“”]{2,})[“”]|«([^»]{2,})»/g, m; while ((m = re.exec(s))) out.push((m[1] || m[2] || m[3] || m[4]).trim()); return out; }
    // where the first quoted words of a finding on line n stand in the script: {line, ch, len}, or null. Only the first:
    // it is what is wrong; later ones are the correction or what it is compared with
    function aiJumpAt(n){
      var s = line(n);
      if (isBlank(s) || /^\s*–\s*$/.test(s)) return null;
      var h = paraHead(n);
      if (h === n || !/^\/ai proof\b/i.test(line(h))) return null;
      var key = cm.version() + '|' + n;
      if (jumpMemo.k === key) return jumpMemo.r;
      var qs = aiQuotes(s).slice(0, 1), r = null, te = preEnd(), N = cm.lineCount();
      for (var q = 0; q < qs.length && !r; q++){
        var head = 0;
        for (var i = te + 1; i < N && !r; i++){
          if (i === 0 || isBlank(line(i - 1)) || i - 1 === te) head = i;
          if (AI_PARA.test(line(head))) continue;
          var at = line(i).indexOf(qs[q]);
          if (at >= 0) r = {line:i, ch:at, len:qs[q].length};
        }
      }
      jumpMemo = {k:key, r:r};
      return r;
    }
    function aiJumpTo(n){
      var r = aiJumpAt(n);
      if (!r) return;
      if (view !== 1) setView(1);
      var a = {line:r.line, ch:r.ch}, b = {line:r.line, ch:r.ch + r.len};
      cm.focus();
      cm.setSelection(a, b);
      setTimeout(function(){
        var sel = cm.listSelections()[0];
        if (sel && CodeMirror.cmpPos(sel.anchor, a) === 0 && CodeMirror.cmpPos(sel.head, b) === 0) cm.setCursor(a);
      }, 1500);
    }
    cm.smAiJump = aiJumpTo;
    cm.smAi = function(){ return {busy:aiBusy}; };
    // The confirmation (or the error) goes away with any other key, when the cursor leaves the line or the text changes
    host.addEventListener('keydown', function(e){
      if (fuelSt !== 'confirm' && fuelSt !== 'error') return;
      if (/^(Shift|Meta|Alt|Control|CapsLock)$/.test(e.key)) return;
      if (e.key === 'Enter' && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) return;
      fuelHide();
    }, true);
    cm.on('cursorActivity', function(){ if ((fuelSt === 'confirm' || fuelSt === 'error') && cm.getCursor().line !== fuelLn) fuelHide(); });
    cm.on('changes', function(){ if (fuelSt === 'confirm' || fuelSt === 'error') fuelHide(); });
    // Slugline bars, shot blocks and the cursor get the same band height as cue blocks and selections (the text's own box inside the line)
    // Every band and the cursor: from the row's top plus gap, h high (the line's height and the descenders' reach)
    var BAND = {gap:0, h:cm.defaultTextHeight(), k:''};
    // the line height as the stylesheet sets it now (CodeMirror's own measure can be older in Safari)
    function lineH(){ var cs = getComputedStyle(cm.getInputField()); return parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) || cm.defaultTextHeight(); }
    // what the bands depend on: font, size, line height, fonts loaded
    function bandKeyNow(){ var cs = getComputedStyle(cm.getInputField()); return cs.fontFamily + '|' + cs.fontSize + '|' + cs.lineHeight + '|' + (document.fonts ? document.fonts.status + document.fonts.size : ''); }
    function measureBand(quiet){
      // a drawn line with text on one row (hidden lines at the top have no height, wrapped ones several rows)
      var sp = null, cand = host.querySelectorAll('.cm-line:not(.sm-gone) > .sm-in');
      for (var q = 0; q < cand.length && !sp; q++) { var hq = cand[q].parentNode.getBoundingClientRect().height; if (hq && hq < 1.5 * lineH()) sp = cand[q]; }
      if (!sp) return;
      var r = sp.getBoundingClientRect(), lr = sp.parentNode.getBoundingClientRect();
      if (!r.height) return;
      host.style.setProperty('--sm-lh', lineH() + 'px');
      // Single spaced: the font's text box (r) can be taller than the line; bars and the cursor take the line's height,
      // and --sm-inset is how far the text box reaches beyond the line above and below
      var lh = lineH();
      host.style.setProperty('--sm-band', Math.min(r.height, lh) + 'px');
      host.style.setProperty('--sm-gap', Math.max(0, r.top - lr.top) + 'px');
      host.style.setProperty('--sm-inset', Math.max(0, lr.top - r.top) + 'px');
      var ib = r.bottom - lr.bottom, it = Math.max(0, lr.top - r.top);
      // Descenders (g, j, p, q, y) and the underscore reach below the line: bars go down that far too (never beyond the text box)
      try {
        var cx = document.createElement('canvas').getContext('2d'), fs = getComputedStyle(sp);
        cx.font = fs.fontSize + ' ' + fs.fontFamily;
        var mt = cx.measureText('gjpqy_'), base = (mt.fontBoundingBoxAscent || 0) - Math.max(0, lr.top - r.top);
        var under = mt.fontBoundingBoxAscent ? Math.max(0, Math.min(Math.max(0, lr.top - r.top), base + mt.actualBoundingBoxDescent - lh)) : 0;
        var u = Math.ceil(under * 2) / 2;
        host.style.setProperty('--sm-under', u + 'px');
        // How far every bar reaches below the line (cue, shot and transition bars are drawn on the text box, which can
        // end a little above its inset): the cursor and the slugline bar end exactly there too
        host.style.setProperty('--sm-tail', Math.max(0, u + ib - it) + 'px');
        // Accents on capitals (Å, É, Ü) can reach above the line: bands and the cursor start that much higher (selected
        // text is light, so a part outside the band would vanish)
        var ma = Math.max.apply(null, ['\u00c5', '\u00c9', '\u00dc', '\u00c8', '\u00ca'].map(function(t){ return cx.measureText(t).actualBoundingBoxAscent || 0; }));
        var over = mt.fontBoundingBoxAscent ? Math.max(0, Math.min(Math.max(0, lr.top - r.top), Math.ceil((ma - base) * 2) / 2)) : 0;
        host.style.setProperty('--sm-over', over + 'px');
        var nb = {gap:Math.max(0, r.top - lr.top) - over, h:Math.min(r.height, lh) + Math.max(0, u + ib - it) + over};
        nb.k = bandKeyNow();
        var changed = nb.gap !== BAND.gap || nb.h !== BAND.h;
        BAND = nb;
        if (changed && !quiet) cm.refresh();
      } catch (e){}
      // Distance from the page's right text edge to the editor's right frame line
      host.style.setProperty('--sm-trans-tail', (cm.contentWidth() - (W_ACTION * cm.defaultCharWidth() + PAD / 2)) + 'px');
    }
    function line(ln){ return cm.getLine(ln); }
    function put(text, from, to){ cm.replaceRange(text, from, to, ORIGIN); }
    function caret(ln, ch){ cm.setCursor({line:ln, ch:ch}); }
    // A paragraph is a run of non-empty lines; its first line decides what the whole paragraph is
    // The line right after the closing --- of the title page always begins one too, empty line or not
    function paraStart(ln){ return ln === 0 || isBlank(line(ln - 1)) || ln - 1 === preEnd(); }
    function paraHead(ln){ var te = preEnd(), i = ln; while (i > 0 && !isBlank(line(i - 1)) && i - 1 !== te) i--; return i; }
    function isSlugHead(ln){ return paraStart(ln) && slugDelta(line(ln)) >= 0; }
    function isSlugLn(ln){ return !isBlank(line(ln)) && isSlugHead(paraHead(ln)); }
    // Shot: paragraph starting with .s and a space; not part of the Tab ring
    function isShotHead(ln){ return paraStart(ln) && SHOT.test(line(ln)); }
    function isActHead(ln){ return paraStart(ln) && ACT.test(line(ln)); }
    function isActLn(ln){ return !isBlank(line(ln)) && isActHead(paraHead(ln)); }
    function isShotLn(ln){ return !isBlank(line(ln)) && isShotHead(paraHead(ln)); }
    function isTransHead(ln){ return paraStart(ln) && TRANS.test(line(ln)); }
    function isTransLn(ln){ return !isBlank(line(ln)) && isTransHead(paraHead(ln)); }
    function isNoteHead(ln){ return paraStart(ln) && NOTE.test(line(ln)); }
    function isNoteLn(ln){ return !isBlank(line(ln)) && isNoteHead(paraHead(ln)); }
    function isCmdLn(ln){ return CMD_EXPORT.test(line(ln)) && paraStart(ln) && (ln + 1 >= cm.lineCount() || isBlank(line(ln + 1))) && exportReady(line(ln)); }
    // /fuel with a name alone in its paragraph, with something to share below the title page
    function isFuelLn(ln){ return CMD_FUEL.test(line(ln)) && paraStart(ln) && (ln + 1 >= cm.lineCount() || isBlank(line(ln + 1))) && exportReadyAll().fuel; }
    // Whether /pdf and /txt or /fdx have something to export, kept until the text changes
    var readyMemo = null;
    function exportReadyAll(){
      var v = cm.version();
      if (!readyMemo || readyMemo.v !== v) readyMemo = {v:v, r:exportContent(line, cm.lineCount(), preEnd())};
      return readyMemo.r;
    }
    function exportReady(s){ return exportReadyAll()[exportKind(s)]; }
    // The closing --- is looked up very often (every paragraph test asks for it), so the answer is kept until the text
    // changes
    var teMemo = null;
    function preEnd(){
      var v = cm.version();
      if (teMemo && teMemo.v === v) return teMemo.te;
      var te = titleEnd(line, cm.lineCount());
      teMemo = {v:v, te:te};
      return te;
    }
    function isPreLn(ln){ return ln <= preEnd(); }
    // A command of the title page: a line between the two --- that starts with a word and a colon
    function isPreHead(ln, te){ return ln > 0 && ln < te && CMD.test(line(ln)); }
    function isMarkLn(ln){ return isMark(line(ln)); }
    // The title page: from the opening to the closing ---; null if there is none
    function preRange(){
      var e = preEnd();
      return e < 0 ? null : {s:0, e:e};
    }
    function hasPre(){ return !!preRange(); }
    // Cursor in a shot block uses the other theme's colorBlue
    function chipCursor(){ var ln = cm.getCursor().line; cm.getWrapperElement().classList.toggle('sm-on-chip', activeCue === ln && !!settingOf(ln)); }
    function barCursor(){
      var cl = cm.getCursor().line, wr = cm.getWrapperElement();
      // Shots have the cursor colour of the other mode; cues and transitions share colours and cursor
      wr.classList.toggle('sm-on-bar', isShotLn(cl));
      wr.classList.toggle('sm-on-slug', isSlugLn(cl) || (isActHead(cl) && cm.getCursor().ch <= ACT_CMD));
      wr.classList.toggle('sm-on-trans', isCueLn(cl) || isTransLn(cl));
      chipCursor();
    }
    // Cue: ,NAME, or ,NAME (EXT), with the extension inside the commas
    function cueParts(ln){
      if (!paraStart(ln)) return null;
      var m = line(ln).match(/^,([^,]*),(.*)$/);
      if (!m) return null;
      var raw = m[1], o = raw.indexOf('('), name = o < 0 ? raw : raw.slice(0, o), ext = null;
      if (o >= 0){
        var cl = raw.indexOf(')', o);
        ext = {open:1 + o, s:2 + o, e:1 + (cl < 0 ? raw.length : cl), closed:cl >= 0, text:raw.slice(o + 1, cl < 0 ? raw.length : cl)};
      }
      return {name:name, nameEnd:1 + name.replace(/\s+$/, '').length, second:1 + raw.length, rest:m[2], ext:ext};
    }
    function nameZone(c){ return c.ext ? c.ext.open : c.second; }
    function isCueLn(ln){ var c = cueParts(ln); return !!c && isBlank(c.rest); }
    // Index of the cue that heads the dialogue block containing ln, or -1
    function blockCue(ln){
      var i = paraHead(ln);
      return (i < ln && isCueLn(i)) ? i : -1;
    }
    // ---- Views (Cmd+Option+1 to 4, Ctrl+Shift+1 to 4 on Windows, Escape back to 1): whole paragraphs are hidden, the text itself stays untouched ----
    // 1 whole script, 2 sluglines and transitions, 3 dialogue (only one character when pressed between the commas of a cue),
    // 4 action and shots; views 3 and 4 show only the sluglines of scenes that hold such paragraphs.
    // The paragraph holding the cursor always stays visible, so text typed in a view does not vanish.
    var view = 1, who = '', marks = [], hid = [], home = null, viewPos = null, notesOff = false, preOn = false;
    // What the paragraph starting at line s is, from its first line: pre (title page), mark, slug, note, shot, trans,
    // dialog (with the speaker's name) or action
    function paraType(s, te){
      var h = line(s), type = 'action', name = '', c;
      if (s <= te) type = 'pre';
      else if (isMark(h)) type = 'mark';
      else if (slugDelta(h) >= 0) type = 'slug';
      else if (NOTE.test(h)) type = 'note';
      else if (ACT.test(h)) type = 'act';
      else if (SHOT.test(h)) type = 'shot';
      else if (TRANS.test(h)) type = 'trans';
      else if ((c = cueParts(s))){ type = 'dialog'; name = c.name.trim().toUpperCase(); }
      return {type:type, name:name};
    }
    function paragraphs(noCursor){
      var out = [], n = cm.lineCount(), i = 0, te = preEnd();
      while (i < n){
        if (isBlank(line(i))){ i++; continue; }
        var s = i;
        while (i < n && !isBlank(line(i)) && !(i > s && i - 1 === te)) i++;
        var t = paraType(s, te);
        out.push({s:s, e:i - 1, type:t.type, name:t.name, scene:-1, owner:null});
      }
      // A note belongs to the nearest element above it that is not a note
      for (var q = 0, own = null; q < out.length; q++){
        if (out[q].type === 'note') out[q].owner = own; else own = out[q];
      }
      // In views 3 and 4 a slugline only shows when its scene holds something the view shows,
      // or when the cursor is in its scene (so text typed there never floats without its slugline)
      var scene = -1, has = {}, cl = noCursor ? -1 : cm.getCursor().line, curScene = -1;
      for (var k = 0; k < out.length; k++){
        if (out[k].type === 'slug') scene = out[k].s;
        out[k].scene = scene;
        if (out[k].s <= cl) curScene = scene;
        if (out[k].type !== 'slug' && out[k].type !== 'note' && matches(out[k])) has[scene] = 1;
      }
      var keepOf = {};
      for (k = 0; k < out.length; k++){
        if (out[k].type === 'slug') keepOf[out[k].s] = out[k].keep = view <= 2 || !!has[out[k].s] || out[k].s === curScene;
      }
      // A note shows only together with its scene's slugline; a note before the first slugline only in view 1
      for (k = 0; k < out.length; k++){
        if (out[k].type === 'note') out[k].keep = view === 1 || (out[k].scene >= 0 && !!keepOf[out[k].scene]);
      }
      return out;
    }
    function matches(p){
      if (view === 2) return p.type === 'trans';
      if (view === 3) return p.type === 'dialog' && (!who || p.name === who);
      if (view === 4) return p.type === 'action' || p.type === 'shot';
      return false;
    }
    function shows(p, cl){
      // The title page shows only with Cmd+Option+9, wherever the cursor is (a script opens with the cursor on line 0)
      if (p.type === 'pre') return preOn;
      if (cl >= p.s && cl <= p.e) return true;
      if (p.type === 'mark' || p.type === 'act') return view === 1;
      // Notes: Cmd+Option+6 shows or hides them all; shown, a note appears only when its scene's slugline is visible
      // (before the first slugline only in view 1); the note holding the cursor always stays
      if (p.type === 'note') return !notesOff && p.keep;
      if (view === 1) return true;
      if (p.type === 'slug') return p.keep;
      return matches(p);
    }
    // Hidden runs collapse into the empty line that already separates the visible paragraphs; they are read only
    // Hidden text at the very top (a hidden preamble, or paragraphs a view hides before the first visible one) takes no
    // height at all: its lines get a zero height class instead of being collapsed into one empty line
    var topGone = -1;
    // Hidden text is read only (CodeMirror splits a change around it: Cmd+A and Backspace removes the visible text, the
    // hidden text stays). CodeMirror clears the whole undo history whenever a read only range is made, and hidden ranges
    // are made again on every redraw: the history is set aside for that moment, so Cmd+Z keeps working
    function roMark(from, to, opts){ return cm.markText(from, to, opts); }
    // The hidden runs are worked out first and only applied when they differ from the ones in place, so typing does
    // not take the hidden text apart and put it back on every keystroke
    function hideRange(a, b, fromStart, out){ if (b >= a) out.push({a:a, b:b, top:!!fromStart}); }
    function viewRanges(){
      var out = [];
      if (view === 1 && !notesOff && (preOn || !hasPre())) return out;
      var te = preEnd(), last = cm.lastLine();
      // Only the title page is hidden (whole script, notes shown): the title page and the one empty line that sets the
      // script off from it, without reading the paragraphs of the whole script. Further empty lines above the first
      // paragraph stay visible, so Enter at the start of the first paragraph moves it down
      if (view === 1 && !notesOff && !preOn){
        var f = te + 1;
        while (f <= last && isBlank(line(f))) f++;
        if (f <= last) hideRange(0, isBlank(line(te + 1)) ? te + 1 : te, true, out); else hideRange(0, last > te ? last - 1 : last, true, out);
        return out;
      }
      var ps = paragraphs(), cl = cm.getCursor().line, prevEnd = -1, run = false;
      for (var k = 0; k < ps.length; k++){
        if (shows(ps[k], cl)){
          if (run) hideRange(prevEnd < 0 ? 0 : prevEnd + 1, ps[k].s - 1, prevEnd < 0, out);
          run = false; prevEnd = ps[k].e;
        } else run = true;
      }
      // Nothing visible at all (only a hidden title page left, or a view with nothing to show): the last line stays
      // visible, so the cursor always has a place and typing can begin there
      // (a script that ends right at the closing --- first gets an empty script line from belowPre)
      var keepLast = prevEnd < 0 && last > te;
      if (run) hideRange(prevEnd < 0 ? 0 : prevEnd + 1, keepLast ? last - 1 : last, prevEnd < 0, out);
      return out;
    }
    var markRanges = [], viewSig = {head:-1, sig:'', cur:-1, end:-1};
    // last line of the paragraph starting at h (the paragraph runs on to the next empty line or the closing ---)
    function paraEnd(h){ var te = preEnd(), n = cm.lineCount(), e = h; if (isBlank(line(h))) return h; while (e + 1 < n && !isBlank(line(e + 1)) && e !== te) e++; return e; }
    function applyView(){
      var want = viewRanges(), same = want.length === marks.length && want.length === markRanges.length;
      for (var q = 0; same && q < want.length; q++){
        var f = marks[q].find(), w = want[q], r = markRanges[q];
        same = !!f && r.top === w.top && f.from.line === (w.top ? 0 : w.a) && f.to.line === w.b && f.to.ch === line(w.b).length && (w.top ? f.from.ch === 0 : f.from.ch === line(w.a).length);
      }
      if (!same){
        for (var m = 0; m < marks.length; m++) marks[m].clear();
        marks = [];
        want.forEach(function(w){
          if (w.top) marks.push(roMark({line:0, ch:0}, {line:w.b, ch:line(w.b).length}, {readOnly:true, inclusiveLeft:false, inclusiveRight:false}));
          else marks.push(roMark({line:w.a, ch:line(w.a).length}, {line:w.b, ch:line(w.b).length}, {collapsed:true, readOnly:true, inclusiveLeft:false, inclusiveRight:false}));
        });
      }
      markRanges = want;
      hid = []; topGone = -1;
      want.forEach(function(w){ for (var i = w.a; i <= w.b; i++) hid[i] = 1; if (w.top) topGone = w.b; });
      // what the paragraph holding the cursor was, so typing in it can keep these runs (see refreshChanged)
      // (with its last line: typing into an empty line next to it would join two paragraphs, emptying one would split it)
      var cl = cm.getCursor().line, ch0 = paraHead(cl);
      viewSig = {head:ch0, sig:JSON.stringify(paraType(ch0, preEnd())), cur:ch0, end:paraEnd(ch0)};
      return !same;
    }
    function centerCursor(){
      var c = cm.cursorCoords(cm.getCursor(), 'window');
      window.scrollBy(0, (c.top + c.bottom) / 2 - window.innerHeight / 2);
    }
    function setView(v){
      var cur = cm.getCursor();
      if (v === 3){
        var c = cueParts(cur.line);
        who = (c && cur.ch >= 1 && cur.ch <= c.second && c.name.trim()) ? c.name.trim().toUpperCase() : '';
      } else who = '';
      if (v === 1){
        var back = (home && viewPos && CodeMirror.cmpPos(cur, viewPos) === 0) ? home : null;
        view = 1; refresh();
        if (back) cm.setCursor(back);
        home = null; viewPos = null;
        centerCursor();
        return;
      }
      if (view === 1) home = cur;
      view = v;
      // Put the cursor into a paragraph that stays visible: the nearest one above, otherwise the first one below
      var ps = paragraphs(true), best = null;
      for (var k = 0; k < ps.length; k++){
        if (!shows(ps[k], -1)) continue;
        if (ps[k].s <= cur.line) best = ps[k];
        else { if (!best) best = ps[k]; break; }
      }
      if (best && !(cur.line >= best.s && cur.line <= best.e)) cm.setCursor({line:best.e, ch:line(best.e).length});
      refresh();
      viewPos = cm.getCursor();
      centerCursor();
    }
    // Hidden text (views, notes switched off, the hidden preamble) is never joined to visible text,
    // in any view: Backspace at the start or Delete at the end next to hidden lines does nothing
    function guard(dir){
      if (!marks.length || cm.somethingSelected()) return CodeMirror.Pass;
      var cur = cm.getCursor();
      if (dir < 0 && cur.ch === 0 && (hid[cur.line] || hid[cur.line - 1])) return;
      if (dir > 0 && cur.ch === line(cur.line).length && (hid[cur.line] || hid[cur.line + 1])) return;
      return CodeMirror.Pass;
    }
    function caretFor(t){ return t === ',,' ? 1 : t.length; }
    function goRing(ln, pos){
      var t = RING[pos];
      put(t, {line:ln, ch:0}, {line:ln, ch:line(ln).length});
      caret(ln, caretFor(t));
      cyc = {line:ln, pos:pos, text:t};
      if (t === ',,') activeCue = ln;
    }
    function newEl(ln, s, pos){
      var t = RING[pos];
      put('\n\n' + t, {line:ln, ch:s.length});
      caret(ln + 2, caretFor(t));
      cyc = {line:ln + 2, pos:pos, text:t};
      if (t === ',,') activeCue = ln + 2;
    }
    // After a transition comes a slugline, as in Final Draft: Tab or Enter at its end starts a new paragraph with .i
    function afterTrans(ln, s){
      var below = ln + 1 < cm.lineCount() && !isBlank(line(ln + 1)), t = RING[0];
      put('\n\n' + t + (below ? '\n\n' : ''), {line:ln, ch:s.length});
      caret(ln + 2, caretFor(t));
      cyc = {line:ln + 2, pos:0, text:t};
    }
    function afterPre(te){
      var first = te + 1;
      while (first <= cm.lastLine() && isBlank(line(first))) first++;
      var t = RING[0], at = te + 2, empty = first > cm.lastLine();
      if (empty){
        // nothing below the title page yet: the slugline goes on the line after the empty one
        if (at > cm.lastLine()) put('\n' + (te + 1 > cm.lastLine() ? '\n' : '') + t, {line:cm.lastLine(), ch:line(cm.lastLine()).length});
        else put(t, {line:at, ch:0}, {line:at, ch:line(at).length});
      } else put(t + '\n\n', {line:first, ch:0});
      at = empty ? te + 2 : first;
      caret(at, caretFor(t));
      cyc = {line:at, pos:0, text:t};
    }
    function ringPos(ln, s){
      if (cyc && cyc.line === ln && cyc.text === s) return cyc.pos;
      if (/^\.i\s*$/i.test(s)) return 0;
      if (/^\.e\s*$/i.test(s)) return 1;
      if (s === ',,') return 3;
      // An empty script (a title page above does not count) starts the ring at .i, existing text at ,,
      if (isBlank(s)){
        var te = preEnd(), k = te + 1, last = cm.lastLine();
        while (k <= last && isBlank(line(k))) k++;
        return k > last ? -1 : 2;
      }
      return null;
    }
    // Tab and Enter on the title page go to the end of the next command; after the last one Enter starts a new command
    // line right below it, Tab stays. Shift+Enter adds a line to the command (a second address line)
    function preStep(ln, isEnter){
      var te = preEnd();
      for (var nx = ln + 1; nx < te; nx++) if (isPreHead(nx, te)){ caret(nx, line(nx).length); if (settingOf(nx)){ activeCue = nx; decorateLines([]); } return; }
      // Tab on the last command stays there; on a setting it makes the chip active
      if (!isEnter && settingOf(ln)){ activeCue = ln; caret(ln, line(ln).length); decorateLines([]); }
      if (!isEnter || ln >= te) return;
      var last = te - 1;
      while (last > 0 && isBlank(line(last))) last--;
      put('\n', {line:last, ch:line(last).length}); caret(last + 1, 0);
    }
    function tab(){
      var cur = cm.getCursor(), ln = cur.line, s = line(ln);
      if (isPreLn(ln) && ln < preEnd()){ preStep(ln, false); return; }
      // Tab on the closing --- of the title page, or on the empty line right below it, starts the script with a slugline .i,
      // as on an empty page: one empty line below the ---, or in front of the first element (an empty line between)
      if (ln === preEnd() || (preEnd() >= 0 && ln === preEnd() + 1 && isBlank(s))){ afterPre(preEnd()); return; }
      if (tabSlug(ln)) return;
      if (isTransLn(ln)){ afterTrans(ln, s); return; }
      var cb = blockCue(ln);
      if (cb >= 0){
        if (/^\(/.test(s)){
          if (/^\(\s*\)?\s*$/.test(s)){ put('', {line:ln, ch:0}, {line:ln, ch:s.length}); caret(ln, 0); return; }
          if (ln + 1 < cm.lineCount() && !isBlank(line(ln + 1))){ caret(ln + 1, 0); return; }
          put('\n', {line:ln, ch:s.length}); caret(ln + 1, 0); cyc = null; return;
        }
        if (isBlank(s)){
          if (cb === ln - 1){
            put('', {line:ln - 1, ch:0}, {line:ln, ch:s.length});
            caret(ln - 1, 0);
            cyc = {line:ln - 1, pos:4, text:''};
            return;
          }
          put('\n,,', {line:ln, ch:s.length}); caret(ln + 1, 1);
          cyc = {line:ln + 1, pos:3, text:',,'};
          activeCue = ln + 1;
          return;
        }
        newEl(ln, s, 3);
        return;
      }
      var p = ringPos(ln, s);
      if (p !== null){ goRing(ln, (p + 1) % RING.length); return; }
      if (isSlugLn(ln)){ newEl(ln, s, 2); return; }
      if (isShotLn(ln)){ newEl(ln, s, 2); return; }
      if (paraStart(ln) && /^,[^,]*$/.test(s)){ put(',', {line:ln, ch:s.length}); s = line(ln); }
      var c = cueParts(ln);
      if (c){
        if (isBlank(c.rest)){
          // Empty extension is removed, an unclosed one gets its closing bracket
          if (c.ext && isBlank(c.ext.text)) put('', {line:ln, ch:c.nameEnd}, {line:ln, ch:c.second});
          else if (c.ext && !c.ext.closed) put(')', {line:ln, ch:c.second}, {line:ln, ch:c.second});
          s = line(ln);
          if (ln + 1 < cm.lineCount() && !isBlank(line(ln + 1))){ caret(ln + 1, line(ln + 1).length); return; }
          put('\n', {line:ln, ch:s.length}); caret(ln + 1, 0); cyc = null;
          return;
        }
        if (cur.ch <= c.second){ caret(ln, c.second + 1); return; }
        newEl(ln, s, 3);
        return;
      }
      newEl(ln, s, 2);
    }
    // Enter at the end of a slugline, shot, transition, action or dialogue line starts a new paragraph (an empty line
    // between); in a cue or a parenthetical it moves on to the dialogue; in a note or in the middle of a line it is a plain
    // new line, and Shift+Enter always is one
    // nothing but empty lines below the title page
    function scriptEmpty(){
      for (var k = preEnd() + 1, n = cm.lineCount(); k < n; k++) if (!isBlank(line(k))) return false;
      return true;
    }
    function enter(){
      var cur = cm.getCursor(), ln = cur.line, s = line(ln);
      if (isPreLn(ln) && ln < preEnd() && !cm.somethingSelected()){ preStep(ln, true); return; }
      // An empty script (nothing but empty lines below the title page): Enter does nothing. With the title page hidden,
      // every empty line of an empty script but the last is hidden too (see viewRanges), so each Enter would leave the
      // cursor where it is while the lines pile up above it, and the first letter would land that many lines down
      if (isBlank(s) && ln > preEnd() && !cm.somethingSelected() && scriptEmpty()) return;
      // a recognised @ai command with the cursor at its end: Enter sends it (see aiSend)
      if (!cm.somethingSelected() && cur.ch === s.length){ var ai = aiCmdOn(ln); if (ai){ aiSend(ln, ai); return; } }
      // /pdf, /txt, /fdx or /mp4 alone on a line (its own paragraph) and Enter: the line is emptied again and the file downloads; export
      // commands start with a slash, as a dot or a comma at the start of a line always means formatting
      if (!cm.somethingSelected() && ln > preEnd() && isCmdLn(ln)){
        put('', {line:ln, ch:0}, {line:ln, ch:s.length});
        if (/txt/i.test(s)) exportTxt(cm.getValue()); else if (/fdx/i.test(s)) exportFdx(cm.getValue()); else if (/mp4/i.test(s)) exportMp4(cm.getValue(), ln); else exportPdf(cm.getValue());
        return;
      }
      // /fuel NAME: the first Enter asks, the second publishes (see fuelEnter)
      if (!cm.somethingSelected() && ln > preEnd() && isFuelLn(ln)){ fuelEnter(ln); return; }
      // In a cue Enter does what Tab does: keep a completed name, close the cue and go to its dialogue line
      if (paraStart(ln) && (isCueLn(ln) || /^,[^,]*$/.test(s)) && (!cm.somethingSelected() || cm.getSelection().indexOf('\n') < 0)){ tab(); return; }
      if (cm.somethingSelected()) return CodeMirror.Pass;
      // In a parenthetical (anywhere in it) Enter closes the bracket and goes on with the dialogue, as in Final Draft:
      // to the dialogue line below, or to a new one; Enter on that empty line then starts a new paragraph
      if (!isBlank(s) && blockCue(ln) >= 0 && /^\s*\(/.test(s)){
        if (s.indexOf(')') < 0){ put(')', {line:ln, ch:s.length}); s = line(ln); }
        if (ln + 1 < cm.lineCount() && !isBlank(line(ln + 1))) caret(ln + 1, 0);
        else { put('\n', {line:ln, ch:s.length}); caret(ln + 1, 0); }
        cyc = null;
        return;
      }
      if (isBlank(s) || cur.ch !== s.length || isNoteLn(ln) || isCueLn(ln)) return CodeMirror.Pass;
      if (isTransLn(ln)){ afterTrans(ln, s); return; }
      var below = ln + 1 < cm.lineCount() && !isBlank(line(ln + 1));
      put(below ? '\n\n\n' : '\n\n', {line:ln, ch:s.length});
      caret(ln + 2, 0);
      cyc = null;
    }
    // Shift+Enter at the end of any line of the script: a new paragraph with an empty cue ,, and the cursor on the line below
    // it, so the next speech can be typed straight away (after a note too); Reformat (Cmd+Option+Enter) fills in the names
    // later. On the title page, in the middle of a line or with a selection it is a plain new line
    function dialogueNext(){
      var cur = cm.getCursor(), ln = cur.line, s = line(ln), te = preEnd();
      if (cm.somethingSelected() || ln <= te || cur.ch !== s.length){ cm.execCommand('newlineAndIndent'); return; }
      var next = ln + 1 < cm.lineCount() && !isBlank(line(ln + 1)), at = {line:ln, ch:s.length}, tail = next ? '\n\n' : '\n';
      if (isBlank(s)){
        if (ln === 0 || ln - 1 === te || isBlank(line(ln - 1))){ put(',,' + tail, {line:ln, ch:0}, at); caret(ln + 1, 0); }
        else { put('\n,,' + tail, {line:ln, ch:0}, at); caret(ln + 2, 0); }
      } else { put('\n\n,,' + tail, at); caret(ln + 3, 0); }
      cyc = null;
    }
    // Backspace on the empty line of a new paragraph (empty line above, text above that) takes back the whole break
    // Enter or Tab made: the cursor returns to the end of the paragraph above and the spacing is as before
    // Backspace or Delete on one marker of a pair (_..._ or *...*) removes both, in one change
    function delPair(dir){
      if (cm.somethingSelected()) return false;
      var cur = cm.getCursor(), s = line(cur.line), k = dir < 0 ? cur.ch - 1 : cur.ch;
      if (k < 0 || k >= s.length || (s.charAt(k) !== '_' && s.charAt(k) !== '*')) return false;
      var E = emphOf(s), o = E.pr[k];
      if (!E.mk[k] || o === undefined) return false;
      var a = Math.min(k, o), b = Math.max(k, o), ln = cur.line;
      cm.operation(function(){
        cm.replaceRange('', {line:ln, ch:b}, {line:ln, ch:b + 1}, '+delete');
        cm.replaceRange('', {line:ln, ch:a}, {line:ln, ch:a + 1}, '+delete');
        caret(ln, k === a ? a : k - 1);
      });
      return true;
    }
    function backspace(){
      var cur = cm.getCursor(), ln = cur.line;
      if (aiUncomplete()) return;
      if (delPair(-1)) return;
      if (!cm.somethingSelected() && cur.ch === 0 && ln >= 2 && isBlank(line(ln)) && isBlank(line(ln - 1)) && !isBlank(line(ln - 2)) && !hid[ln - 1] && !hid[ln - 2] && (ln + 1 >= cm.lineCount() || isBlank(line(ln + 1)))){
        put('', {line:ln - 2, ch:line(ln - 2).length}, {line:ln, ch:0});
        cyc = null;
        return;
      }
      return guard(-1);
    }
    // Option+Up/Down (Ctrl+Up/Down on Windows) move to the start or end of the paragraph, then on to the next one;
    // with Shift they select, so Option+Shift+Down from the start of a paragraph selects all of it
    function paraTarget(dir){
      var h = cm.getCursor('head'), ln = h.line, n = cm.lineCount(), j;
      if (dir > 0){
        if (isBlank(line(ln)) || (h.ch === line(ln).length && (ln + 1 >= n || isBlank(line(ln + 1))))){
          j = ln + 1;
          while (j < n && isBlank(line(j))) j++;
          if (j >= n) return {line:n - 1, ch:line(n - 1).length};
          ln = j;
        }
        while (ln + 1 < n && !isBlank(line(ln + 1))) ln++;
        return {line:ln, ch:line(ln).length};
      }
      if (isBlank(line(ln)) || (h.ch === 0 && paraStart(ln))){
        j = ln - 1;
        while (j >= 0 && isBlank(line(j))) j--;
        if (j < 0) return {line:0, ch:0};
        ln = j;
      }
      return {line:paraHead(ln), ch:0};
    }
    function paraMove(dir, extend){
      var t = paraTarget(dir);
      if (extend) cm.setSelection(cm.getCursor('anchor'), t, {scroll:true});
      else cm.setCursor(t, null, {scroll:true});
    }
    function comma(){
      var ln = cm.getCursor().line, s = line(ln);
      if (s === '' && paraStart(ln) && blockCue(ln) < 0){
        put(',,', {line:ln, ch:0}, {line:ln, ch:0}); caret(ln, 1);
        cyc = {line:ln, pos:3, text:',,'};
        activeCue = ln;
        return;
      }
      return CodeMirror.Pass;
    }
    // Typing .i, .e or .s at the start of a paragraph adds the space; .i then e (or .e then i) becomes .ie / .ei
    function autoSpace(){
      var cur = cm.getCursor(), ln = cur.line, s = line(ln);
      if (cm.somethingSelected() || !paraStart(ln)) { lastAuto = -1; return false; }
      if (cur.ch === 2 && /^\.t$/i.test(s)){
        // .t becomes an active transition with the first entry of the list
        put('.t ' + scriptLang().trans[0], {line:ln, ch:0}, {line:ln, ch:2});
        caret(ln, line(ln).length);
        activeCue = ln; lastAuto = -1;
        refresh(); // right align at once, so CUT TO: never shows on the left first
        return true;
      }
      // .act becomes an active .act_new with its space; Up/Down switch to .act_end. An underscore typed right after it
      // takes the completion back, so .act_end can be typed out in full
      if (cur.ch === 4 && /^\.act$/i.test(s)){
        put('.act_new ', {line:ln, ch:0}, {line:ln, ch:4}); caret(ln, ACT_CMD + 1);
        activeCue = ln; lastAuto = ln;
        return true;
      }
      // a space typed right after it is one too many: the command already has its space
      if (lastAuto === ln && cur.ch === ACT_CMD + 2 && /^\.act_(new|end)  $/i.test(s)){
        put('', {line:ln, ch:ACT_CMD + 1}, {line:ln, ch:ACT_CMD + 2}); caret(ln, ACT_CMD + 1);
        lastAuto = -1;
        return true;
      }
      if (lastAuto === ln && cur.ch === ACT_CMD + 2 && /^\.act_new _$/i.test(s)){
        put('.act_', {line:ln, ch:0}, {line:ln, ch:ACT_CMD + 2}); caret(ln, 5);
        lastAuto = -1;
        return true;
      }
      // /fuel gets its space at once; the name typed after it goes to capitals (see the capitals while typing)
      if (cur.ch === 5 && /^\/fuel$/i.test(s) && ln > preEnd()){
        put(' ', {line:ln, ch:5}, {line:ln, ch:5}); caret(ln, 6);
        lastAuto = -1;
        return true;
      }
      if (cur.ch === 2 && /^\.[ies]$/i.test(s)){
        put(' ', {line:ln, ch:2}, {line:ln, ch:2}); caret(ln, 3);
        lastAuto = ln;
        return true;
      }
      if (lastAuto === ln && cur.ch === 4 && /^\.(i e|e i)$/i.test(s)){
        put('.' + s.charAt(1) + s.charAt(3) + ' ', {line:ln, ch:0}, {line:ln, ch:4}); caret(ln, 4);
        lastAuto = -1;
        return true;
      }
      lastAuto = -1;
      return false;
    }
    function openParen(){
      var cur = cm.getCursor(), ln = cur.line, s = line(ln), c = cueParts(ln);
      if (c && cur.ch >= 1 && cur.ch <= nameZone(c) && c.name.trim() !== ''){
        // Extension inside the commas: ,Tom (|),
        activeCue = ln;
        if (c.ext){ caret(ln, c.ext.e); return; }
        put(' ()', {line:ln, ch:c.nameEnd}, {line:ln, ch:c.second}); caret(ln, c.nameEnd + 2); return;
      }
      if (blockCue(ln) >= 0 && !/^\(/.test(s)){
        // Parenthetical inside a dialogue: always on its own line
        var before = s.slice(0, cur.ch).replace(/\s+$/, ''), after = s.slice(cur.ch).replace(/^\s+/, '');
        var text = (before ? before + '\n' : '') + '()' + (after ? '\n' + after : '');
        put(text, {line:ln, ch:0}, {line:ln, ch:s.length});
        caret(before ? ln + 1 : ln, 1);
        return;
      }
      return CodeMirror.Pass;
    }
    // Character names used in other cues, unique, alphabetical
    // ---- Index of the lines that can be cues or sluglines, so completion does not read the whole script per letter ----
    // Every line whose text looks like one (,NAME, or .i .e .ie .ei) is kept by its number, in order; after changes only
    // the changed lines are looked at again and the ones below move by the lines added or removed. A query checks each
    // kept line where it stands now (paragraph start)
    var IDX = {built:false, cue:[], slug:[], dirty:null};
    var CUE_LIKE = /^,[^,]*,/, SLUG_LIKE = /^\.(IE|EI|I|E)(\s|$)/i;
    function idxLines(which){
      if (!IDX.built){
        IDX.cue = []; IDX.slug = [];
        cm.eachLine(function(h, k){ if (CUE_LIKE.test(h.text)) IDX.cue.push(k); if (SLUG_LIKE.test(h.text)) IDX.slug.push(k); });
        IDX.built = true; IDX.dirty = null;
      }
      else if (IDX.dirty){
        var d = IDX.dirty, n = cm.lineCount(), a = Math.max(0, d.a), b = Math.min(d.b, n - 1), oldB = d.b - d.delta;
        ['cue', 'slug'].forEach(function(w){
          var re = w === 'cue' ? CUE_LIKE : SLUG_LIKE, arr = IDX[w], out = [], k = 0;
          while (k < arr.length && arr[k] < a) out.push(arr[k++]);
          for (var j = a; j <= b; j++) if (re.test(line(j))) out.push(j);
          for (; k < arr.length; k++) if (arr[k] > oldB && arr[k] + d.delta > b && arr[k] + d.delta < n) out.push(arr[k] + d.delta);
          IDX[w] = out;
        });
        IDX.dirty = null;
      }
      return IDX[which].slice();
    }
    cm.on('changes', function(_cm, list){
      // a whole new text: the index is built again soon after, between keystrokes
      if (list.some(function(c){ return c.origin === 'setValue'; })){ IDX.built = false; setTimeout(function(){ if (!IDX.built) idxLines('cue'); }, 50); return; }
      for (var q = 0; q < list.length; q++) IDX.dirty = pgDirty(IDX.dirty, list[q].from, list[q].to, list[q].text.length - 1);
    });
    function allNames(skipLn){
      var seen = {}, out = [], lines = idxLines('cue');
      for (var x = 0; x < lines.length; x++){
        var i = lines[x];
        if (i === skipLn) continue;
        var c = cueParts(i);
        if (!c) continue;
        var n = noMarks(c.name.trim()).trim(), k = n.toUpperCase();
        if (n && !seen[k]){ seen[k] = 1; out.push(n); }
      }
      return out.sort(alpha);
    }
    // One name ladder for Up/Down on an active cue, each name once:
    // names above the cursor ordered from the earliest to the most recent speaker, then names below in script order.
    // Up steps backwards along the ladder, Down forwards; both stop at the ends.
    // Empty cue: Up starts at the last speaker, Down at the speaker before him (the dialogue partner).
    function nameLadder(ln){
      var seen = {}, recent = [], below = [], i, c, n, k;
      var lines = idxLines('cue'), x, at = 0;
      while (at < lines.length && lines[at] < ln) at++;
      for (x = at - 1; x >= 0; x--){
        i = lines[x];
        c = cueParts(i); if (!c) continue;
        n = c.name.trim(); k = n.toUpperCase();
        if (n && !seen[k]){ seen[k] = 1; recent.push(n); }
      }
      for (x = at; x < lines.length; x++){
        i = lines[x]; if (i === ln) continue;
        c = cueParts(i); if (!c) continue;
        n = c.name.trim(); k = n.toUpperCase();
        if (n && !seen[k]){ seen[k] = 1; below.push(n); }
      }
      var above = recent.slice().reverse();
      return {list:above.concat(below), aboveLen:above.length};
    }
    // Up/Down on an active transition cycle through the transitions of the script's language
    function transArrow(ln, dir){
      var s = line(ln), list = scriptLang().trans, idx = transIndex(s.replace(/^\.t\s*/i, ''));
      idx = idx < 0 ? 0 : (idx + dir + list.length) % list.length;
      put('.t ' + list[idx], {line:ln, ch:0}, {line:ln, ch:s.length});
      caret(ln, line(ln).length);
    }
    // A Page size, Language, Autocomplete, Typing or Mode line of the title page: 'size', 'lang', 'auto', 'typing' or 'mode', else null
    function settingOf(ln){
      var te = preEnd();
      if (ln <= 0 || ln >= te) return null;
      var c = cmdOf(line(ln));
      return c && (c.key === 'size' || c.key === 'lang' || c.key === 'auto' || c.key === 'typing' || c.key === 'mode') ? c.key : null;
    }
    // Up/Down on an active setting step through its values, in a circle
    function settingArrow(ln, dir){
      var c = cmdOf(line(ln)), vals = c.key === 'size' ? SIZES : c.key === 'mode' ? scriptLang().modes : c.key === 'auto' ? scriptLang().autos : c.key === 'typing' ? scriptLang().typings : LANGS.map(function(L){ return L.name; });
      var cur = c.key === 'size' ? (c.value.trim() ? sizeOf(c.value) : '') : c.key === 'mode' ? vals[modeOf(c.value)] : c.key === 'auto' ? vals[autoOf(c.value)] : c.key === 'typing' ? vals[typingOf(c.value)] : ((langOf(c.value) || {}).name || ''), i = vals.indexOf(cur);
      i = i < 0 ? 0 : (i + dir + vals.length) % vals.length;
      // the new value and the renamed headings and commands are one change, so one Cmd+Z takes both back
      cm.operation(function(){
        put(' ' + vals[i], {line:ln, ch:c.label.length + 1}, {line:ln, ch:line(ln).length});
        preLabels();
        if (c.key === 'lang') transLang();
        caret(ln, line(ln).length);
      });
    }
    function isActiveLn(ln){ return !!(cueParts(ln) || isTransHead(ln) || settingOf(ln) || isActHead(ln)); }
    // Up/Down on an active act line switch between .act_new and .act_end; the title stays
    function actArrow(ln){
      var s = line(ln), c = s.match(ACT)[0], to = /new/i.test(c) ? '.act_end' : '.act_new', at = cm.getCursor().ch;
      put(to, {line:ln, ch:0}, {line:ln, ch:c.length});
      caret(ln, at);
    }
    // Whether the cue on line ln has dialogue (a parenthetical alone is none)
    function cueSpoken(ln, c){
      var said = line(ln).slice(c.second + 1), n = cm.lineCount();
      for (var i = ln + 1; i < n && !isBlank(line(i)); i++) said += ' ' + line(i);
      return said.replace(/\([^)]*\)?/g, '').trim() !== '';
    }
    // The name Up/Down just gave a cue that had none: until something else changes they go on through the names
    var namePick = null;
    function arrow(dir){
      var cur = cm.getCursor(), ln = cur.line;
      if (aiArrow(dir)) return;
      if (activeCue === ln && settingOf(ln) && !cm.somethingSelected()){ settingArrow(ln, dir); return; }
      if (activeCue === ln && isTransHead(ln) && !cm.somethingSelected()){ transArrow(ln, dir); return; }
      if (activeCue === ln && isActHead(ln) && !cm.somethingSelected()){ actArrow(ln); return; }
      var c = cueParts(ln);
      // From an empty line Up and Down go to the start of the line, not to the column the cursor came from (Down from
      // the end of a note, onto the empty line and on, lands at the start of the slugline, not in its middle)
      if (!cm.somethingSelected() && isBlank(line(ln))){ cm.setCursor({line:ln, ch:cur.ch}, {scroll:false}); return CodeMirror.Pass; }
      if (!c || activeCue !== ln || cm.somethingSelected()) return CodeMirror.Pass;
      if (c.ext && cur.ch >= c.ext.s && cur.ch <= c.ext.e){
        var Lx = scriptLang(), list = Lx.extList, at = extIndex(c.ext.text), idx = at < 0 ? -1 : list.indexOf(Lx.ext[at]);
        idx = idx < 0 ? 0 : (idx + dir + list.length) % list.length;
        put(list[idx], {line:ln, ch:c.ext.s}, {line:ln, ch:c.ext.e});
        caret(ln, c.ext.s + list[idx].length);
        return;
      }
      // Anywhere else on the cue line (also before the first or after the last comma) the name changes, but only while
      // nobody has said anything there: a name with dialogue belongs to it, and Up/Down just move the cursor. A cue
      // still without a name above its dialogue can be given one
      if (c.name.trim() && cueSpoken(ln, c) && !(namePick && namePick.ln === ln && namePick.v === cm.version())) return CodeMirror.Pass;
      {
        var L = nameLadder(ln), list = L.list, a = L.aboveLen;
        if (!list.length) return CodeMirror.Pass;
        var current = c.name.trim().toUpperCase(), j = -1;
        for (var i = 0; i < list.length; i++){ if (list[i].toUpperCase() === current){ j = i; break; } }
        if (j < 0){
          if (dir < 0) j = a > 0 ? a - 1 : 0;
          else j = a >= 2 ? a - 2 : 0;
        } else {
          j = Math.max(0, Math.min(list.length - 1, j + dir));
        }
        put(list[j], {line:ln, ch:1}, {line:ln, ch:c.nameEnd});
        caret(ln, 1 + list[j].length);
        namePick = {ln:ln, v:cm.version()};
        return;
      }
      return CodeMirror.Pass;
    }
    // Autocomplete on the title page: names and sluglines are completed only when it is on (or there is no title page)
    function autoOn(){ return autoOf(preValue(line, preEnd(), 'auto')) === 0; }
    // Of the names that fit the typed letters: the only one, or the shortest when all the others begin with it (ANNA
    // for A when ANNADFG is there too; typing D after ANNA then offers ANNADFG); none when two differ (ANNA, ANDREA)
    function pickHit(hits){
      if (hits.length < 2) return hits[0] || null;
      var short = hits.reduce(function(a, b){ return b.length < a.length ? b : a; }), u = short.toUpperCase();
      return hits.every(function(h){ return h.toUpperCase().indexOf(u) === 0; }) ? short : null;
    }
    // Typing inside a cue completes the name as soon as the typed letters lead to one known name (see pickHit)
    function completeName(){
      if (cm.somethingSelected()) return;
      var cur = cm.getCursor(), ln = cur.line, c = cueParts(ln);
      if (!c || cur.ch !== c.nameEnd) return;
      // markers typed in front of the name stay there and do not count as letters
      var all = line(ln).slice(1, c.nameEnd), lead = leadMarks(all), typed = all.slice(lead.length), up = typed.toUpperCase(), at = 1 + lead.length;
      if (!typed.trim() || /[_*]/.test(typed)) return;
      var hit = pickHit(allNames(ln).filter(function(n){ return n.toUpperCase().indexOf(up) === 0; }));
      if (!hit) return;
      // A completed name is always in capitals, also the letters already typed
      var full = hit.toUpperCase();
      if (full.length === typed.length){ if (typed !== full) put(full, {line:ln, ch:at}, {line:ln, ch:c.nameEnd}); return; }
      put(full, {line:ln, ch:at}, {line:ln, ch:c.nameEnd});
      cm.setSelection({line:ln, ch:at + full.length}, {line:ln, ch:at + typed.length});
    }
    // ---- Slugline completion: one segment at a time (HOUSE, then LIVING ROOM, then DAY), never the whole chain ----
    // A segment is completed as soon as the typed letters match exactly one segment already used at the same place
    // (same segments before it); times of day come only from times already used anywhere in the script, and nothing
    // after the time is offered. The completed rest is selected: typing overwrites it, Right arrow keeps it, Tab keeps it
    // (after a time Tab also moves on to the action line, after a location the cursor stays for " - ").
    var slugPend = null;
    function slugBody(s){ var m = s.match(/^\.(IE|EI|I|E)\s*/i); return m ? m[0].length : -1; }
    function slugSplit(body){
      var segs = [], re = new RegExp(SLUG_SEP.source, 'g'), last = 0, m;
      while ((m = re.exec(body))){ segs.push(body.slice(last, m.index)); last = re.lastIndex; }
      return {segs:segs, tail:body.slice(last)};
    }
    // The time word a segment starts with (longest match: SAME TIME before SAME), or ''
    function timeOf(seg){
      var t = seg.trim(), u = t.toUpperCase(), best = '';
      LANGS.forEach(function(L){ L.time.forEach(function(w){
        if (u.indexOf(w) === 0 && !/[A-Z0-9'À-ÖØ-Þ]/.test(u.charAt(w.length)) && w.length > best.length) best = w;
      }); });
      return best ? t.slice(0, best.length) : '';
    }
    // Segments of another slugline, cut after its time of day; parts.time is the index of the time segment or -1
    function slugParts(ln){
      var s = line(ln), p = slugSplit(s.slice(slugBody(s))), all = p.segs.concat([p.tail]), out = [];
      out.time = -1;
      for (var i = 0; i < all.length; i++){
        var x = noMarks(all[i].trim()).trim(), tm = i > 0 ? timeOf(x) : '';
        if (tm){ out.push(tm); out.time = i; break; }
        out.push(x);
      }
      return out;
    }
    function completeSlug(){
      slugPend = null;
      if (cm.somethingSelected()) return;
      var cur = cm.getCursor(), ln = cur.line, s = line(ln);
      if (!isSlugHead(ln) || cur.ch !== s.length) return;
      var off = slugBody(s);
      if (cur.ch <= off) return;
      var me = slugSplit(s.slice(off)), tail = me.tail.replace(/^\s+/, ''), lead = leadMarks(tail), typed = tail.slice(lead.length), up = typed.toUpperCase(), k = me.segs.length;
      // markers typed in front of the word stay there and do not count as letters
      if (!typed || /[_*]/.test(typed)) return;
      var pre = me.segs.map(function(x){ return noMarks(x.trim()).trim().toUpperCase(); });
      // Nothing is completed after the time of day
      for (var q = 1; q < k; q++){ if (timeOf(pre[q])) return; }
      var seen = {}, cands = [];
      function add(x){ var u = x.toUpperCase(); if (x && !seen[u]){ seen[u] = 1; cands.push(x); } }
      // Every location of every earlier slugline counts, INT. and EXT. alike and wherever it stood in its slugline (ROOM
      // after SHAFT is offered at the start too); locations already on this line are left out; times only after a location
      var mine = {}; pre.forEach(function(x){ mine[x] = 1; });
      var lines = idxLines('slug');
      for (var x = 0; x < lines.length; x++){
        var i = lines[x];
        if (i === ln || !isSlugHead(i)) continue;
        var parts = slugParts(i);
        for (var j = 0; j < parts.length; j++){
          if (j === parts.time){ if (k > 0) add(parts[j]); }
          else if (!mine[parts[j].toUpperCase()]) add(parts[j]);
        }
      }
      var hit = pickHit(cands.filter(function(x){ return x.toUpperCase().indexOf(up) === 0; }));
      if (!hit) return;
      // A completed segment is always in capitals, also the letters already typed
      var from = s.length - typed.length, full = hit.toUpperCase();
      if (full.length === typed.length){ if (typed !== full) put(full, {line:ln, ch:from}, {line:ln, ch:s.length}); return; }
      put(full, {line:ln, ch:from}, {line:ln, ch:s.length});
      cm.setSelection({line:ln, ch:from + full.length}, {line:ln, ch:from + typed.length});
      slugPend = {line:ln, a:from + typed.length, b:from + full.length, time:!!timeOf(full) && k > 0};
    }
    // Tab on a pending slugline completion: keep it; after a location stay on the line, after a time go on as usual
    function tabSlug(ln){
      var p = slugPend; slugPend = null;
      if (!p || p.line !== ln || !cm.somethingSelected()) return false;
      var r = cm.listSelections()[0];
      if (r.head.line !== ln || r.anchor.line !== ln || r.head.ch !== p.a || r.anchor.ch !== p.b) return false;
      if (p.time) return false;
      caret(ln, line(ln).length);
      return true;
    }
    // Reformat the whole script in one undoable step, keeping the cursor on the same character
    // Replaces the text by nt line by line: only the runs of lines that differ are written (one change each, all in one
    // step for Cmd+Z), so CodeMirror redraws those and not the whole script. The result is checked; should it differ,
    // the whole text is written as before
    function replaceLines(old, nt, origin){
      var O = old.split('\n'), N = nt.split('\n'), hunks = [], i = 0, j = 0, K = 40;
      while (i < O.length || j < N.length){
        if (i < O.length && j < N.length && O[i] === N[j]){ i++; j++; continue; }
        var i0 = i, j0 = j, done = false;
        while (!done && (i < O.length || j < N.length)){
          if (i < O.length && j < N.length && O[i] === N[j]){ done = true; break; }
          var hit = false;
          for (var k = 1; k <= K && !hit; k++){
            if (j < N.length && i + k < O.length && O[i + k] === N[j]){ i += k; hit = true; }
            else if (i < O.length && j + k < N.length && N[j + k] === O[i]){ j += k; hit = true; }
          }
          if (hit){ done = true; break; }
          if (i < O.length) i++;
          if (j < N.length) j++;
        }
        hunks.push({i0:i0, i1:i, j0:j0, j1:j});
      }
      for (var h = hunks.length - 1; h >= 0; h--){
        var u = hunks[h], add = N.slice(u.j0, u.j1);
        if (u.i1 < O.length) cm.replaceRange(add.length ? add.join('\n') + '\n' : '', {line:u.i0, ch:0}, {line:u.i1, ch:0}, origin);
        else if (u.i0 > 0) cm.replaceRange(add.length ? '\n' + add.join('\n') : '', {line:u.i0 - 1, ch:O[u.i0 - 1].length}, {line:O.length - 1, ch:O[O.length - 1].length}, origin);
        else cm.replaceRange(add.join('\n'), {line:0, ch:0}, {line:O.length - 1, ch:O[O.length - 1].length}, origin);
      }
      if (cm.getValue() !== nt){ replaceLines.fallbacks = (replaceLines.fallbacks || 0) + 1; cm.replaceRange(nt, {line:0, ch:0}, {line:cm.lastLine(), ch:line(cm.lastLine()).length}, origin); }
    }
    function reformat(){
      var old = cm.getValue(), filled = fillCues(old), nt = reformatText(filled.text);
      var pos = cm.getCursor(), idx = cm.indexFromPos(pos);
      var n = old.slice(0, idx).replace(/\s/g, '').length, onBlank = isBlank(line(pos.line));
      filled.ins.forEach(function(x){ if (x.at <= idx) n += x.text.replace(/\s/g, '').length; });
      var lastText = -1;
      for (var q = cm.lineCount() - 1; q >= 0; q--){ if (!isBlank(line(q))){ lastText = q; break; } }
      // Empty lines below the last text that hold the cursor stay (at most one empty line plus the cursor line)
      var tail = (onBlank && lastText >= 0 && pos.line > lastText) ? Math.min(pos.line - lastText, 2) : 0;
      nt += new Array(tail + 1).join('\n');
      if (nt === old) return;
      // The cursor stays where the writer left it: after the same character, on the same empty line, or before the same word
      var k = 0, i = 0;
      for (; i < nt.length && k < n; i++){ if (!/\s/.test(nt.charAt(i))) k++; }
      var target;
      cm.operation(function(){
        for (var m = 0; m < marks.length; m++) marks[m].clear();
        marks = []; markRanges = []; hid = [];
        replaceLines(old, nt, '+reformat');
        if (tail) target = {line:cm.lineCount() - 1, ch:0};
        else if (onBlank) target = n === 0 ? {line:0, ch:0} : {line:cm.posFromIndex(i).line + 1, ch:0};
        else {
          var j = i;
          if (idx > 0 && /\s/.test(old.charAt(idx - 1)) && idx < old.length && !/\s/.test(old.charAt(idx))){ while (j < nt.length && /\s/.test(nt.charAt(j))) j++; }
          target = cm.posFromIndex(j);
        }
        cm.setCursor(target);
        // Line classes (bars, widths, right aligned transitions) at once, so nothing shows in the wrong place first
        refresh();
      });
      cyc = null;
    }
    // Find the cursor (Cmd+Option+. or Ctrl+Shift+.): focus, center it in view, grow to the right from 3px to FIND_PX and back
    function findCursor(){
      cm.focus();
      centerCursor();
      requestAnimationFrame(function(){ pulseCursor(false); });
    }
    // The cursor grows to the right to FIND_PX and back. The grown cursor is a copy of the real one inside the editor, so it
    // has exactly its size and place and moves with the text while the page scrolls (Safari scrolls smoothly). With
    // inView, nothing happens while the cursor is outside the window (the page is not scrolled to it)
    function pulseCursor(inView){
      // not over the placeholder of an empty script (see hostHint): the cursor is where the eye already is
      if (hintLn >= 0) return;
      var cur = cm.cursorElement();
      if (!cur) return;
      if (inView){ var r = cur.getBoundingClientRect(); if (!r.height || r.bottom <= 0 || r.top >= (window.innerHeight || 0)) return; }
      var cs = getComputedStyle(cur), el = document.createElement('div');
      var cw = cur.style.width || '2px';
      el.style.cssText = 'position:absolute;z-index:5;pointer-events:none;left:' + cur.style.left + ';top:' + cur.style.top + ';height:' + cs.height + ';width:' + cw + ';background:' + cs.backgroundColor;
      cur.parentNode.appendChild(el);
      if (el.animate){
        var a = el.animate([{width:cw}, {width:FIND_PX + 'px'}, {width:cw}], {duration:FIND_MS, easing:'ease-in-out'});
        a.onfinish = function(){ el.remove(); };
      } else setTimeout(function(){ el.remove(); }, FIND_MS);
    }
    cm.setOption('extraKeys', {
      'Tab': function(){ tab(); },
      'Shift-Tab': function(){},
      'Enter': function(){ return enter(); },
      'Shift-Enter': function(){ dialogueNext(); },
      // A plain new line (no new paragraph): Option+Enter (Alt+Enter on Windows); Enter in the middle of a line does it too
      'Alt-Enter': 'newlineAndIndent',
      // Up/Down pick names or extensions on an active cue and move the cursor everywhere else
      'Down': function(){ return arrow(1); },
      'Alt-Up': function(){ paraMove(-1, false); }, 'Alt-Down': function(){ paraMove(1, false); },
      'Shift-Alt-Up': function(){ paraMove(-1, true); }, 'Shift-Alt-Down': function(){ paraMove(1, true); },
      'Ctrl-Up': function(){ paraMove(-1, false); }, 'Ctrl-Down': function(){ paraMove(1, false); },
      'Shift-Ctrl-Up': function(){ paraMove(-1, true); }, 'Shift-Ctrl-Down': function(){ paraMove(1, true); },
      'Up': function(){ return arrow(-1); },
      // All other commands: Cmd+Option on Mac, Ctrl+Shift on Windows
      'Cmd-Alt-Enter': function(){ reformat(); }, 'Shift-Ctrl-Enter': function(){ reformat(); },
      'Cmd-Alt-.': function(){ findCursor(); }, 'Shift-Ctrl-.': function(){ findCursor(); },
      'Cmd-Alt-1': function(){ setView(1); }, 'Shift-Ctrl-1': function(){ setView(1); },
      'Cmd-Alt-2': function(){ setView(2); }, 'Shift-Ctrl-2': function(){ setView(2); },
      'Cmd-Alt-3': function(){ setView(3); }, 'Shift-Ctrl-3': function(){ setView(3); },
      'Cmd-Alt-4': function(){ setView(4); }, 'Shift-Ctrl-4': function(){ setView(4); },
      // Cmd+Option+5 and 0 (Ctrl+Shift on Windows) are swallowed, so the browser does not open bookmarks or tabs while writing
      'Cmd-Alt-6': function(){ toggleNotes(); }, 'Shift-Ctrl-6': function(){ toggleNotes(); },
      'Cmd-Alt-7': function(){ togglePages(); }, 'Shift-Ctrl-7': function(){ togglePages(); },
      'Cmd-Alt-8': function(){ toggleScenes(); }, 'Shift-Ctrl-8': function(){ toggleScenes(); },
      'Cmd-Alt-9': function(){ togglePre(); }, 'Shift-Ctrl-9': function(){ togglePre(); },
      'Cmd-Alt-5': function(){}, 'Cmd-Alt-0': function(){},
      'Shift-Ctrl-5': function(){}, 'Shift-Ctrl-0': function(){},
      'Esc': function(){ if (view === 1) return CodeMirror.Pass; setView(1); },
      'Backspace': function(){ return backspace(); },
      'Delete': function(){ if (delPair(1)) return; return guard(1); }
    });
    // Cursor finding, views and notes also work when the editor has lost focus; the other numbers are swallowed there too,
    // so the browser never opens bookmarks or other pages with Cmd+Option+number (Ctrl+Shift+number on Windows)
    document.addEventListener('keydown', function(e){
      var mac = e.metaKey && e.altKey && !e.ctrlKey, win = e.ctrlKey && e.shiftKey && !e.metaKey && !e.altKey;
      if (!(mac || win) || cm.hasFocus()) return;
      if (e.code === 'Period'){ e.preventDefault(); findCursor(); return; }
      var d = /^(Digit|Numpad)([0-9])$/.exec(e.code);
      if (!d) return;
      e.preventDefault(); e.stopPropagation();
      var n = +d[2];
      if (n >= 1 && n <= 4) setView(n);
      else if (n === 6) toggleNotes();
      else if (n === 7) togglePages();
      else if (n === 8) toggleScenes();
      else if (n === 9) togglePre();
    }, true);
    // Typed , and ( : take the character back out, apply the shortcut, or put it back; other characters may add the slug/shot space or complete a name
    cm.on('inputRead', function(_cm, ch){
      if (ch.text.length !== 1) return;
      ownPara(ch);
      if (isActiveLn(cm.getCursor().line)) activeCue = cm.getCursor().line;
      var t = ch.text[0];
      if (t === '@'){ aiComplete(ch.from); return; }
      if (t !== ',' && t !== '('){
        if (t.length === 1 && !autoSpace() && autoOn()){ completeName(); completeSlug(); }
        return;
      }
      lastAuto = -1;
      var at = {line:ch.from.line, ch:ch.from.ch};
      if (line(at.line).charAt(at.ch) !== t) return;
      put('', at, {line:at.line, ch:at.ch + 1});
      caret(at.line, at.ch);
      var r = t === ',' ? comma() : openParen();
      if (r === CodeMirror.Pass){ put(t, at, at); caret(at.line, at.ch + 1); }
    });
    // Typing on an empty line with an empty line above it and a paragraph right below it (a slugline, say) starts a
    // paragraph of its own: an empty line goes in after the new text, so the paragraph below stays what it was. Part of
    // the same step, so one Cmd+Z takes both back
    function ownPara(ch){
      var ln = ch.from.line, s = line(ln);
      if (ch.from.ch !== 0 || isBlank(s) || s.length !== ch.text[0].length || cm.somethingSelected()) return;
      if (ln - 1 <= preEnd() || !isBlank(line(ln - 1)) || ln + 1 >= cm.lineCount() || isBlank(line(ln + 1))) return;
      put('\n', {line:ln, ch:s.length});
      caret(ln, s.length);
    }
    // Right aligned transition lines change where characters sit, so CodeMirror is told to measure again when they change
    var transKey = '', spacedFor = -1;
    // A new paragraph about to be written: the cursor on an empty line with another empty line above it (what Enter and Tab
    // make); it counts as a paragraph for the spacing, so nothing moves once typing starts. -1 if there is none
    function slotLine(){
      // an empty line right above a paragraph is no place for a new one (what is typed there joins that paragraph)
      var c = cm.getCursor().line;
      return (c > 0 && isBlank(line(c)) && isBlank(line(c - 1)) && (c + 1 >= cm.lineCount() || isBlank(line(c + 1)))) ? c : -1;
    }
    cm.on('cursorActivity', function(){
      var sl = slotLine();
      if (sl === spacedFor) return;
      var rs = [];
      if (spacedFor >= 0 && spacedFor < cm.lineCount()) rs.push(decoRange(spacedFor, spacedFor));
      if (sl >= 0) rs.push(decoRange(sl, sl));
      decorateLines(rs);
    });
    // Line classes (element kind, spacing, bars). decorate() works out every line; decorateLines(ranges) only the given
    // line ranges, after a change: the paragraphs it touched, the empty lines around them and the slugline of the scene
    // (its // mark depends on the notes in the scene). Classes are written only where they differ
    function decorate(){ decorateLines(null); }
    // Does the scene of the slugline at ln hold a note? (looks down to the next slugline)
    function sceneNoted(ln){
      for (var j = ln + 1, n = cm.lineCount(); j < n; j++){
        var t = line(j);
        if (!paraStart(j) || isBlank(t)) continue;
        if (slugDelta(t) >= 0) return false;
        if (NOTE.test(t) && !isMark(t)) return true;
      }
      return false;
    }
    // Does the note whose first line is nh belong to a dialogue block (the nearest paragraph above it that is no note)?
    function ownerDialog(nh){
      var te = preEnd(), j = nh - 1;
      while (j > te){
        while (j > te && isBlank(line(j))) j--;
        if (j <= te) return false;
        var h = paraHead(j);
        if (!isNoteHead(h)) return !!cueParts(h);
        j = h - 1;
      }
      return false;
    }
    // The lines whose classes can change when the lines a to b do: their whole paragraphs, the empty lines on either
    // side, the notes right below them (an AI paragraph is as wide as what it belongs to) and the slugline heading the scene
    function decoRange(a, b){
      var n = cm.lineCount(), last = n - 1;
      a = Math.max(0, Math.min(a, last)); b = Math.max(a, Math.min(b, last));
      while (a > 0 && !isBlank(line(a - 1))) a--;
      while (a > 0 && isBlank(line(a - 1))) a--;
      while (b < last && !isBlank(line(b + 1))) b++;
      while (b < last && isBlank(line(b + 1))) b++;
      while (b < last && isNoteHead(b + 1)){
        b++;
        while (b < last && !isBlank(line(b + 1))) b++;
        while (b < last && isBlank(line(b + 1))) b++;
      }
      var sl = a;
      while (sl > 0 && !(paraStart(sl) && slugDelta(line(sl)) >= 0)) sl--;
      return {a:a, b:b, slug:sl};
    }
    function decorateLines(ranges){
      var curLn = slotLine(), te = preEnd(), lang = langIn(line, te), n = cm.lineCount(), refreshAll = false;
      function empty(j){ return j !== curLn && isBlank(line(j)); }
      spacedFor = curLn;
      // the lines to work on, each once, in order
      var todo;
      if (!ranges) todo = null;
      else {
        var set = {};
        ranges.forEach(function(r){
          for (var i = Math.max(0, r.a); i <= Math.min(n - 1, r.b); i++) set[i] = 1;
          if (r.slug !== undefined && r.slug >= 0 && r.slug < n) set[r.slug] = 1;
        });
        // the title page is short and its chips follow the active line
        for (var t = 0; t <= Math.min(te, n - 1); t++) set[t] = 1;
        todo = Object.keys(set).map(Number).sort(function(x, y){ return x - y; });
      }
      function classes(i){
        var W = '', X = '';
        function want(where, cls){ if (where === 'wrap') W = W ? W + ' ' + cls : cls; else X = X ? X + ' ' + cls : cls; }
        if (i <= topGone) return {w:'sm-gone', x:''};
        var s = line(i);
        // Final Draft spacing: two empty lines before a slugline or a shot, one before everything else; the writer
        // types one, so the empty line right above a slugline is shown at double height
        // An empty line holding the cursor is a paragraph being written, so the spacing does not jump once typing starts
        // The double height goes to the empty line right above the slugline, so a cursor on it never sits on the bar
        if (empty(i) && !hid[i] && i > 0 && i + 1 < n && (isSlugHead(i + 1) || isShotHead(i + 1) || isActHead(i + 1))){
          var st = i;
          while (st > 0 && empty(st - 1)) st--;
          if (st - 1 > te) want('wrap', 'sm-sp2');
        }
        if (hid[i] || isBlank(s)) return {w:W, x:X};
        // A finished export command (/pdf alone in its paragraph) shows in colorRed, so Enter is known to run it
        if (i > te && (isCmdLn(i) || isFuelLn(i))){ want('text', 'sm-t-act sm-t-cmd'); return {w:W, x:X}; }
        if (i <= te || isMarkLn(i)){
          want('text', 'sm-t-act sm-t-note');
          if (i < te && headOf(s)) want('wrap', 'sm-head');
          if (i === activeCue && settingOf(i)) want('wrap', 'sm-set-on');
        }
        else if (isSlugLn(i)){
          // A scene holding notes shows // at the right end of its slugline bar, in the slugline's own colour
          var head = isSlugHead(i);
          want('wrap', 'sm-l-slug' + (head && sceneNoted(i) ? ' sm-n-note' : ''));
          want('text', head ? 'sm-t-s' + Math.min(slugDelta(s, lang), 12) : 'sm-t-act');
        }
        else if (isNoteLn(i)){ var nh = paraHead(i); want('text', noteClass(line(nh), s, nh === i, i + 1 < cm.lineCount() && !isBlank(line(i + 1)), nh !== i && AI_VERSIONS.test(line(nh)) && ownerDialog(nh))); }
        else if (isActLn(i)) want('text', isActHead(i) ? 'sm-t-acth' : 'sm-t-act');
        else if (isShotLn(i)) want('text', 'sm-t-act sm-t-shot');
        else if (isTransLn(i)) want('text', 'sm-t-trans');
        else if (isCueLn(i)) want('text', 'sm-t-cue');
        else if (blockCue(i) >= 0) want('text', /^\(/.test(s) ? 'sm-t-par' : 'sm-t-dlg');
        else { var ah = paraHead(i); want('text', 'sm-t-act'); if (isAction(line(ah), ah === i && (i + 1 >= n || isBlank(line(i + 1))))) want('wrap', 'sm-l-act'); }
        return {w:W, x:X};
      }
      // The whole script in one pass: every line read once, each paragraph's first line looked at once, and the notes of
      // each scene collected on the way; gives the same classes as classes(), which the line ranges use
      var T = null, H = null, noted = null, DLG = null;
      if (!todo){
        T = []; H = []; noted = {}; DLG = {};
        cm.eachLine(function(h){ T.push(h.text); });
        var head = 0, scene = -1, cue = false;
        for (var k = 0; k < n; k++){
          if (k === 0 || T[k - 1].trim() === '' || k - 1 === te) head = k;
          H[k] = head;
          if (head === k && k > te && T[k].trim() !== ''){
            if (slugDelta(T[k]) >= 0) scene = k;
            else if (NOTE.test(T[k]) && !isMark(T[k]) && scene >= 0) noted[scene] = 1;
            // a note belongs to the paragraph above it that is no note (see ownerDialog)
            if (NOTE.test(T[k]) && !isMark(T[k])) DLG[k] = cue;
            else cue = /^,([^,]*),(.*)$/.test(T[k]);
          }
        }
      }
      function emptyF(j){ return j !== curLn && T[j].trim() === ''; }
      function classesFast(i){
        var W = '', X = '';
        function want(where, cls){ if (where === 'wrap') W = W ? W + ' ' + cls : cls; else X = X ? X + ' ' + cls : cls; }
        if (i <= topGone) return {w:'sm-gone', x:''};
        var s = T[i], blank = s.trim() === '';
        if (emptyF(i) && !hid[i] && i > 0 && i + 1 < n && H[i + 1] === i + 1 && T[i + 1].trim() !== '' && (slugDelta(T[i + 1]) >= 0 || SHOT.test(T[i + 1]) || ACT.test(T[i + 1]))){
          var st = i;
          while (st > 0 && emptyF(st - 1)) st--;
          if (st - 1 > te) want('wrap', 'sm-sp2');
        }
        if (hid[i] || blank) return {w:W, x:X};
        var h0 = H[i], hs = T[h0];
        if (i > te && h0 === i && (i + 1 >= n || T[i + 1].trim() === '') && ((CMD_EXPORT.test(s) && exportReady(s)) || (CMD_FUEL.test(s) && exportReadyAll().fuel))){ want('text', 'sm-t-act sm-t-cmd'); return {w:W, x:X}; }
        if (i <= te || isMark(s)){
          want('text', 'sm-t-act sm-t-note');
          if (i < te && headOf(s)) want('wrap', 'sm-head');
          if (i === activeCue && settingOf(i)) want('wrap', 'sm-set-on');
        }
        else if (slugDelta(hs) >= 0){
          var isHead = h0 === i;
          want('wrap', 'sm-l-slug' + (isHead && noted[i] ? ' sm-n-note' : ''));
          want('text', isHead ? 'sm-t-s' + Math.min(slugDelta(s, lang), 12) : 'sm-t-act');
        }
        else if (NOTE.test(hs)) want('text', noteClass(hs, s, h0 === i, i + 1 < n && T[i + 1].trim() !== '', !!DLG[h0]));
        else if (ACT.test(hs)) want('text', h0 === i ? 'sm-t-acth' : 'sm-t-act');
        else if (SHOT.test(hs)) want('text', 'sm-t-act sm-t-shot');
        else if (TRANS.test(hs)) want('text', 'sm-t-trans');
        else if (h0 === i && /^,([^,]*),(.*)$/.test(s) && isBlank(s.match(/^,([^,]*),(.*)$/)[2])) want('text', 'sm-t-cue');
        else if (h0 < i && /^,([^,]*),(\s*)$/.test(hs)) want('text', /^\(/.test(s) ? 'sm-t-par' : 'sm-t-dlg');
        else { want('text', 'sm-t-act'); if (isAction(hs, h0 === i && (i + 1 >= n || T[i + 1].trim() === ''))) want('wrap', 'sm-l-act'); }
        return {w:W, x:X};
      }
      cm.operation(function(){
        function one(j){
          var c = T ? classesFast(j) : classes(j), oldX = cm.lineClass(j, 'text');
          if (cm.lineClass(j, 'wrap') !== c.w){ cm.removeLineClass(j, 'wrap'); if (c.w) cm.addLineClass(j, 'wrap', c.w); }
          if (oldX !== c.x){
            // a transition is right aligned, which moves its characters: CodeMirror measures again when one comes or goes
            if (/\bsm-t-trans\b/.test(oldX) !== /\bsm-t-trans\b/.test(c.x)) refreshAll = true;
            cm.removeLineClass(j, 'text'); if (c.x) cm.addLineClass(j, 'text', c.x);
          }
        }
        if (todo) todo.forEach(one); else for (var j = 0; j < n; j++) one(j);
      });
      if (refreshAll) cm.refresh();
      barCursor();
    }
    // ---- Margin numbers: not part of the text, so never edited, copied or saved ----
    // Page numbers (reading script) right of the editor, at the line where each page begins: colorForeground with a
    // period; whole script only (hidden in views 2 to 4); Cmd+Option+7 (Ctrl+Shift+7).
    // Scene numbers left of the left frame line, at each slugline, in colorForeground, without a period; off until
    // Cmd+Option+8 (Ctrl+Shift+8); shown in every view for the sluglines that are visible.
    var pagesOn = true, scenesOn = false, pageStarts = [], sceneStarts = [];
    function marginLayer(cls){ var d = document.createElement('div'); d.className = cls; host.appendChild(d); return d; }
    var pageLayer = marginLayer('sm-pages'), sceneLayer = marginLayer('sm-scenes'), cmdLayer = marginLayer('sm-scenes sm-cmds'), cmdStarts = [];
    // the arrows beside the findings of a proof, in the column of the ↵; the only signs in the margin that take the mouse
    var jumpLayer = marginLayer('sm-scenes sm-jumps'), jumpStarts = [];
    jumpLayer.addEventListener('mousedown', function(e){
      var k = [].indexOf.call(jumpLayer.children, e.target);
      if (k < 0 || !jumpStarts[k]) return;
      e.preventDefault(); e.stopPropagation();
      if (e.button === 0) aiJumpTo(jumpStarts[k].line);
    });
    // The lines that get one: the first line of each finding whose quoted words are in the script. Looked up after every
    // change, as a change anywhere can correct them; only paragraphs that begin with /AI PROOF are read
    function jumpLines(){
      var out = [], n = cm.lineCount();
      for (var i = preEnd() + 1; i < n; i++){
        if (!/^\/ai proof\b/i.test(line(i)) || !paraStart(i)) continue;
        for (i++; i < n && !isBlank(line(i)); i++) if (!hid[i] && aiJumpAt(i)) out.push({line:i, ch:0});
      }
      return out;
    }
    // the labels last written are kept next to the layer, so an unchanged list costs no reading of the page
    function fill(layer, labels, cls){
      var was = layer.smLabels || [];
      if (was.length === labels.length && was.every(function(x, k){ return x === labels[k]; })) return;
      while (layer.children.length > labels.length) layer.removeChild(layer.lastChild);
      var tops = layer.smTops || (layer.smTops = []);
      tops.length = Math.min(tops.length, labels.length);
      // a new number waits out of sight until it is placed
      while (layer.children.length < labels.length){ var n = document.createElement('div'); n.className = cls; n.style.top = '-9999px'; tops.push(-9999); layer.appendChild(n); }
      for (var k = 0; k < labels.length; k++) if (was[k] !== labels[k]) layer.children[k].textContent = labels[k];
      layer.smLabels = labels.slice();
    }
    // The editor has no inner scrolling, so each number keeps its place next to its line: positions are worked out
    // in document coordinates whenever the text or the layout changes, and the page scrolls numbers and text together
    var inLineMemo = new Map();
    function placePages(){
      var showPages = pagesOn && view === 1;
      pageLayer.style.display = showPages ? '' : 'none';
      sceneLayer.style.display = scenesOn ? '' : 'none';
      if (!showPages && !scenesOn && !cmdStarts.length && !jumpStarts.length) return;
      var wrap = cm.getWrapperElement(), origin = {line:0, ch:0};
      // From the editor's top edge to the top of its first line (the lines' padding)
      var lead = cm.charCoords(origin, 'window').top - wrap.getBoundingClientRect().top - cm.charCoords(origin, 'local').top;
      // A number at the first character of a line takes the line's top from CodeMirror's height map (no measuring, so
      // hundreds of page numbers cost next to nothing), plus the text's offset in its line; one inside a line (a page
      // that begins in the middle of a paragraph) is measured. Positions are only written when they change
      var off = cm.charCoords(origin, 'local').top - cm.heightAtLine(0, 'local');
      // a page beginning inside a line: how far below the line's top that character stands is measured once and kept
      // with the line until its text changes, then added to the line's top from the height map
      function inLine(p){
        var t = line(p.line), m = inLineMemo.get(p.line);
        var w = cm.contentWidth() + '|' + cm.defaultCharWidth() + '|' + cm.lineClass(p.line, 'text');
        if (!m || m.text !== t || m.ch !== p.ch || m.w !== w){
          m = {text:t, ch:p.ch, w:w, dy:cm.charCoords(p, 'local').top - cm.heightAtLine(p.line, 'local')};
          inLineMemo.set(p.line, m);
        }
        return cm.heightAtLine(p.line, 'local') + m.dy;
      }
      // Only the numbers in and near the window are placed (one window height above and below), plus those that were
      // there before and have to leave; the others follow once scrolling brings them near. So a new line at the top of
      // 500 pages moves a handful of numbers, not all of them
      var M = window.innerHeight || 1000;
      function firstAt(starts, ln){ var lo = 0, hi = starts.length; while (lo < hi){ var mid = (lo + hi) >> 1; if (starts[mid].line < ln) lo = mid + 1; else hi = mid; } return lo; }
      function place(layer, starts){
        var t0 = wrap.offsetTop + 'px', tops = layer.smTops || (layer.smTops = []);
        if (layer.smTop !== t0){ layer.style.top = t0; layer.smTop = t0; }
        if (!starts.length) return;
        var top = layer.getBoundingClientRect().top, y0 = -top - M, y1 = -top + window.innerHeight + M;
        function put(k){
          var p = starts[k], y = (p.ch === 0 ? cm.heightAtLine(p.line, 'local') + off : inLine(p)) + lead;
          if (tops[k] !== y){ layer.children[k].style.top = y + 'px'; tops[k] = y; }
        }
        var la = cm.lineAtHeight(y0 - lead, 'local'), lb = cm.lineAtHeight(y1 - lead, 'local');
        for (var k = Math.max(0, firstAt(starts, la) - 1); k < starts.length && starts[k].line <= lb + 1; k++) put(k);
        // numbers still standing in the window from before (a quick look at the kept positions, no reading of the page)
        for (var q = 0; q < tops.length && q < starts.length; q++) if (tops[q] >= y0 && tops[q] <= y1) put(q);
      }
      if (showPages) place(pageLayer, pageStarts);
      if (scenesOn) place(sceneLayer, sceneStarts);
      place(cmdLayer, cmdStarts);
      place(jumpLayer, jumpStarts);
    }
    // ---- Incremental page count: after a change only a few pages around it are laid out again ----
    // The known page starts are kept with the region of lines changed since (dirty, in today's line numbers, and how
    // many lines it gained). The layout runs again from a page start at least two pages before the change (a change can
    // move the end of the page before it, and a slugline looks one element ahead) and stops at the first page start after
    // the change that is also a known one: from there on everything is the same, only moved by the lines gained.
    // A change on the title page that leaves Page size, Language and the closing --- alone only moves the lines
    var PG = {starts:null, dirty:null, size:'', lang:'', te:-2, fulls:0};
    function pgDirty(d, from, to, added){
      var F = from.line, T = to.line, dl = added - (T - F);
      if (!d) return {a:F, b:F + added, delta:dl};
      var a = d.a < F ? d.a : (d.a > T ? d.a + dl : F), b = d.b < F ? d.b : (d.b > T ? d.b + dl : F + added);
      return {a:Math.min(a, F), b:Math.max(b, F + added), delta:d.delta + dl};
    }
    function pgSettings(get, te){ return {size:sizeOf(preValue(get, te, 'size')), lang:(langOf(preValue(get, te, 'lang') || '') || LANGS[0]).code}; }
    function pgHead(get, te, ln){ return ln === te + 1 || isBlank(get(ln - 1)) || isMark(get(ln - 1)); }
    // Page starts for the text given by get(k) and n lines, from the known starts and the changes since (d)
    function pgCompute(get, n, d, budget){
      var te = titleEnd(get, n), st = pgSettings(get, te), L = langIn(get, te), lines = st.size === 'US Letter' ? LETTER_LINES : A4_LINES;
      function full(){ PG.fulls++; return layoutFrom(get, n, te, L, lines, te + 1, false, null).starts; }
      var old = PG.starts;
      if (!old || st.size !== PG.size || st.lang !== PG.lang) return {starts:full(), size:st.size, lang:st.lang, te:te};
      if (!d) return {starts:old, size:st.size, lang:st.lang, te:te};
      var res = {size:st.size, lang:st.lang, te:te};
      // only the title page changed: the pages are the same, moved by the lines it gained
      if (d.b < te && te - PG.te === d.delta){
        res.starts = old.map(function(p){ return {line:p.line + d.delta, ch:p.ch}; });
        return res;
      }
      if (d.a <= Math.max(te, PG.te) + 1 || PG.te !== te){ res.starts = full(); return res; }
      // the paragraph the change begins in
      var e0 = Math.min(d.a, n - 1);
      while (e0 > te + 1 && !pgHead(get, te, e0)) e0--;
      // two known page starts before it that begin with a whole element
      var cand = [];
      for (var k = 0; k < old.length && old[k].line < e0; k++) if (old[k].ch === 0 && pgHead(get, te, old[k].line)) cand.push(k);
      // too close to the start for two: from the first line of the script on, still stopping where the pages meet again
      var j = cand.length < 2 ? -1 : cand[cand.length - 2], from = j < 0 ? te + 1 : old[j].line, oldB = d.b - d.delta;
      // budget: how many pages past the change are laid out now; a change that moves every page after it (a line more
      // on a full page) stops there at the start of an element, the pages further down keep their old places for the
      // moment and are laid out a little later in small steps (see pagesLater), so no keystroke waits for them
      var past = 0, cut = -1;
      var r = layoutFrom(get, n, te, L, lines, from, false, function(pos){
        if (pos.line <= d.b) return;
        past++;
        var head = pos.ch === 0 && pgHead(get, te, pos.line);
        if (!head) return;
        var o = pos.line - d.delta, lo = 0, hi = old.length - 1;
        if (o > oldB){
          while (lo <= hi){ var mid = (lo + hi) >> 1; if (old[mid].line < o) lo = mid + 1; else hi = mid - 1; }
          for (var m = lo; m < old.length && old[m].line === o; m++) if (old[m].ch === 0) return m;
        }
        if (budget !== undefined && past >= budget){ cut = pos.line; return -2; }
      });
      var out = old.slice(0, j + 1).concat(r.starts);
      if (r.stop >= 0) for (var m = r.stop + 1; m < old.length; m++) out.push({line:old[m].line + d.delta, ch:old[m].ch});
      if (r.stop === -2) for (var m2 = 0; m2 < old.length; m2++){ var nl = old[m2].line > oldB ? old[m2].line + d.delta : -1; if (nl > cut) out.push({line:nl, ch:old[m2].ch}); }
      res.starts = out;
      if (cut >= 0) res.pend = cut;
      return res;
    }
    // Should the incremental count ever fail, the pages are counted in full instead, so the editor goes on working
    function pgSafe(get, n, d, budget){
      try { return pgCompute(get, n, d, budget); }
      catch (e){
        if (window.console) console.error('scriptin: page count', e);
        var te = titleEnd(get, n), st = pgSettings(get, te);
        return {starts:layoutFrom(get, n, te, langIn(get, te), st.size === 'US Letter' ? LETTER_LINES : A4_LINES, te + 1, false, null).starts, size:st.size, lang:st.lang, te:te};
      }
    }
    function pgAdopt(r){ PG.starts = r.starts; PG.size = r.size; PG.lang = r.lang; PG.te = r.te; PG.dirty = r.pend >= 0 ? {a:r.pend, b:r.pend, delta:0} : null; PG.pend = r.pend >= 0; }
    // pages laid out at once past a change, and per later step
    var PG_NOW = 4, PG_STEP = 25;
    // Today's page starts (with any changes since the last count worked in)
    function pagesNow(budget){
      if (PG.starts && !PG.dirty) return PG.starts;
      pgAdopt(pgSafe(line, cm.lineCount(), PG.dirty, budget));
      return PG.starts;
    }
    // The pages a change moved further down than PG_NOW pages are laid out in steps between keystrokes; each step
    // shows its numbers at once
    var laterTimer = null;
    function pagesLater(){
      if (laterTimer || !PG.pend) return;
      laterTimer = setTimeout(function(){
        laterTimer = null;
        if (!PG.pend) return;
        pagesNow(PG_STEP);
        paginatePages({a:0, b:-1, delta:0});
        pagesLater();
      }, 0);
    }
    cm.on('changes', function(_cm, list){
      var ah = PG.ahead; PG.ahead = null;
      if (list.some(function(c){ return c.origin === 'setValue'; })){ PG.starts = null; PG.dirty = null; DEC.full = true; return; }
      // A change that a full redraw inside the same operation already saw (the title page shown for the first time
      // redraws everything before 'changes' arrives) is not worked in a second time: the lines below it would move twice
      for (var q = 0; q < list.length; q++){ if (!(list[q].seq <= DEC.seen)) DEC.dirty = pgDirty(DEC.dirty, list[q].from, list[q].to, list[q].text.length - 1); }
      var P = CodeMirror.cmpPos, c0 = list[0];
      if (ah && !PG.dirty && list.length === 1 && P(c0.from, ah.from) === 0 && P(c0.to, ah.to) === 0 && c0.text.join('\n') === ah.text){ pgAdopt(ah.r); return; }
      for (var k = 0; k < list.length; k++) PG.dirty = pgDirty(PG.dirty, list[k].from, list[k].to, list[k].text.length - 1);
    });
    // for the tests: the incremental page starts next to a full count
    cm.smPages = function(){ return {inc:pagesNow(), full:paginate(cm.getValue()), fulls:PG.fulls}; };
    cm.smPagesStep = function(b){ return pagesNow(b); };
    cm.smReplaceLines = function(nt){ cm.operation(function(){ replaceLines(cm.getValue(), nt, '+reformat'); }); return replaceLines.fallbacks || 0; };
    // for the tests: the hidden runs in use next to freshly worked out ones
    cm.smView = function(){ clearTimeout(timer); refreshChanged(); return {cur:JSON.stringify(markRanges), fresh:JSON.stringify(viewRanges())}; };
    // for the tests: cue and slugline lines from the index next to a full read
    cm.smIndex = function(){
      var cues = [], slugs = [];
      for (var i = 0; i < cm.lineCount(); i++){ if (cueParts(i)) cues.push(i); if (isSlugHead(i)) slugs.push(i); }
      return {cue:JSON.stringify(idxLines('cue').filter(function(i){ return !!cueParts(i); })), cueFull:JSON.stringify(cues),
        slug:JSON.stringify(idxLines('slug').filter(isSlugHead)), slugFull:JSON.stringify(slugs)};
    };
    // for the tests: the classes after the incremental update next to a full one
    cm.smClasses = function(){
      function snap(){ var o = []; for (var i = 0; i < cm.lineCount(); i++){ o.push(cm.lineClass(i, 'wrap') + '|' + cm.lineClass(i, 'text')); } return o; }
      clearTimeout(timer); refreshChanged(); var inc = snap(), ic = JSON.stringify(cmdStarts); decorate(); paginatePages(); return {inc:inc, full:snap(), cmdInc:ic, cmdFull:JSON.stringify(cmdStarts)};
    };
    function runsOnEnter(ln){ return isCmdLn(ln) || isFuelLn(ln) || !!aiCmdOn(ln); }
    // rng: after typing, the lines that changed ({a, b, delta} as for the line classes), so the export commands are only
    // looked for there; without it the whole script is read
    function paginatePages(rng){
      pageStarts = pagesNow(PG_NOW);
      pagesLater();
      fill(pageLayer, pageStarts.map(function(_, k){ return (k + 2) + '.'; }), 'sm-pagenum');
      // Scenes are counted over the whole script, so a number stays the same in every view (only read while shown)
      var labels = [], scene = 0;
      sceneStarts = [];
      if (scenesOn) for (var i = 0; i < cm.lineCount(); i++){
        if (!isSlugHead(i)) continue;
        scene++;
        if (hid[i]) continue;
        sceneStarts.push({line:i, ch:0}); labels.push(String(scene));
      }
      fill(sceneLayer, labels, 'sm-scenenum');
      // A recognised command (an export, /fuel, @AI) gets ↵ in the left margin, where scene numbers stand: Enter runs it
      var te = preEnd(), n = cm.lineCount();
      if (!rng){
        cmdStarts = [];
        for (var c = te + 1; c < n; c++) if (!hid[c] && runsOnEnter(c)) cmdStarts.push({line:c, ch:0});
      } else {
        var a = rng.a, b = rng.b, kept = [];
        // known commands above the changed lines stay, those below move with the lines gained; in between they are read again
        cmdStarts.forEach(function(p){ if (p.line < a) kept.push(p); else if (p.line > b - rng.delta) kept.push({line:p.line + rng.delta, ch:0}); });
        for (var c2 = Math.max(te + 1, a); c2 <= Math.min(b, n - 1); c2++) if (!hid[c2] && runsOnEnter(c2)) kept.push({line:c2, ch:0});
        kept.sort(function(x, y){ return x.line - y.line; });
        cmdStarts = kept;
      }
      fill(cmdLayer, cmdStarts.map(function(){ return '\u21b5'; }), 'sm-scenenum sm-cmdmark');
      jumpStarts = jumpLines();
      fill(jumpLayer, jumpStarts.map(function(){ return '↑'; }), 'sm-scenenum sm-ai-jump');
      // placed when the editor measures its lines next (reading positions now would make the browser lay out the page
      // in the middle of the keystroke)
      cm.afterLayout(placePages);
    }
    function togglePages(){ pagesOn = !pagesOn; paginatePages(); }
    // Lines move without a text change too (views, notes on and off, the spacing around a new paragraph):
    // place the numbers again after every redraw, once CodeMirror has measured the lines
    // The stylesheet and the font can arrive after the editor started (Safari draws the first time before they are in):
    // whenever the line height, the character width or the width of the text changes, the bands are measured again
    var bandKey = '';
    cm.on('update', function(){
      var k = bandKeyNow() + '|' + cm.contentWidth();
      if (k === bandKey) return;
      bandKey = k;
      setTimeout(function(){ if (Math.abs(cm.defaultTextHeight() - lineH()) > 0.5) cm.remeasure(); measureBand(); placePages(); }, 0);
    });
    // fonts that finish loading and the page's last stylesheet: CodeMirror measures again, then the bands
    function lateMeasure(){ if (Math.abs(cm.defaultTextHeight() - lineH()) > 0.5) cm.remeasure(); measureBand(); placePages(); }
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function(){ setTimeout(lateMeasure, 0); });
    window.addEventListener('load', function(){ setTimeout(lateMeasure, 0); });
    cm.on('update', placePages);
    // scrolling brings other numbers near the window: they are placed then (once per frame)
    var scrollPlace = false;
    window.addEventListener('scroll', function(){
      if (scrollPlace) return;
      scrollPlace = true;
      (window.requestAnimationFrame || setTimeout)(function(){ scrollPlace = false; cm.afterLayout(placePages); });
    }, {passive:true});
    function toggleScenes(){ scenesOn = !scenesOn; paginatePages(); }
    // ---- Final Draft import: an .fdx file dropped anywhere on the page replaces the script ----
    // The script's language decides the title page's words; Mode, Autocomplete and Typing stay as they were, the page size comes
    // from the file (the current one when it does not say). Only the first MAX_PAGES pages are taken: the text is cut
    // where page MAX_PAGES + 1 would begin. One change, so Cmd+Z brings the old script back.
    // Returns {ok, reason, lang, cut}; reason 'notfdx' (not a Final Draft script), 'language' (not English, German
    // or Italian) or 'readonly' (a script is still loading)
    function importFdx(xml){
      if (locked || (cm.view && cm.view.state.readOnly)) return {ok:false, reason:'readonly'};
      var r = readFdx(xml, window.DOMParser, LANGS, extIndex);
      if (!r.ok) return r;
      var L = r.lang, te = preEnd(), size = r.size || sizeOf(preValue(line, te, 'size'));
      var mode = modeOf(preValue(line, te, 'mode') || ''), auto = autoOf(preValue(line, te, 'auto') || ''), typing = typingOf(preValue(line, te, 'typing') || '');
      var one = function(v){ return (v || '').replace(/\s+/g, ' ').trim(); };
      var pre = '---\n\n' + HEAD + L.head.title + '\n' + L.cmd.title + ': ' + one(r.title) + '\n' + L.cmd.author + ': ' + one(r.author) + '\n\n' + HEAD + L.head.settings +
        '\n' + L.cmd.size + ': ' + size + '\n' + L.cmd.lang + ': ' + L.name + '\n' + L.cmd.auto + ': ' + L.autos[auto] + '\n' + L.cmd.typing + ': ' + L.typings[typing] + '\n' + L.cmd.mode + ': ' + L.modes[mode] + '\n\n---';
      return {ok:true, lang:L.code, cut:putScript(pre + (r.body ? '\n\n' + r.body : '') + '\n')};
    }
    // The text of a file takes the place of the whole script, cut where page MAX_PAGES + 1 would begin (true when it was)
    function putScript(text){
      var cut = false;
      for (var guard = 0; guard < 5; guard++){
        var st = layout(text, false).starts;
        if (st.length < MAX_PAGES) break;
        var p = st[MAX_PAGES - 1], lines = text.split('\n'), off = 0;
        for (var k = 0; k < p.line; k++) off += lines[k].length + 1;
        text = text.slice(0, off + p.ch).replace(/\s+$/, '') + '\n';
        cut = true;
      }
      cm.operation(function(){
        cm.replaceRange(text, {line:0, ch:0}, {line:cm.lastLine(), ch:line(cm.lastLine()).length}, '+restore');
        var first = preEnd() + 1;
        while (first < cm.lastLine() && isBlank(line(first))) first++;
        cm.setCursor({line:first, ch:0});
      });
      cm.focus();
      return cut;
    }
    cm.smImportFdx = importFdx;
    // ---- scriptin import: a .txt from /txt dropped on the page replaces the script ----
    // The file is the script as written, so everything comes back: marks, notes, title page and settings. A .txt can be
    // anything: it is taken when it has scriptin's title page or a paragraph that begins with one of its marks.
    // Returns {ok, reason, cut}; reason 'format' (no scriptin script) or 'readonly'
    var MARKED = /^(?:\.(?:i|e|ie|ei|t|s|act_new|act_end)\s+\S|,[^,\n]*,|\/\/)/i;
    function isScriptin(text){
      var ls = text.split('\n'), get = function(k){ return ls[k]; }, te = titleEnd(get, ls.length);
      for (var k = 1; k < te; k++) if (headOf(ls[k])) return true;
      for (var j = te + 1; j < ls.length; j++) if ((j === te + 1 || isBlank(ls[j - 1])) && MARKED.test(ls[j])) return true;
      return false;
    }
    function importTxt(raw){
      if (locked || (cm.view && cm.view.state.readOnly)) return {ok:false, reason:'readonly'};
      var text = String(raw).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\s+$/, '');
      // no UTF-8 text, or not from scriptin
      if (/[\u0000\uFFFD]/.test(text) || !isScriptin(text)) return {ok:false, reason:'format'};
      return {ok:true, cut:putScript(text + '\n')};
    }
    cm.smImportTxt = importTxt;
    // for the tests: the Final Draft file /fdx would download
    cm.smFdx = function(){ return writeFdx(fdxDoc(cm.getValue())); };
    cm.smPdfLayout = function(){ return pdfLayout(cm.getValue()); };
    // While a file is dragged over the window the script steps aside: only the frame lines stay, in colorBlue, with
    // the invitation between them (and, when there is a script, that it will be replaced). Browsers only tell what kind
    // of file it is on the drop, so the invitation shows for any single file the browser does not name as something
    // else; on the drop only an .fdx with Final Draft's XML or a .txt from scriptin is taken, anything else gets the message that it can't be imported (and never opens in the tab)
    var dropBox = document.createElement('div'), dropDepth = 0, dropMsgTimer = null;
    dropBox.className = 'sm-drop';
    // Every message is a title with its details below, one per line, in the page's language (?lang=), like /fuel and /mp4:
    // the invitation (drop), a file that is neither (format) and a Final Draft script in another language (language)
    var DROP_TEXTS = {
      en:{drop:'Drop your scene here to import', files:'scriptin (.txt) or Final Draft (.fdx)', max:'{n} pages max', replaces:'Replaces the current scene',
        format:'This file can\u2019t be imported', formatSub:'Only scriptin (.txt) or Final Draft (.fdx)',
        language:'This scene can\u2019t be imported', languageSub:'Only English, German, or Italian'},
      de:{drop:'Szene zum Importieren hier ablegen', files:'scriptin (.txt) oder Final Draft (.fdx)', max:'Max. {n} Seiten', replaces:'Ersetzt die aktuelle Szene',
        format:'Diese Datei kann nicht importiert werden', formatSub:'Nur scriptin (.txt) oder Final Draft (.fdx)',
        language:'Diese Szene kann nicht importiert werden', languageSub:'Nur Englisch, Deutsch oder Italienisch'},
      it:{drop:'Rilascia qui la tua scena per importarla', files:'scriptin (.txt) o Final Draft (.fdx)', max:'Massimo {n} pagine', replaces:'Sostituisce la scena attuale',
        format:'Impossibile importare questo file', formatSub:'Solo scriptin (.txt) o Final Draft (.fdx)',
        language:'Impossibile importare questa scena', languageSub:'Solo inglese, tedesco o italiano'}
    };
    function dropSay(key){ var T = DROP_TEXTS[uiLang()] || DROP_TEXTS.en; return T[key].replace('{n}', String(MAX_PAGES)); }
    cm.smDropSay = dropSay;
    dropBox.innerHTML = '<div class="sm-drop-main"></div><div class="sm-drop-sub"></div>';
    host.appendChild(dropBox);
    // null: no files are dragged; true: one file that may be right; 'format': one file the browser names as another kind;
    // false: several files, or a script that takes none now (locked, still loading)
    function dragFiles(e){
      var dt = e.dataTransfer;
      if (!dt || !dt.types || Array.prototype.indexOf.call(dt.types, 'Files') < 0) return null;
      var items = dt.items;
      if (locked || (cm.view && cm.view.state.readOnly)) return false;
      if (items && items.length){
        if (items.length !== 1 || items[0].kind !== 'file') return false;
        var t = items[0].type || '';
        if (t && !/xml|fdx|finaldraft|octet-stream|^text\/plain/i.test(t)) return 'format';
      }
      return true;
    }
    // msg: 'format' or 'language', without it the invitation
    function dropShow(on, msg){
      clearTimeout(dropMsgTimer);
      host.classList.toggle('sm-dropping', !!on);
      // a script below the title page (lines, not characters, after its closing ---)
      var has = false;
      if (on) for (var hl = preEnd() + 1, hn = cm.lineCount(); hl < hn && !has; hl++) has = !isBlank(line(hl));
      // the details, a smaller line each: the files, the page limit, and that a script there will be replaced
      dropBox.firstChild.textContent = dropSay(msg || 'drop');
      dropBox.lastChild.innerHTML = (msg ? [dropSay(msg + 'Sub')] : [dropSay('files'), dropSay('max')].concat(has ? [dropSay('replaces')] : [])).map(function(t){ return '<div>' + t + '</div>'; }).join('');
      if (on){
        var r = host.getBoundingClientRect(), vh = window.innerHeight || 800;
        // centred between the frame lines, in the middle of the part of the editor in the window
        var top = Math.max(r.top, 0), bottom = Math.min(r.bottom, vh);
        dropBox.style.top = ((bottom > top ? (top + bottom) / 2 : vh / 2) - r.top) + 'px';
      }
      if (msg) dropMsgTimer = setTimeout(function(){ dropShow(false); }, 2600);
    }
    window.addEventListener('dragenter', function(e){
      var ok = dragFiles(e);
      if (ok === null) return;
      e.preventDefault();
      dropDepth++;
      if (ok) dropShow(true, ok === 'format' ? ok : '');
    }, true);
    window.addEventListener('dragover', function(e){
      var ok = dragFiles(e);
      if (ok === null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = ok === true ? 'copy' : 'none';
    }, true);
    window.addEventListener('dragleave', function(e){
      var ok = dragFiles(e);
      if (ok === null) return;
      dropDepth = Math.max(0, dropDepth - 1);
      // letting go of a file of another kind ends as a dragleave, not as a drop: its message stays for its time
      if (!dropDepth && ok !== 'format') dropShow(false);
    }, true);
    window.addEventListener('drop', function(e){
      if (dragFiles(e) === null) return;
      e.preventDefault(); e.stopPropagation();
      dropDepth = 0;
      var f = e.dataTransfer.files && e.dataTransfer.files[0];
      var kind = f && /\.(fdx|txt)$/i.exec(f.name || '');
      if (!f || e.dataTransfer.files.length !== 1 || locked || (cm.view && cm.view.state.readOnly)){ dropShow(false); return; }
      if (!kind){ dropShow(true, 'format'); return; }
      dropShow(false);
      (f.text ? f.text() : new Promise(function(res){ var fr = new FileReader(); fr.onload = function(){ res(fr.result); }; fr.readAsText(f); })).then(function(text){
        if (/txt/i.test(kind[1])){ if (importTxt(text).reason === 'format') dropShow(true, 'format'); return; }
        var r = importFdx(text);
        if (!r.ok && r.reason === 'language') dropShow(true, 'language');
      }, function(){});
    }, true);
    // The title page always has an empty line right after the opening --- and right before the closing ---
    // Undo and redo leave the title page as they find it: the automatic fixes (empty lines, names, a script line below)
    // would otherwise be redone at once after every Cmd+Z, and Cmd+Z could never get past them
    var undoing = false;
    function preGaps(){
      if (undoing) return;
      var te = preEnd();
      if (te < 0) return;
      if (!isBlank(line(te - 1))) cm.replaceRange('\n', {line:te, ch:0}, {line:te, ch:0}, '+pre');
      if (!isBlank(line(1))) cm.replaceRange('\n', {line:0, ch:line(0).length}, {line:0, ch:line(0).length}, '+pre');
    }
    // The language on the title page names its headings and commands: switching Language: English to Deutsch turns
    // Title: into Titel: and → TITLE PAGE into → TITELSEITE; values stay as written
    function scriptLang(){ return langIn(line, preEnd()); }
    // After a change of language every transition, cue extension and time of day from the lists is written in the
    // new language
    function transLang(){
      var Ln = scriptLang(), list = Ln.trans;
      for (var k = preEnd() + 1; k < cm.lineCount(); k++){
        if (isSlugHead(k)){
          var sl = line(k), b0 = slugBody(sl), body = sl.slice(b0), re = new RegExp(SLUG_SEP.source, 'g'), mm, starts = [];
          while ((mm = re.exec(body))) starts.push(re.lastIndex);
          for (var q = 0; q < starts.length; q++){
            var seg = body.slice(starts[q]), lead = seg.length - seg.replace(/^\s+/, '').length, tw = timeOf(seg), ti;
            if (!tw) continue;
            ti = timeIndex(tw);
            if (ti >= 0 && tw.toUpperCase() !== Ln.time[ti]) put(Ln.time[ti], {line:k, ch:b0 + starts[q] + lead}, {line:k, ch:b0 + starts[q] + lead + tw.length});
            break;
          }
        }
        var c = cueParts(k), x;
        if (c && c.ext && (x = extIndex(c.ext.text)) >= 0 && c.ext.text.trim().toUpperCase() !== Ln.ext[x]) put(Ln.ext[x], {line:k, ch:c.ext.s}, {line:k, ch:c.ext.e});
        if (!isTransHead(k)) continue;
        var s = line(k), m = s.match(/^\.t\s*/i), i = transIndex(s.slice(m[0].length));
        if (i >= 0 && normTrans(s.slice(m[0].length)) !== normTrans(list[i])) put(list[i], {line:k, ch:m[0].length}, {line:k, ch:s.length});
      }
    }
    function preLabels(){
      if (undoing) return;
      var te = preEnd();
      if (te < 0) return;
      var lv = preValue(line, te, 'lang');
      if (lv === null) return;
      var L = langOf(lv) || LANGS[0];
      for (var k = 1; k < te; k++){
        var s = line(k), h = headOf(s), c = cmdOf(s);
        // values only come from Up/Down; anything else (an older typed value) becomes the proper one
        if (c && (c.key === 'lang' || c.key === 'size' || c.key === 'auto' || c.key === 'typing' || c.key === 'mode')){
          var want = ' ' + (c.key === 'lang' ? L.name : c.key === 'mode' ? L.modes[modeOf(c.value)] : c.key === 'auto' ? L.autos[autoOf(c.value)] : c.key === 'typing' ? L.typings[typingOf(c.value)] : sizeOf(c.value));
          if (c.value !== want){ cm.replaceRange(want, {line:k, ch:c.label.length + 1}, {line:k, ch:s.length}, '+pre'); s = line(k); c = cmdOf(s); }
        }
        if (h && s !== HEAD + L.head[h]) cm.replaceRange(HEAD + L.head[h], {line:k, ch:0}, {line:k, ch:s.length}, '+pre');
        else if (c && c.label !== L.cmd[c.key]) cm.replaceRange(L.cmd[c.key], {line:k, ch:0}, {line:k, ch:c.label.length}, '+pre');
      }
    }
    // refresh(): everything again (after a command: a view, notes, the title page, a setting). refreshChanged(): after
    // typing, only the lines around the changes since the last time get their classes again; it falls back to the whole
    // script when the hidden text, the title page or the language changed
    var DEC = {dirty:null, full:true, te:-2, lang:'', ready:'', seen:0};
    function refresh(){ DEC.full = true; refreshChanged(); }
    function refreshChanged(){
      preGaps();
      cm.operation(function(){
        var te = preEnd(), lang = scriptLang().code, rebuilt = false;
        // In a view (or with notes off) the hidden runs come from reading every paragraph. Typing inside one line that
        // keeps its paragraph what it was (no line more or less, the same kind of paragraph, the cursor still in the
        // paragraph it was in) cannot change them, so they are kept
        var d = DEC.dirty, keep = false;
        if (!DEC.full && d && d.delta === 0 && d.a === d.b && markRanges.length && (view !== 1 || notesOff) && te === DEC.te){
          var hd = paraHead(d.a), cur = paraHead(cm.getCursor().line), sig = JSON.stringify(paraType(hd, te));
          keep = hd === viewSig.head && sig === viewSig.sig && cur === viewSig.cur && paraEnd(hd) === viewSig.end;
        }
        if (!keep) rebuilt = applyView();
        // with runs hidden inside the script (a view, notes off), lines can move into or out of them while the runs keep
        // their numbers, so their classes are all worked out again unless the runs were kept above
        var inner = !keep && markRanges.some(function(r){ return !r.top; });
        // a change over many lines (Reformat, a long paste) is quicker as one pass over the whole script
        var big = !!d && d.b - d.a > 1500;
        // export commands light up or go dark everywhere when the script gains its first content or loses its last
        var rd = exportReadyAll(), ready = (rd.pdf ? 'p' : '') + (rd.txt ? 't' : '') + (rd.fuel ? 'f' : '');
        var full = DEC.full || rebuilt || inner || big || te !== DEC.te || lang !== DEC.lang || ready !== DEC.ready;
        if (full) decorate();
        else {
          var rs = [];
          if (DEC.dirty) rs.push(decoRange(DEC.dirty.a, DEC.dirty.b));
          if (spacedFor >= 0) rs.push(decoRange(spacedFor, spacedFor));
          var sl = slotLine(); if (sl >= 0) rs.push(decoRange(sl, sl));
          try { decorateLines(rs); }
          catch (e){ if (window.console) console.error('scriptin: line classes', e); decorate(); }
        }
        DEC.rng = full || !DEC.dirty ? (full ? null : {a:0, b:-1, delta:0}) : (function(){ var r = decoRange(DEC.dirty.a, DEC.dirty.b); return {a:r.a, b:r.b, delta:DEC.dirty.delta}; })();
        // a full redraw has seen every change made so far (see the 'changes' handler of the page count)
        if (full) DEC.seen = cm.changeSeq();
        DEC.dirty = null; DEC.full = false; DEC.te = te; DEC.lang = lang; DEC.ready = ready;
      });
      belowPre(); paginatePages(DEC.rng); applyTheme(); applyTyping(); undoing = false;
    }
    // Day or Night from the title page: the colours of OptS_theme_ui light or dark for the editor and the page behind it;
    // colorBlue of the other theme is the cursor on shot bars
    // Typing from the title page: Standard, or Typewriter (the line being typed stays at the middle of the window, see
    // cm6compat). The class sm-typewriter gives the editor room below its last line, so that line can reach the middle too
    function applyTyping(){
      var t = typingOf(preValue(line, preEnd(), 'typing'));
      if (t === typingOn) return;
      typingOn = t;
      host.classList.toggle('sm-typewriter', t === 1);
      cm.typewriterReset();
    }
    var themeOn = -1;
    function applyTheme(){
      var m = modeOf(preValue(line, preEnd(), 'mode'));
      if (m === themeOn) return;
      var t = themeColors(THEMES[m]), o = themeColors(THEMES[1 - m]);
      if (!t) return;
      themeOn = m;
      host.style.setProperty('--sm-bg', t.colorbackground); host.style.setProperty('--sm-fg', t.colorforeground);
      host.style.setProperty('--sm-blue', t.colorblue); host.style.setProperty('--sm-frame', t.colorframe);
      host.style.setProperty('--sm-inactive', t.colorinactive); if (t.colorred) host.style.setProperty('--sm-red', t.colorred);
      if (t.colormagenta) host.style.setProperty('--sm-magenta', t.colormagenta);
      if (t.colortype) host.style.setProperty('--sm-type', t.colortype);
      if (o && o.colorblue) host.style.setProperty('--sm-blue-alt', o.colorblue);
      host.setAttribute('data-mode', THEMES[m] === 'dark' ? 'night' : 'day');
      var dc = themeColors('light'), nc = themeColors('dark');
      if (dc) host.style.setProperty('--sm-blue-day', dc.colorblue);
      if (nc) host.style.setProperty('--sm-blue-night', nc.colorblue);
      var page = document.querySelector('.main-page');
      if (page) page.style.setProperty('background-color', t.colorbackground, 'important');
      // The footer (reusable ♻️ Footer) follows the script's mode too: text and lines in colorForeground, icons light or dark.
      // The menu above the editor (G_Nav, buttonLibrary_Nav) also takes the mode's background and frame colours.
      // The page reads these in Bubble, in the reusable ♻️ capacitor CSS on the page scriptin (colorInactive: the cue
      // names in the Guide's examples and the fine lines of its table)
      document.documentElement.style.setProperty('--sm-page-fg', t.colorforeground);
      document.documentElement.style.setProperty('--sm-page-bg', t.colorbackground);
      document.documentElement.style.setProperty('--sm-page-frame', t.colorframe);
      document.documentElement.style.setProperty('--sm-page-inactive', t.colorinactive);
      footerIcons();
      tellMode();
    }
    // The logo (logo_scriptinMachine on the page scriptin) follows the mode too: Bubble gets 'light' or 'dark' through the
    // Toolbox "JavaScript to Bubble" element j2bMode, whose value picks the logo of OptS_theme_ui light or dark.
    // Bubble may not have made bubble_fn_mode yet while the page loads, so it is tried again for a while
    var modeTimer = null, modeTries = 0;
    function tellMode(){
      clearTimeout(modeTimer);
      var fn = window.bubble_fn_mode;
      if (typeof fn === 'function'){ modeTries = 0; fn(THEMES[themeOn]); }
      else if (modeTries++ < 40) modeTimer = setTimeout(tellMode, 250);
    }
    // Social icons in the footer: the one for this mode from OptS_social_platform, found by the link next to it
    // (Bubble picks them by the Current User's theme, which a visitor who is not signed in does not have)
    var footerSeen = null, footerTries = 0;
    function footerIcons(){
      var os;
      try { os = window.app.option_sets.opts_social_platform.values; } catch (e){ return; }
      var night = themeOn === 1;
      [].forEach.call(document.querySelectorAll('.a1731945775135x560925517802601800 img'), function(img){
        var cell = img.closest('.a1731945775135x560925517802601800').parentNode, a = cell && cell.querySelector('a[href]');
        if (!a) return;
        var href = a.getAttribute('href') || '', pick = null, link = null;
        Object.keys(os).forEach(function(k){ var o = os[k]; if (o.db_value === 'public_link') link = o; else if (!pick && href.indexOf(o.db_value) >= 0) pick = o; });
        pick = pick || link;
        if (!pick) return;
        var src = String((night ? pick.icon_dark_image : pick.icon_image) || '');
        if (src.indexOf('//') === 0) src = 'https:' + src;
        if (src && img.getAttribute('src') !== src) img.setAttribute('src', src);
      });
      // The footer's repeating groups fill in after the page has loaded: watch the footer once it is there
      var f = document.querySelector('.a1731945775132x124084055742705760');
      if (f && f !== footerSeen && window.MutationObserver){
        footerSeen = f;
        var busy = false;
        new MutationObserver(function(){ if (busy) return; busy = true; setTimeout(function(){ footerIcons(); busy = false; }, 50); }).observe(f, {childList:true, subtree:true});
      } else if (!f && footerTries++ < 40) setTimeout(footerIcons, 500);
    }
    // A hidden title page always has a script line below it: with nothing after the closing --- the cursor would stay
    // invisible inside the hidden title page, and Tab or typing would go there
    function belowPre(){
      var te = preEnd();
      if (te < 0 || topGone < te) return;
      if (te === cm.lastLine() && !undoing){ cm.replaceRange('\n\n', {line:te, ch:line(te).length}, null, '+pre'); cm.setCursor({line:cm.lastLine(), ch:0}); return; }
      // a script opens with the cursor on line 0, inside the hidden title page: it goes to the first script line
      if (cm.getCursor().line <= te && !cm.somethingSelected()) cm.setCursor({line:Math.min(topGone + 1, cm.lastLine()), ch:0});
    }
    var timer = null;
    cm.on('changes', function(_cm, list){
      if (collapseAfter){ collapseAfter = false; cm.setCursor(CodeMirror.changeEnd(list[list.length - 1])); }
      undoing = list.some(function(c){ return c.origin === 'undo' || c.origin === 'redo'; });
      preGaps(); preLabels();
      for (var k = 0; k < list.length; k++){ if (list[k].origin !== ORIGIN){ cyc = null; break; } }
      // A whole new text (a script arriving from the database, or the newer local copy laid over it) is hidden and
      // coloured before the browser paints, so a hidden title page never flashes up as plain text
      var whole = false;
      // the title page is short and its bars follow every letter, so it is redrawn at once too
      var te = preEnd();
      // Edits the editor makes itself (a new paragraph from Enter or Tab, .i or .s getting their space, a ring step) change
      // the spacing and the bars, so they are drawn at once too: otherwise the new line first shows unformatted for a moment.
      // So do the AI paragraph and the answer streaming into it (origin *ai...)
      for (var w = 0; w < list.length; w++){ if (list[w].origin === 'setValue' || list[w].origin === '+restore' || list[w].origin === ORIGIN || /^\*ai/.test(list[w].origin || '') || list[w].from.line <= te + 1) whole = true; }
      // So is a line break gained or lost (Backspace on an empty line): the double space above a slugline would otherwise
      // go with the deleted line for a moment and the slugline jump up and back down
      for (var w2 = 0; w2 < list.length; w2++){ if (list[w2].text.length - 1 !== list[w2].to.line - list[w2].from.line) whole = true; }
      clearTimeout(timer);
      if (whole) refreshChanged(); else timer = setTimeout(refreshChanged, 30);
      clearTimeout(saveTimer); saveTimer = setTimeout(saveIdle, SAVE_MS);
      sync.changed();
    });
    cm.on('cursorActivity', barCursor);
    // The cursor never rests in hidden lines at the top (they have no height); it goes to the first visible line
    cm.on('cursorActivity', function(){
      if (topGone >= 0 && cm.getCursor().line <= topGone && !cm.somethingSelected() && topGone + 1 < cm.lineCount()) cm.setCursor({line:topGone + 1, ch:0});
    });
    // Notes on and off (Cmd+Option+6, Ctrl+Shift+6); Escape leaves it as it is.
    // A note hidden by Cmd+Option+6 or by the view stays visible while it holds the cursor, until the cursor leaves it.
    var noteCur = -1;
    function toggleNotes(){ notesOff = !notesOff; refresh(); }
    // Cmd+Option+9 (Ctrl+Shift+9): show or hide the preamble at the top; the first time it is just the commands
    function togglePre(){
      preOn = !preOn;
      var r = preRange();
      if (preOn){
        if (!r){
          var rest = cm.getValue().replace(/^\s+/, '');
          cm.replaceRange(preTemplate(LANGS[0]) + (rest || cm.lineCount() === 1 ? '\n\n' : ''), {line:0, ch:0}, {line:0, ch:0}, '+pre');
          r = preRange();
        } else if (preValue(line, r.e, 'size') === null && preValue(line, r.e, 'lang') === null){
          // A title page from before the settings gets them, in English and A4 (unhidden first, hidden text is read only)
          refresh();
          var last = r.e - 1;
          while (last > 0 && isBlank(line(last))) last--;
          cm.replaceRange('\n\n' + preSettings(LANGS[0], 'A4'), {line:last, ch:line(last).length}, null, '+pre');
          r = preRange();
        }
        // Settings from before the Mode line get it, Day, below Language (or Page size)
        if (preValue(line, r.e, 'mode') === null && (preValue(line, r.e, 'lang') !== null || preValue(line, r.e, 'size') !== null)){
          refresh();
          var ML = langOf(preValue(line, r.e, 'lang') || '') || LANGS[0], after = -1;
          for (var mk = 1; mk < r.e; mk++){ var mc = cmdOf(line(mk)); if (mc && (mc.key === 'lang' || (mc.key === 'size' && after < 0))) after = mk; }
          cm.replaceRange('\n' + ML.cmd.mode + ': ' + ML.modes[0], {line:after, ch:line(after).length}, null, '+pre');
          r = preRange();
        }
        // Settings from before the Autocomplete line get it, on, right above Mode
        if (preValue(line, r.e, 'auto') === null && preValue(line, r.e, 'mode') !== null){
          refresh();
          var AL = langOf(preValue(line, r.e, 'lang') || '') || LANGS[0];
          for (var ak = 1; ak < r.e; ak++){ var ac = cmdOf(line(ak)); if (ac && ac.key === 'mode') break; }
          cm.replaceRange(AL.cmd.auto + ': ' + AL.autos[0] + '\n', {line:ak, ch:0}, null, '+pre');
          r = preRange();
        }
        // Settings from before the Typing line get it, Standard, right above Mode
        if (preValue(line, r.e, 'typing') === null && preValue(line, r.e, 'mode') !== null){
          refresh();
          var TL = langOf(preValue(line, r.e, 'lang') || '') || LANGS[0];
          for (var tk = 1; tk < r.e; tk++){ var tc = cmdOf(line(tk)); if (tc && tc.key === 'mode') break; }
          cm.replaceRange(TL.cmd.typing + ': ' + TL.typings[0] + '\n', {line:tk, ch:0}, null, '+pre');
          r = preRange();
        }
        // A title page without its heading gets it, in its own language
        var hasHead = false;
        for (var hk = 1; hk < r.e; hk++){ if (headOf(line(hk)) === 'title') hasHead = true; }
        if (!hasHead){
          refresh();
          var HL = langOf(preValue(line, r.e, 'lang') || '') || LANGS[0];
          cm.replaceRange(HEAD + HL.head.title + '\n', {line:2, ch:0}, null, '+pre');
          r = preRange();
        }
        refresh(); // unhide first, a cursor cannot be placed inside hidden lines
        var first = 1;
        while (first < r.e - 1 && !isPreHead(first, r.e)) first++;
        cm.setCursor({line:first, ch:line(first).length});
        window.scrollTo(0, 0);
      } else if (r){
        // Nothing below the closing ---: add an empty line and an empty script line, or the cursor would land on the
        // hidden --- and typing there would break the fence
        if (r.e === cm.lastLine()) cm.replaceRange('\n\n', {line:r.e, ch:line(r.e).length}, null, '+pre');
        var c = cm.getCursor().line;
        if (c >= r.s && c <= r.e + 1){
          var nx = r.e + 1;
          while (nx < cm.lineCount() - 1 && isBlank(line(nx))) nx++;
          cm.setCursor({line:nx, ch:0});
        }
      }
      refresh();
      cm.focus();
    }
    cm.on('cursorActivity', function(){
      var ln = cm.getCursor().line, inNote = isNoteLn(ln) ? paraHead(ln) : -1;
      if ((notesOff || view !== 1) && noteCur >= 0 && inNote !== noteCur){ noteCur = inNote; refresh(); }
      else noteCur = inNote;
    });
    // The text ends with page MAX_PAGES: typing, Tab, Enter and pasting that would start another page are refused;
    // deleting, undo, redo, Reformat and loading a script always work.
    // Empty lines are not printed, but those at the end of the script count here like printed lines: the cursor line at
    // the end may lie at most on the last line of page MAX_PAGES (an empty line, then the cursor line, take the place of
    // the space and the first line of the next paragraph), so Enter cannot add lines below the last page either; one new
    // paragraph is always possible, for a note or an export command (they take no room)
    // Spaces at the end of a line do not wrap in the editor (as in print): they hang out to the right of the text column,
    // and the cursor with them. Returns where the cursor stands at the end of line ln: col characters into the last row
    // (w characters wide) of the printed run the line ends with (action, dialogue, parenthetical, slugline, transition),
    // and text, the line without its trailing spaces; null on the title page and for lines without a printed run (an
    // empty line, a cue alone, a note)
    function spaceRoom(get, n, ln, te){
      if (ln <= te) return null;
      var s = get(ln), text = s.replace(/\s+$/, ''), run = null;
      if (!text) return null;
      var p = ln;
      while (p > te + 1 && !isBlank(get(p - 1)) && !isMark(get(p - 1))) p--;
      var el = isMark(get(p)) ? null : elemReader(get, n, te, langIn(get, te), p)();
      if (el && el.pos.line === p) el.runs.forEach(function(x){ if (x.line === ln) run = x; });
      if (!run) return null;
      var st = wrapStarts(run.s, run.w), a = st[st.length - 1], mk = emphOf(run.s).mk, len = 0;
      for (var q = a; q < run.s.length; q++) if (!mk[q]) len++;
      return {col: len + s.length - text.length, w: run.w, text: text};
    }
    function tailLen(get, n){ var k = n - 1; while (k >= 0 && isBlank(get(k))) k--; return n - 1 - k; }
    function tailRoom(get, n, r){
      // the printed lines used on the last page, laid out from the last page start that begins with a whole element
      var te = r.te, lines = r.size === 'US Letter' ? LETTER_LINES : A4_LINES, from = te + 1, before = 0;
      for (var k = r.starts.length - 1; k >= 0; k--) if (r.starts[k].ch === 0 && pgHead(get, te, r.starts[k].line)){ from = r.starts[k].line; before = k + 1; break; }
      var run = layoutFrom(get, n, te, langIn(get, te), lines, from, false, null);
      // always room for one new paragraph at the end (an empty line and the cursor line), even on full pages: a note or
      // an export command can be started there, anything printed is refused by the page count
      return Math.max(2, (MAX_PAGES - (before + run.starts.length + 1)) * lines + (lines - run.y));
    }
    // Page size, Language, Autocomplete, Typing and Mode lines cannot be typed in or deleted on their own; Up/Down change the value. A change that
    // takes the whole line with it (a selection from above to below it) still works
    // Invisible control characters (Ctrl+Option+Z on a Mac types one, CodeMirror shows them as red dots) never get in
    var CTRL = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\uFEFF]/g;
    cm.on('beforeChange', function(_cm, ch){
      if (!ch.update || !/^(\+input|paste|\*compose|drag)/.test(ch.origin || '')) return;
      var t = ch.text.join('\n');
      if (!CTRL.test(t)) return;
      CTRL.lastIndex = 0;
      var clean = t.replace(CTRL, '');
      if (clean === '' && CodeMirror.cmpPos(ch.from, ch.to) === 0){ ch.cancel(); return; }
      ch.update(ch.from, ch.to, clean.split('\n'));
    });
    // Capitals while typing, as Reformat writes them: sluglines, shots and transitions after .i .e .ie .ei .s .t and
    // a space (the short form itself stays lowercase, the lines below the first too), cues between the two commas,
    // extension included, and the name of the role after /fuel and its space. Only typed letters; pasted text is left
    // to Reformat
    var CAPS_HEAD = /^\.(ie|ei|i|e|s|t|act_new|act_end)(\s+|$)/i;
    cm.on('beforeChange', function(_cm, ch){
      if (!ch.update || ch.origin !== '+input' || ch.text.length !== 1 || ch.from.line !== ch.to.line) return;
      var t = ch.text[0];
      if (t.toUpperCase() === t) return;
      var ln = ch.from.line;
      if (ln <= preEnd()) return;
      var s = line(ln), a = ch.from.ch, ns = s.slice(0, a) + t + s.slice(ch.to.ch), from = -1, to = Infinity, m;
      if (paraStart(ln)){
        if ((m = ns.match(CAPS_HEAD)) && m[2]) from = m[0].length;
        else if ((m = ns.match(/^\s*\/fuel /i))) from = m[0].length;
        else if (ns.charAt(0) === ','){ from = 1; var c2 = ns.indexOf(',', 1); if (c2 >= 0) to = c2; }
      } else if ((m = line(paraHead(ln)).match(CAPS_HEAD)) && m[2]) from = 0;
      if (from < 0) return;
      // .i, space, e: the automatic space makes it .ie (see autoSpace), the e stays lowercase
      if (lastAuto === ln && a === 3 && /^\.(i e|e i)$/i.test(ns)) return;
      var out = '';
      for (var k = 0; k < t.length; k++) out += (a + k >= from && a + k < to) ? t.charAt(k).toUpperCase() : t.charAt(k);
      if (out !== t) ch.update(ch.from, ch.to, [out]);
    });
    // A change that starts inside the hidden title page and reaches into the script (Cmd+A, then typing or Backspace)
    // is moved to start right after the hidden lines, with the script set off by an empty line: CodeMirror would put the
    // new text in front of the read only title page and break it. Afterwards the cursor stands after the new text, so the
    // old selection over the hidden title page is gone. The result is one change, so one Cmd+Z takes it all back
    var collapseAfter = false;
    cm.on('beforeChange', function(_cm, ch){
      var o = ch.origin || '';
      if (!ch.update || o === 'setValue' || o === 'undo' || o === 'redo' || o === '+restore' || o === '+reformat') return;
      var te = preEnd();
      if (te < 0 || topGone < te) return;
      var P = CodeMirror.cmpPos, first = {line:topGone + 1, ch:0};
      if (topGone + 1 > cm.lastLine() || P(ch.from, first) >= 0 || P(ch.to, first) < 0) return;
      ch.update({line:topGone, ch:line(topGone).length}, ch.to, (topGone > te ? [''] : ['', '']).concat(ch.text));
      ch.smKeep = true; collapseAfter = true;
    });
    // A whole new text laid over the old one (the newer local copy over the server version) must replace everything:
    // hidden text is read only, and CodeMirror would keep it and put the new text in front of it (a second title page)
    cm.on('beforeChange', function(_cm, ch){
      if (ch.origin !== '+restore') return;
      for (var m = 0; m < marks.length; m++) marks[m].clear();
      marks = []; markRanges = []; hid = []; topGone = -1;
    });
    cm.on('beforeChange', function(_cm, ch){
      if (ch.origin === 'setValue' || ch.origin === 'undo' || ch.origin === 'redo' || ch.origin === ORIGIN || ch.origin === '+pre' || ch.origin === '+reformat' || ch.origin === '+restore') return;
      if (ch.smKeep) return; // the editor's own delete of everything below a hidden title page
      var a = ch.from.line, b = ch.to.line;
      if (settingOf(a) || settingOf(b)) { ch.cancel(); return; }
      // The commands Title: and Author: (with the space after them) and the → headings are fixed, the values are free
      var te = preEnd();
      function locked(pos){
        if (pos.line <= 0 || pos.line >= te) return false;
        var s = line(pos.line);
        if (headOf(s)) return true;
        var c = cmdOf(s);
        return !!c && (c.key === 'title' || c.key === 'author') && pos.ch < c.label.length + 1 + (s.charAt(c.label.length + 1) === ' ' ? 1 : 0);
      }
      if (te > 0 && (locked(ch.from) || (b !== a || ch.to.ch !== ch.from.ch) && locked(ch.to))) { ch.cancel(); return; }
      // The opening and the closing --- stay as they are (Backspace at the start of the script would join it to the
      // closing --- and the title page would be gone); a change that takes the whole title page with it still works
      if (te > 0){
        var whole = a === 0 && ch.from.ch === 0 && (b > te || (b === te && ch.to.ch === line(te).length));
        var fence = function(l){ return l === 0 || l === te; };
        if (!whole && (fence(a) || fence(b))) ch.cancel();
      }
    });
    // Never two spaces in a row, whatever puts them there: typing, pasting, deleting the word between two spaces, a
    // browser's own text replacement (Safari sends a second space as insertReplacementText, which no key handler sees).
    // Inside the new text a run of spaces or tabs becomes one space; where it meets a space before or after it, its own
    // space goes; a deletion that would bring two spaces together takes one of them too. Line breaks stay as they are
    var SP = /[ \t\u00a0]/, SPS = /[ \t\u00a0]{2,}|\t|\u00a0/g;
    cm.on('beforeChange', function(_cm, ch){
      if (!ch.update || !/^(\+input|paste|\*compose|drag|\+delete)/.test(ch.origin || '')) return;
      var F = ch.from.line, T = ch.to.line, before = line(F).slice(0, ch.from.ch), after = line(T).slice(ch.to.ch);
      var txt = ch.text.map(function(t){ return t.replace(SPS, ' '); }), A = txt.length - 1, to = ch.to;
      if (SP.test(before.slice(-1))) while (SP.test(txt[0].charAt(0))) txt[0] = txt[0].slice(1);
      if (SP.test(after.charAt(0))) while (SP.test(txt[A].slice(-1))) txt[A] = txt[A].slice(0, -1);
      if (A === 0 && txt[0] === '' && SP.test(before.slice(-1)) && SP.test(after.charAt(0)) && CodeMirror.cmpPos(ch.from, ch.to) !== 0) to = {line:T, ch:ch.to.ch + 1};
      if (to === ch.to && txt.join('\n') === ch.text.join('\n')) return;
      if (txt.join('\n') === '' && CodeMirror.cmpPos(ch.from, to) === 0){ ch.cancel(); return; }
      ch.update(ch.from, to, txt);
    });
    cm.on('beforeChange', function(_cm, ch){
      if (ch.origin === 'setValue' || ch.origin === 'undo' || ch.origin === 'redo' || ch.origin === ORIGIN || ch.origin === '+pre' || ch.origin === '+reformat' || ch.origin === '+restore') return;
      if (ch.smKeep) return; // the editor's own delete of everything below a hidden title page
      var a = ch.from.line, b = ch.to.line;
      if (settingOf(a) || settingOf(b)) { ch.cancel(); return; }
      // The commands Title: and Author: (with the space after them) and the → headings are fixed, the values are free
      var te = preEnd();
      function locked(pos){
        if (pos.line <= 0 || pos.line >= te) return false;
        var s = line(pos.line);
        if (headOf(s)) return true;
        var c = cmdOf(s);
        return !!c && (c.key === 'title' || c.key === 'author') && pos.ch < c.label.length + 1 + (s.charAt(c.label.length + 1) === ' ' ? 1 : 0);
      }
      if (te > 0 && (locked(ch.from) || (b !== a || ch.to.ch !== ch.from.ch) && locked(ch.to))) { ch.cancel(); return; }
      // The opening and the closing --- stay as they are (Backspace at the start of the script would join it to the
      // closing --- and the title page would be gone); a change that takes the whole title page with it still works
      if (te > 0){
        var whole = a === 0 && ch.from.ch === 0 && (b > te || (b === te && ch.to.ch === line(te).length));
        var fence = function(l){ return l === 0 || l === te; };
        if (!whole && (fence(a) || fence(b))) ch.cancel();
      }
    });
    // One space at the end of a line, whatever puts it there: typing, pasting, a browser's own text replacement (Safari
    // on a Mac sends a second space as insertReplacementText, which no key handler sees). Spaces the change would add
    // beyond one at the line's end are taken out of the change; a change left with nothing to do is dropped
    cm.on('beforeChange', function(_cm, ch){
      if (!ch.update || !/^(\+input|paste|\*compose|drag|\+delete)/.test(ch.origin || '') || ch.text.length !== 1) return;
      var F = ch.from.line, before = line(F).slice(0, ch.from.ch), ins = ch.text[0], after = line(ch.to.line).slice(ch.to.ch);
      if (!/\s$/.test(ins) || !isBlank(after)) return;
      // the spaces after the change count too (Safari puts its space in front of the one already there)
      var cut = ins;
      while (/\s$/.test(cut) && /\s\s$/.test(before + cut + after)) cut = cut.slice(0, -1);
      if (cut === ins) return;
      if (cut === '' && CodeMirror.cmpPos(ch.from, ch.to) === 0){ ch.cancel(); return; }
      ch.update(ch.from, ch.to, [cut]);
    });
    cm.on('beforeChange', function(_cm, ch){
      if (ch.origin === 'setValue' || ch.origin === 'undo' || ch.origin === 'redo' || ch.origin === '+reformat' || ch.origin === '+restore') return;
      // only deleting (new lines go through: a line break can split a paragraph, and empty lines at the end count)
      if (ch.text.length === 1 && ch.text[0] === '') return;
      // the text as it would be after this change, read line by line without building it: only the pages around the
      // change are laid out again (see the incremental page count)
      var F = ch.from.line, T = ch.to.line, A = ch.text.length - 1, dl = A - (T - F), nl = ch.text.slice();
      nl[0] = line(F).slice(0, ch.from.ch) + nl[0]; nl[A] = nl[A] + line(T).slice(ch.to.ch);
      var get = function(k){ return k < F ? line(k) : k <= F + A ? nl[k - F] : line(k - dl); };
      // Notes hold at most NOTE_MAX characters after their // (line breaks not counted), and after the / that begins a
      // paragraph at most CMD_MAX characters go in (as many as the longest command has); typing the / itself in front of
      // a paragraph's text still works (on the way to // for a note). Checked in every paragraph the change ends up in
      var nN = cm.lineCount() + dl, teN = titleEnd(get, nN), pa = Math.max(F, teN + 1);
      while (pa > teN + 1 && !isBlank(get(pa - 1))) pa--;
      while (pa <= F + A && pa < nN){
        if (isBlank(get(pa))){ pa++; continue; }
        var pe = pa, h0 = get(pa), m0, len = 0, q;
        while (pe + 1 < nN && !isBlank(get(pe + 1))) pe++;
        if (NOTE.test(h0)){
          // an AI paragraph is as long as its answer
          if (!AI_PARA.test(h0)){
            len = h0.length - 2; for (q = pa + 1; q <= pe; q++) len += get(q).length;
            if (len > NOTE_MAX){ ch.cancel(); return; }
          }
        } else if ((m0 = /^\s*\/(?!\/)/.exec(h0)) && pe === pa){
          // only a paragraph of one line is a command (one of more lines is printed and counted like any other)
          len = h0.length - m0[0].length;
          var front = F === pa && A === 0 && ch.from.ch + ch.text[0].length <= m0[0].length;
          if (len > (/^\s*\/fuel /i.test(h0) ? FUEL_MAX : CMD_MAX) && !front){ ch.cancel(); return; }
        }
        pa = pe + 1;
      }
      // exact in a script of up to one page more than the limit; in a longer one (only an opened script can be longer)
      // the pages far below are counted a moment later, like the page numbers
      var longer = !!PG.starts && PG.starts.length + 1 > MAX_PAGES + 1, now = pagesNow(longer ? PG_NOW : undefined);
      var r = pgSafe(get, cm.lineCount() + dl, pgDirty(PG.dirty, ch.from, ch.to, A), longer ? PG_NOW : undefined), pages = r.starts.length + 1;
      if (pages > MAX_PAGES && pages > now.length + 1){ ch.cancel(); return; }
      // more empty lines at the end than before: they must fit on the pages left (see tailRoom)
      if (ch.origin !== '+pre'){
        var tail = tailLen(get, cm.lineCount() + dl);
        if (tail > tailLen(line, cm.lineCount()) && tail > tailRoom(get, cm.lineCount() + dl, r)){ ch.cancel(); return; }
      }
      // Spaces typed at the end of a line (see spaceRoom): one space between words, as in print, so a second space there
      // is not taken; and at the page limit a space is only taken while a letter typed next still fits on the pages
      if ((ch.origin === '+input' || ch.origin === 'paste') && A === 0 && ch.text[0] !== '' && isBlank(ch.text[0]) && isBlank(line(T).slice(ch.to.ch))){
        if (ch.text[0].length > 1 || /\s$/.test(line(F).slice(0, ch.from.ch))){ ch.cancel(); return; }
        var sr = spaceRoom(get, cm.lineCount() + dl, F, r.te);
        if (sr && sr.col + 1 > sr.w){
          // a letter now would begin a new row: the line as it would be with a word one row long after the spaces
          var probe = function(k){ return k === F ? sr.text + ' ' + new Array(sr.w + 1).join('x') : get(k); };
          var pp = pgSafe(probe, cm.lineCount() + dl, pgDirty(PG.dirty, ch.from, ch.to, A), longer ? PG_NOW : undefined).starts.length + 1;
          if (pp > MAX_PAGES && pp > now.length + 1){ ch.cancel(); return; }
        }
      }
      // kept, so the count after the change needs no second run when the change goes in exactly like this
      PG.ahead = {r:r, from:ch.from, to:ch.to, text:ch.text.join('\n')};
    });
    // A locked script (after /fuel): the last check, after every other one has shaped the change. The Mode line and the
    // title page's own additions go through, and the locked text follows them; otherwise only what lockedExtra allows:
    // empty lines and one export command on its way. Nothing of it is ever saved (see lockScript)
    cm.on('beforeChange', function(_cm, ch){
      if (!locked || fuelOwn || ch.canceled) return;
      var o = ch.origin || '';
      if (o === 'setValue') return;
      lockedNext = null;
      var cur = cm.getValue(), next = cur.slice(0, cm.indexFromPos(ch.from)) + ch.text.join('\n') + cur.slice(cm.indexFromPos(ch.to));
      if (o === '+pre' || (ch.from.line === ch.to.line && settingOf(ch.from.line) === 'mode')){
        if (cur === lockedText){ lockedNext = next; return; }
        // with lines added for an export further down: the same change in the locked text, which has the same lines
        // above the first added one (the title page and its additions are always above them)
        var bl = lockedText.split('\n'), cl = cur.split('\n'), same = 0;
        while (same < bl.length && same < cl.length && bl[same] === cl[same]) same++;
        if (ch.to.line < same){
          var off = function(p){ var n = 0; for (var k = 0; k < p.line; k++) n += bl[k].length + 1; return n + p.ch; };
          lockedNext = lockedText.slice(0, off(ch.from)) + ch.text.join('\n') + lockedText.slice(off(ch.to));
          return;
        }
        ch.cancel(); return;
      }
      if (!lockedExtra(lockedText, next)) ch.cancel();
    });
    cm.on('changes', function(){ if (lockedNext !== null){ lockedText = lockedNext; lockedNext = null; } });
    // Leaving the cue line ends the active cue; a click into a cue makes it active
    cm.on('mousedown', function(){
      clicked = true;
      setTimeout(function(){ clicked = false; var ln = cm.getCursor().line; activeCue = isActiveLn(ln) ? ln : -1; }, 0);
    });
    cm.on('cursorActivity', function(){
      var was = activeCue, ln = cm.getCursor().line;
      if (clicked) activeCue = isActiveLn(ln) ? ln : -1; // at once, an arrow key right after the click already counts
      else if (ln !== activeCue) activeCue = -1;
      if ((settingOf(was) || settingOf(activeCue)) && was !== activeCue) decorateLines([]);
    });
    refresh(); // the text from this browser is hidden and coloured at once too
    measureBand();
    paginatePages();
    hostHint(); // a yes from the last visit: the placeholder of an empty script is there at once
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ cm.refresh(); measureBand(); placePages(); });
    // The italic face only loads once italic text is drawn; until then the browser measures a fallback, so load it up front
    // and measure again, or lines with *italic* would wrap differently from the printed page
    if (document.fonts && document.fonts.load) document.fonts.load("italic 21px 'GTPressuraMonoRegular'").then(function(){ cm.refresh(); measureBand(); placePages(); }, function(){});
    window.addEventListener('resize', function(){ measureBand(); placePages(); });
    // About and Guide hide the editor (Bubble hides its element htmlCapacitor). When it is shown again it is measured anew
    // and takes the focus, so the cursor shows at once, where it was, without a click; if the cursor is in the window it
    // grows once as with Cmd+Option+. (the page is not scrolled to it)
    if (window.ResizeObserver){
      var shown = host.offsetWidth > 0;
      // the cursor gets its place a few frames after the editor shows; wait for it (at most 20 frames)
      var backPulse = function(n){
        var cur = cm.cursorElement(), r = cur && cur.getBoundingClientRect();
        if (r && r.height) pulseCursor(true); else if (n < 20) requestAnimationFrame(function(){ backPulse(n + 1); });
      };
      new window.ResizeObserver(function(){
        var now = host.offsetWidth > 0;
        // a locked script (after /fuel) takes the focus too, but the cursor does not grow: there is nothing to write
        if (now && !shown){ cm.refresh(); measureBand(); placePages(); cm.focus(); if (!locked) requestAnimationFrame(function(){ backPulse(0); }); }
        shown = now;
      }).observe(host);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
