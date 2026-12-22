// /fuel needs an access link: the host code from the address (?code=...) or from this browser, the device id, what Bubble
// is asked (bubble_fn_hostCode) and what the editor does with its answer (window.smHostCode). Run with: npm test
const harness = require('./harness');
let fails = 0;
function eq(label, got, want){ const ok = got === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + JSON.stringify(got) + '   wanted ' + JSON.stringify(want))); }
const URL0 = 'https://fuel.social/version-test/scriptin';
const SCRIPT = '.i HOUSE - DAY\n\nShe waits.\n\n/fuel MARA';
const CODE = 'k7Qm2xVp9T';
// one editor with its helpers: enter() on the /fuel line, the note below it, what went to Bubble
function open(opts){
  const { w, cm } = harness(opts);
  const sent = [];
  w.bubble_fn_fuel = v => sent.push(JSON.parse(v));
  cm.smSync.ready = cb => cb('t'.repeat(32));
  cm.setValue(SCRIPT);
  const enter = () => { cm.setCursor({line:4, ch:10}); cm.triggerOnKeyDown({ type:'keydown', keyCode:13, key:'Enter', preventDefault(){}, stopPropagation(){} }); };
  const note = () => { const n = w.document.querySelector('.sm-fuel-note'); return n ? n.textContent : ''; };
  const mail = () => [...w.document.querySelectorAll('.sm-fuel-note a.sm-fuel-link')].map(a => a.textContent + ' ' + a.getAttribute('href') + ' ' + a.tabIndex).join(' | ');
  const bad = () => { const n = w.document.querySelector('.sm-fuel-note'); return !!n && n.classList.contains('sm-fuel-bad'); };
  // the red /fuel line and the red ↵ in the margin: the line's text, and how many marks of how many are red
  const red = () => [...w.document.querySelectorAll('.cm-line.sm-fuel-bad-line')].map(l => l.textContent).join('|') + ' ' + w.document.querySelectorAll('.sm-cmdmark.sm-fuel-bad').length + '/' + w.document.querySelectorAll('.sm-cmdmark').length;
  return { w, cm, sent, enter, note, mail, bad, red, ro: () => cm.view.state.readOnly };
}

// No code at all: /fuel says an access link is needed, with the address to write to, in red; nothing is sent
{
  const e = open({ url: URL0 });
  const h = e.cm.smHost();
  eq('no code: none kept', h.code + '|' + e.w.localStorage.getItem('scriptin.capacitor.hostCode'), '|null');
  eq('the device id is made once and kept in this browser', /^[a-f0-9]{32}$/.test(h.device) + ' ' + (e.w.localStorage.getItem('scriptin.capacitor.hostDevice') === h.device), 'true true');
  e.enter();
  eq('no code: Enter on /fuel says an access link is needed', e.note(), 'You need an access link to publish on fuel.social. Ask for one at info@fuel.social.');
  eq('that note is marked as one that did not work (drawn in colorRed)', e.bad(), true);
  eq('its /fuel line and that line\'s ↵ are red too', e.red(), '/fuel MARA 1/1');
  eq('the address is a mail link with a subject, and takes no Tab stop', e.mail(), 'info@fuel.social mailto:info@fuel.social?subject=Access%20link%20request -1');
  eq('fuel.social in the note is slanted, the mail address is not cut up', [...e.w.document.querySelectorAll('.sm-fuel-note .sm-fuel-url')].map(x => x.textContent).join(','), 'fuel.social');
  e.enter();
  eq('no code: a second Enter sends nothing, the script stays free', e.sent.length + ' ' + e.ro() + ' ' + (e.cm.getValue() === SCRIPT), '0 false true');
  e.cm.setCursor({line:2, ch:0});
  eq('moving off the line takes the note away, and the red', e.note() + '|' + e.red(), '| 0/1');
  eq('no access link, German', e.cm.smFuelSay('invite', {}, 'de'), 'Um auf fuel.social zu veröffentlichen, brauchst du einen eigenen Zugang. Schreib dafür an info@fuel.social.');
  eq('no access link, Italian', e.cm.smFuelSay('invite', {}, 'it'), 'Per pubblicare su fuel.social ti serve un link di accesso. Richiedilo a info@fuel.social.');
  eq('refused code in English', e.cm.smFuelSay('badcode', {}, 'en'), 'Your access link to fuel.social isn’t valid. Ask for a new one at info@fuel.social.');
  eq('refused code in Italian', e.cm.smFuelSay('badcode', {}, 'it'), 'Il tuo link di accesso a fuel.social non è valido. Richiedine uno nuovo a info@fuel.social.');
  eq('a title with the mail mark stays plain text', e.cm.smFuelSay('both', {title:'[[mail]]', author:'A'}, 'en').indexOf('“[[mail]]”') > 0, true);
}

// The code comes with the address: kept in this browser, Bubble is asked at once with the device id; no, then yes
{
  const asked = [];
  const e = open({ url: URL0 + '?code=' + CODE + '&lang=de_de', before: w => { w.bubble_fn_hostCode = v => asked.push(v); } });
  const h = e.cm.smHost();
  eq('code from the address: kept in this browser', h.code + '|' + e.w.localStorage.getItem('scriptin.capacitor.hostCode'), CODE + '|' + CODE);
  eq('Bubble is asked when the page has loaded: code|device', asked.join(','), CODE + '|' + h.device);
  eq('until Bubble answers, nothing is known', String(h.ok), 'null');
  e.enter();
  eq('no answer yet: the first Enter asks for confirmation as before, in blue', /^Drück noch einmal Enter/.test(e.note()) + ' ' + e.bad() + ' ' + e.red(), 'true false  0/1');
  e.cm.setCursor({line:2, ch:0});
  e.w.smHostCode('no');
  eq('Bubble says no', String(e.cm.smHost().ok), 'false');
  e.enter();
  eq('refused code: the line and its ↵ are red', e.red(), '/fuel MARA 1/1');
  eq('refused code: Enter says so (German), in red', e.note() + ' ' + e.bad(), 'Dein Zugang zu fuel.social ist nicht gültig. Schreib für einen neuen an info@fuel.social. true');
  eq('and the code is asked about again', asked.length, 2);
  e.enter();
  eq('refused code: nothing sent', e.sent.length + ' ' + e.ro(), '0 false');
  e.w.smHostCode('yes');
  e.enter();
  eq('the code is switched on meanwhile: Enter asks for confirmation, blue again (line and ↵ too)', /^Drück noch einmal Enter/.test(e.note()) + ' ' + e.bad() + ' ' + e.red(), 'true false  0/1');
  const before = asked.length;
  e.enter();
  eq('second Enter: the code is asked about once more, nothing sent yet, read only', (asked.length - before) + ' ' + e.sent.length + ' ' + e.ro(), '1 0 true');
  e.w.smHostCode('yes');
  eq('yes: the scene goes to Bubble with the code', e.sent.length + ' ' + (e.sent[0] || {}).code + ' ' + (e.sent[0] || {}).role, '1 ' + CODE + ' MARA');
  e.w.smFueled('no');
  e.enter(); e.enter();
  e.w.smHostCode('no');
  eq('switched off since: no on the second Enter says so, sends nothing, gives the script back', e.note() + ' ' + e.sent.length + ' ' + e.ro(), 'Dein Zugang zu fuel.social ist nicht gültig. Schreib für einen neuen an info@fuel.social. 1 false');
}

// With a code Bubble has said yes to, an empty script says so in a placeholder on the cursor's line; it is no text and
// goes with the first character typed
{
  const e = open({ url: URL0 + '?code=' + CODE + '&lang=it_it', before: w => { w.bubble_fn_hostCode = () => {}; } });
  const ph = () => { const l = e.w.document.querySelector('.cm-line.sm-ready'); return l ? l.getAttribute('data-ready') : ''; };
  e.cm.setValue('');
  eq('empty script, no answer yet: no placeholder', ph(), '');
  e.w.smHostCode('yes');
  eq('Bubble says yes: the placeholder, in the language of the page', ph(), 'Il tuo accesso a fuel.social è attivo.');
  eq('the yes is kept in this browser for the next visit', e.w.localStorage.getItem('scriptin.capacitor.hostOk'), CODE);
  eq('it is no text of the script', JSON.stringify(e.cm.getValue()), '""');
  const cur = () => { const l = e.w.document.querySelector('.cm-line.sm-ready'); return !!l && l.classList.contains('sm-ready-cur'); };
  eq('the cursor is on its line: it stands a space after the cursor', cur(), true);
  {
    // with the title page shown (Cmd+Option+9) the cursor jumps up into it: the placeholder then starts at the left edge
    const TP = ['---', '', '→ TITLE PAGE', 'Title: ', 'Author: ', '', '→ SETTINGS', 'Page size: A4', 'Language: English', 'Autocomplete: On', 'Mode: Day', '', '---', '', ''].join('\n');
    e.cm.setValue(TP); e.cm.setCursor({line: e.cm.lastLine(), ch: 0});
    eq('below a hidden title page, cursor on its line: a space after the cursor', ph() + ' ' + cur(), 'Il tuo accesso a fuel.social è attivo. true');
    e.cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
    const pre = e.cm.getCursor().line < e.cm.lastLine();
    eq('title page shown, the cursor in it: the placeholder stays, without the space', pre + ' ' + ph() + ' ' + cur(), 'true Il tuo accesso a fuel.social è attivo. false');
    e.cm.setCursor({line: e.cm.lastLine(), ch: 0});
    eq('the cursor back on its line: the space is back', cur(), true);
    e.cm.setValue('');
  }
  e.cm.replaceRange('M', {line:0, ch:0}, null, '+input');
  eq('the first character takes it away', ph() + '|' + e.cm.getValue(), '|M');
  e.cm.setValue('');
  eq('a script emptied again shows it again', ph(), 'Il tuo accesso a fuel.social è attivo.');
  e.cm.setValue(SCRIPT);
  eq('a script with text: none', ph(), '');
  e.cm.setValue('');
  e.w.smHostCode('no');
  eq('Bubble says no: none, and the kept yes is gone', ph() + '|' + e.w.localStorage.getItem('scriptin.capacitor.hostOk'), '|null');
  eq('the placeholder in English and German', e.cm.smFuelSay('ready', {}, 'en') + ' | ' + e.cm.smFuelSay('ready', {}, 'de'), 'Your access to fuel.social is active. | Dein Zugang zu fuel.social ist aktiv.');
}

// the very first Cmd+Option+9 in a fresh, empty editor: the placeholder stands below the closing ---, never on it
{
  const e = open({ url: URL0 + '?code=' + CODE, before: w => { w.bubble_fn_hostCode = () => {}; } });
  e.cm.setValue(''); e.w.smHostCode('yes', '198');
  const k9 = () => e.cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const at = () => { const l = e.w.document.querySelector('.cm-line.sm-ready'); return l ? JSON.stringify(l.textContent.trim()) : 'none'; };
  k9();
  const first = e.cm.getValue();
  eq('first title page in an empty script: two empty lines below it, the placeholder on the last', /\n---\n\n$/.test(first) + ' ' + at(), 'true ""');
  k9(); k9();
  eq('hidden and shown again: the same text', e.cm.getValue() === first, true);
  e.cm.setValue(first.replace(/\n+$/, '')); e.cm.setCursor({line:3, ch:0});
  eq('no line below the closing ---: no placeholder', at(), 'none');
}

// A yes from the last visit shows the placeholder at once, before this visit's answer is in; a no takes it away. A yes
// kept for another code does not count
{
  const ph = e => { const l = e.w.document.querySelector('.cm-line.sm-ready'); return l ? l.getAttribute('data-ready') : ''; };
  const kept = (code, ok) => w => { w.localStorage.setItem('scriptin.capacitor.hostCode', code); w.localStorage.setItem('scriptin.capacitor.hostOk', ok); w.bubble_fn_hostCode = () => {}; };
  let e = harness({ url: URL0, before: kept(CODE, CODE) });
  eq('kept yes: the placeholder is there when the editor starts, no answer yet', ph(e) + ' ' + String(e.cm.smHost().ok), 'Your access to fuel.social is active. null');
  e.w.smHostCode('no');
  eq('this visit\'s answer is no: the placeholder goes', ph(e), '');
  e = harness({ url: URL0, before: kept(CODE, 'otherCode99') });
  eq('a yes kept for another code: no placeholder until Bubble answers', ph(e), '');
  e.w.smHostCode('yes');
  eq('then Bubble says yes', ph(e), 'Your access to fuel.social is active.');
  e = open({ url: URL0, before: kept(CODE, CODE) });
  eq('kept yes, but the script has text: no placeholder', ph(e), '');
  // /fuel still goes by this visit's answer alone: the first Enter asks for confirmation, the code is checked on the second
  e.enter();
  eq('kept yes does not stand in for the answer at /fuel', /^Press Enter again/.test(e.note()) + ' ' + String(e.cm.smHost().ok), 'true null');
}

// The AI reads of the code come with Bubble's yes and show in the placeholder; one read in the singular, none or an
// empty field (no AI) as before; an older Bubble without the second value changes nothing; the count is kept for the
// next visit (and only for this code)
{
  const ph = e => { const l = e.w.document.querySelector('.cm-line.sm-ready'); return l ? l.getAttribute('data-ready') : ''; };
  let e = harness({ url: URL0 + '?code=' + CODE + '&lang=de_de', before: w => { w.bubble_fn_hostCode = () => {}; } });
  e.w.smHostCode('yes', '17');
  eq('yes with 17 reads', ph(e), 'Dein Zugang zu fuel.social ist aktiv, inklusive 17 KI-Credits.');
  e.w.smHostCode('yes', '1');
  eq('one read', ph(e), 'Dein Zugang zu fuel.social ist aktiv, inklusive 1 KI-Credit.');
  e.w.smHostCode('yes', '1,200');
  eq('a number with a thousands separator', ph(e), 'Dein Zugang zu fuel.social ist aktiv, inklusive 1200 KI-Credits.');
  e.w.smHostCode('yes', '0');
  eq('no reads: the line as before', ph(e), 'Dein Zugang zu fuel.social ist aktiv.');
  e.w.smHostCode('yes', '20');
  e.w.smHostCode('yes', '');
  eq('an empty field: no reads', ph(e), 'Dein Zugang zu fuel.social ist aktiv.');
  e.w.smHostCode('yes', '20');
  e.w.smHostCode('yes');
  eq('an older Bubble without the number: the count stays', ph(e), 'Dein Zugang zu fuel.social ist aktiv, inklusive 20 KI-Credits.');
  eq('kept in this browser', e.w.localStorage.getItem('scriptin.capacitor.hostReads'), CODE + '|20');
  eq('English and Italian', e.cm.smFuelSay('readyAi', {n:5}, 'en') + ' | ' + e.cm.smFuelSay('readyAi', {n:5}, 'it') + ' | ' + e.cm.smFuelSay('readyAi1', {}, 'it'), 'Your access to fuel.social is active, including 5 AI credits. | Il tuo accesso a fuel.social è attivo, inclusi 5 crediti IA. | Il tuo accesso a fuel.social è attivo, incluso 1 credito IA.');
  const kept = (code, reads) => w => { w.localStorage.setItem('scriptin.capacitor.hostCode', CODE); w.localStorage.setItem('scriptin.capacitor.hostOk', CODE); w.localStorage.setItem('scriptin.capacitor.hostReads', code + '|' + reads); w.bubble_fn_hostCode = () => {}; };
  e = harness({ url: URL0, before: kept(CODE, 8) });
  eq('next visit: the kept count at once', ph(e), 'Your access to fuel.social is active, including 8 AI credits.');
  e.w.smHostCode('no');
  eq('Bubble says no: the count goes too', ph(e) + '|' + e.w.localStorage.getItem('scriptin.capacitor.hostReads'), '|null');
  e = harness({ url: URL0, before: kept('otherCode99', 8) });
  eq('a count kept for another code does not count', ph(e), 'Your access to fuel.social is active.');
}

// An answer that comes after its try has ended sends nothing twice
{
  const asked = [];
  const e = open({ url: URL0 + '?code=' + CODE, before: w => { w.bubble_fn_hostCode = v => asked.push(v); } });
  e.w.smHostCode('yes');
  e.enter(); e.enter();
  e.w.smFueled('no');
  e.enter(); e.enter();
  e.w.smHostCode('yes');
  eq('two tries, one answer: sent once', e.sent.length, 1);
}

// The code kept in this browser is used without one in the address; a new one in the address replaces it; a
// malformed one is not taken
{
  const keep = w => w.localStorage.setItem('scriptin.capacitor.hostCode', 'oldCode123');
  let e = open({ url: URL0, before: keep });
  eq('kept code, none in the address', e.cm.smHost().code, 'oldCode123');
  // a page without the bridge (no j2bHostCode): the scene is sent at once with the code, the server decides
  e.enter(); e.enter();
  eq('no bridge: sent at once with the code', e.sent.length + ' ' + (e.sent[0] || {}).code, '1 oldCode123');
  // fuel.social not reached (here: Bubble's fuel bridge is missing): that note is red too
  e = open({ url: URL0, before: keep });
  delete e.w.bubble_fn_fuel;
  e.enter(); e.enter();
  eq('not reached: the note says so, in red, and the script is free again', e.note() + ' ' + e.bad() + ' ' + e.ro(), 'fuel.social couldn’t be reached. Press Enter to try again. true false');
  e = open({ url: URL0 + '?lang=en_us&code=' + CODE, before: keep });
  eq('a new code in the address replaces the kept one', e.cm.smHost().code + '|' + e.w.localStorage.getItem('scriptin.capacitor.hostCode'), CODE + '|' + CODE);
  e = open({ url: URL0 + '?code=ab', before: keep });
  eq('a code that is too short is not taken', e.cm.smHost().code, 'oldCode123');
  e = open({ url: URL0 + '?code=abc%20def1', before: keep });
  eq('nor one with other characters', e.cm.smHost().code, 'oldCode123');
  e = open({ url: URL0 + '?barcode=' + CODE });
  eq('another parameter that ends in code is not the code', e.cm.smHost().code, '');
  const dev = e.cm.smHost().device;
  e = open({ url: URL0, before: w => w.localStorage.setItem('scriptin.capacitor.hostDevice', dev) });
  eq('the device id stays the same on the next visit', e.cm.smHost().device, dev);
}

console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
