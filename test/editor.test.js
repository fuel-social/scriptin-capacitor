// Simulated typing in a jsdom CodeMirror: completion, Tab, Reformat. Run with: npm test
// a host code is kept in this browser, so /fuel publishes (test/host.test.js has the cases without one)
const { w, cm } = require('./harness')({ before: w => w.localStorage.setItem('scriptin.capacitor.hostCode', 'k7Qm2xVp9T') });
setTimeout(main, 100);
function main(){
const type = cm.type;
function key(name, code){ cm.triggerOnKeyDown({ type:'keydown', keyCode: code, key: name, preventDefault(){}, stopPropagation(){} }); }
const tab = () => key('Tab', 9), right = () => key('ArrowRight', 39);
function state(){
  const c = cm.getCursor(), sel = cm.getSelection();
  return JSON.stringify(cm.getLine(c.line)) + ' cursor ' + c.line + ':' + c.ch + (sel ? ' selected ' + JSON.stringify(sel) : '');
}
let fails = 0;
function eq2(label, got, want){ const ok = got === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + JSON.stringify(got) + '   wanted ' + JSON.stringify(want))); }
function check(label, want){ const got = state(); const ok = got === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + ' -> ' + got + (ok ? '' : '   wanted ' + want)); }
function start(text){ cm.setValue(text); cm.setCursor({line: cm.lastLine(), ch: cm.getLine(cm.lastLine()).length}); }

const base = '.i HOUSE - LIVING ROOM - DAY\n\nAction.\n\n.e GARDEN - NIGHT\n\nMore.\n\n';
// First DAY is never completed: only GARDEN and HOUSE as locations, times DAY and NIGHT
start('.i HOUSE\n\nAction.\n\n'); type('.id'); check('no time words in script yet, d stays D (capitals while typing)', '".i D" cursor 4:4');
start(base); type('.ih'); check('h completes house (typed lowercase)', '".i HOUSE" cursor 8:4 selected "OUSE"');
tab(); check('Tab after location stays on the line', '".i HOUSE" cursor 8:8');
type(' - l'); check('l completes living room under HOUSE', '".i HOUSE - LIVING ROOM" cursor 8:12 selected "IVING ROOM"');
right(); check('Right arrow keeps it', '".i HOUSE - LIVING ROOM" cursor 8:22');
type(' - d'); check('d completes day (only time with D)', '".i HOUSE - LIVING ROOM - DAY" cursor 8:26 selected "AY"');
tab(); check('Tab after time moves on to action', '"" cursor 10:0');
start(base); type('.iH'); check('typed capital keeps stored case', '".i HOUSE" cursor 8:4 selected "OUSE"');
start(base); type('.il'); check('L at the start offers a location from any position', '".i LIVING ROOM" cursor 8:4 selected "IVING ROOM"');
start(base); type('.el'); check('EXT. offers INT. locations too', '".e LIVING ROOM" cursor 8:4 selected "IVING ROOM"');
start(base); type('.ih'); right(); type(' - h'); check('a location already on the line is not offered again', '".i HOUSE - H" cursor 8:12');
start(base); type('.in'); check('no time at the start', '".i N" cursor 8:4');
start(base); type('.egx'); check('typing overwrites the completion', '".e GX" cursor 8:5');
start(base); type('.egarden'); check('typing the whole word leaves it as typed', '".e GARDEN" cursor 8:9');
type(' - n'); check('n completes night', '".e GARDEN - NIGHT" cursor 8:13 selected "IGHT"');
start(base); type('.ihouse - k'); check('unknown room, nothing', '".i HOUSE - K" cursor 8:12');
start(base); type('.ioffice - d'); check('time words come from the whole script', '".i OFFICE - DAY" cursor 8:13 selected "AY"');
start(base + '.i HOUSE - DUSK\n\nX.\n\n'); type('.ihouse - d'); check('DAY and DUSK used, d ambiguous', '".i HOUSE - D" cursor 12:12');
type('u'); check('du completes dusk', '".i HOUSE - DUSK" cursor 12:13 selected "SK"');
start(base); type('.ihouse - day - x'); check('nothing after the time', '".i HOUSE - DAY - X" cursor 8:18');
start('.i HOUSE - SAME\n\n.i HOUSE - SAME TIME\n\n'); type('.ihouse - same'); check('SAME and SAME TIME, same stays', '".i HOUSE - SAME" cursor 4:15');
type(' '); check('same + space completes same time', '".i HOUSE - SAME TIME" cursor 4:16 selected "TIME"');
start('.i TWENTY-ONE CLUB - DAY\n\n'); type('.it'); check('hyphen inside a word is not a separator', '".i TWENTY-ONE CLUB" cursor 2:4 selected "WENTY-ONE CLUB"');
start('.i HOUSE - DAY (FLASHBACK)\n\n'); type('.ex - d'); check('completion stops at the time word', '".e X - DAY" cursor 2:8 selected "AY"');
start('.i HOUSE – DAY\n\n'); type('.ex -d'); check('en dash and missing space still separate', '".e X -DAY" cursor 2:7 selected "AY"');
start('.i HOUSE - DAY\n\nThe house is old.\n\n'); type('h'); check('action lines are not completed', '"h" cursor 4:1');
start('.i HOUSE - DAY\n\n,ANNA,\nHi.\n\n'); type(',a'); check('cue completion unchanged', '",ANNA," cursor 5:2 selected "NNA"');
start('.i HOUSE - DAY\n\n'); type('.ieh'); check('.ie sluglines complete too', '".ie HOUSE" cursor 2:5 selected "OUSE"');
start('.i HOUSE - DAY\n\n'); type('.ih'); tab(); tab(); check('second Tab goes to action', '"" cursor 4:0');
start('.i HOUSE - DAY\n\n,anna,\nHi.\n\n'); type(',a'); check('cue from lowercase name completes in capitals', '",ANNA," cursor 5:2 selected "NNA"');
start('.i house - day\n\n'); type('.eh'); check('slugline from lowercase completes in capitals', '".e HOUSE" cursor 2:4 selected "OUSE"');
start('.i HOUSE - DAY\n\n,JOHN,\nHi.\n\n,JO,\nYes.\n\n'); type(',joh'); type('n'); check('name typed to the end ends in capitals', '",JOHN," cursor 8:5');

function reformatAll(){ cm.triggerOnKeyDown({ type:'keydown', keyCode:13, key:'Enter', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} }); }
function rf(label, text, want){ cm.setValue(text); cm.setCursor({line:0, ch:0}); reformatAll(); const got = cm.getValue(); const ok = got === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + ' -> ' + JSON.stringify(got) + (ok ? '' : '   wanted ' + JSON.stringify(want))); }
const N = '–', M = '—';
rf('separators become en dashes', '.i a - b\n\n.i c '+N+' d\n\n.i e '+N+' f\n\n.e g - h '+N+' i '+N+' day', '.i A '+N+' B\n\n.i C '+N+' D\n\n.i E '+N+' F\n\n.e G '+N+' H '+N+' I '+N+' DAY');
rf('hyphens and em dashes become en dashes, spacing fixed', '.i a'+M+' b\n\n.i c -d\n\n.i e  -  f', '.i A '+N+' B\n\n.i C '+N+' D\n\n.i E '+N+' F');
rf('em dash and hyphen both become en dashes', '.i a '+M+' b\n\n.i c - d', '.i A '+N+' B\n\n.i C '+N+' D');
rf('hyphen inside a word untouched', '.i twenty-one '+N+' day\n\n.i x '+N+' y', '.i TWENTY-ONE '+N+' DAY\n\n.i X '+N+' Y');
rf('dashes outside sluglines untouched', '.i a '+N+' b\n\nShe waits - then '+M+' runs.\n\n,ANNA,\nNo - never.', '.i A '+N+' B\n\nShe waits - then '+M+' runs.\n\n,ANNA,\nNo - never.');
rf('no separators, nothing changes', '.i house\n\nAction.', '.i HOUSE\n\nAction.');

// Enter: a new paragraph after sluglines, actions and dialogue; a plain new line in cues, parentheticals and mid-line
const enter = () => key('Enter', 13), shiftEnter = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:13, key:'Enter', shiftKey:true, preventDefault(){}, stopPropagation(){} });
function doc(label, want){ const got = cm.getValue() + ' @' + cm.getCursor().line + ':' + cm.getCursor().ch; const ok = got === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + ' -> ' + JSON.stringify(got) + (ok ? '' : '   wanted ' + JSON.stringify(want))); }
start('.i HOUSE - DAY'); enter(); doc('Enter after a slugline: new paragraph', '.i HOUSE - DAY\n\n @2:0');
start('She waits.'); enter(); doc('Enter after an action: new paragraph', 'She waits.\n\n @2:0');
start(',ANNA,\nHi.'); enter(); doc('Enter after dialogue: new paragraph', ',ANNA,\nHi.\n\n @3:0');
start(',ANNA,'); enter(); doc('Enter at the end of a cue: dialogue line', ',ANNA,\n @1:0');
start(',ANNA,\n(quiet)'); enter(); doc('Enter after a parenthetical: new dialogue line', ',ANNA,\n(quiet)\n @2:0');
start('She waits.\nThen goes.'); cm.setCursor({line:0, ch:10}); enter(); doc('Enter between two lines of a paragraph: separated on both sides', 'She waits.\n\n\n\nThen goes. @2:0');
start('She waits.'); cm.setCursor({line:0, ch:3}); enter(); doc('Enter in the middle of a line: plain new line', 'She\nwaits. @1:0');
start('She waits.'); shiftEnter(); doc('Shift+Enter after action: new paragraph with an empty cue, cursor on the dialogue line', 'She waits.\n\n,,\n @3:0');
type('Wie gehts?'); shiftEnter(); doc('Shift+Enter after the dialogue: the next empty cue', 'She waits.\n\n,,\nWie gehts?\n\n,,\n @6:0');
start('.i HOUSE - DAY\n\nShe waits.'); cm.setCursor({line:0, ch:14}); shiftEnter(); doc('from a slugline, text below stays apart', '.i HOUSE - DAY\n\n,,\n\n\nShe waits. @3:0');
start('She waits.\n\n// a note'); shiftEnter(); doc('after a note too', 'She waits.\n\n// a note\n\n,,\n @5:0');
start('She waits.\n\n'); shiftEnter(); doc('on an empty paragraph line: the cue goes right there', 'She waits.\n\n,,\n @3:0');
start('She waits.'); cm.setCursor({line:0, ch:3}); shiftEnter(); doc('in the middle of a line: a plain new line', 'She\nwaits. @1:0');
start('She waits.'); cm.triggerOnKeyDown({ type:'keydown', keyCode:13, key:'Enter', altKey:true, preventDefault(){}, stopPropagation(){} }); doc('Option+Enter: plain new line', 'She waits.\n @1:0');
start('// a note'); enter(); doc('Enter in a note: plain new line', '// a note\n @1:0');

// Spacing does not jump: Enter after dialogue above a slugline gives one empty line before the new paragraph and two before the slugline
{
  cm.setValue(',JOHN,\nhey.\n\n.e STREET - NIGHT'); cm.setCursor({line:1, ch:4}); enter();
  const w = cm.getLineHandle(2).wrapClass || '', w3 = cm.getLineHandle(4).wrapClass || '';
  const ok = cm.getCursor().line === 3 && !/sm-sp2/.test(w) && /sm-sp2/.test(w3);
  if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'Enter above a slugline: double space stays above the slugline (' + JSON.stringify([w, w3]) + ')');
  cm.setValue('Action.\n\n.e STREET - NIGHT'); cm.setCursor({line:1, ch:0});
  const ok2 = /sm-sp2/.test(cm.getLineHandle(1).wrapClass || '');
  if (!ok2) fails++; console.log((ok2 ? 'ok   ' : 'FAIL ') + 'cursor on the single empty line above a slugline keeps the double space');
}

{
  cm.setValue(',JOHN,\nhey.\n\n.e STREET - NIGHT'); cm.setCursor({line:1, ch:4}); enter();
  cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  doc('Backspace after Enter returns to the end of the line above', ',JOHN,\nhey.\n\n.e STREET - NIGHT @1:4');
  cm.setValue('One.\nTwo.'); cm.setCursor({line:0, ch:4}); enter();
  cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  doc('Backspace after Enter between two lines leaves two paragraphs (Cmd+Z restores one)', 'One.\n\nTwo. @0:4');
  cm.setValue('One.\n\nTwo.'); cm.setCursor({line:1, ch:0});
  cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  doc('Backspace on a single empty line is a normal backspace', 'One.\nTwo. @0:4');
}

// Enter at the end of a note above a slugline, then Down: the empty line right above the slugline. The double space stays
// where it is wherever the cursor goes (the slugline does not jump), the cursor never sits on the bar, Backspace there
// does not pull the slugline into the note, and typing there starts a paragraph of its own
{
  const N = '// BACKGROUND: algae.', S = '.i PENRYN PHARMA - MORNING';
  const bs = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  const sp = () => [0, 1, 2, 3].map(i => /sm-sp2/.test(cm.getLineHandle(i).wrapClass || '') ? 2 : 1).join('');
  cm.setValue(N + '\n\n' + S + '\n\nAction.'); cm.setCursor({line:0, ch:N.length}); enter();
  doc('Enter at the end of a note: plain new line', N + '\n\n\n' + S + '\n\nAction. @1:0');
  const a = sp(); cm.setCursor({line:2, ch:0}); const b = sp();
  eq2('double space on the empty line right above the slugline, cursor on the line below the note', a, '1121');
  eq2('and the same with the cursor right above the slugline', b, '1121');
  bs(); doc('Backspace right above the slugline: one line back, the slugline stays apart', N + '\n\n' + S + '\n\nAction. @1:0');
  eq2('the double space moves up at once, before the browser paints (the slugline does not jump up and back)', /sm-sp2/.test(cm.getLineHandle(1).wrapClass || ''), true);
  cm.setValue(N + '\n\n\n' + S); cm.setCursor({line:2, ch:0}); type('H');
  doc('typing right above the slugline: a paragraph of its own', N + '\n\nH\n\n' + S + ' @2:1');
  eq2('the slugline stays a slugline', /sm-l-slug/.test(cm.getLineHandle(4).wrapClass || ''), true);
  cm.triggerOnKeyDown({ type:'keydown', keyCode:90, key:'z', ctrlKey:true, preventDefault(){}, stopPropagation(){} }); doc('one Cmd+Z takes the letter and the empty line back', N + '\n\n\n' + S + ' @2:0');
  cm.setValue('One.\n\n\nTwo.'); cm.setCursor({line:1, ch:0}); type('x'); doc('typing right below a paragraph goes on with it, as before', 'One.\nx\n\nTwo. @1:1');
}

// Enter in a cue works like Tab: on to the dialogue line, completion kept, missing comma added
start(',JOHN,'); cm.setCursor({line:0, ch:5}); enter(); doc('Enter between name and closing comma goes to the dialogue line', ',JOHN,\n @1:0');
start(',JOHN'); enter(); doc('Enter after a name without closing comma adds it', ',JOHN,\n @1:0');
start('.i HOUSE - DAY\n\n,ANNA,\nHi.\n\n'); type(',a'); enter(); doc('Enter accepts a completed name', '.i HOUSE - DAY\n\n,ANNA,\nHi.\n\n,ANNA,\n @6:0');
start(',TOM (v.o,'); cm.setCursor({line:0, ch:9}); enter(); doc('Enter in an extension closes the bracket', ',TOM (v.o),\n @1:0');

start(',JANE,\nHi.\n(asda)'); cm.setCursor({line:2, ch:5}); enter(); doc('Enter inside a parenthetical: new dialogue line below', ',JANE,\nHi.\n(asda)\n @3:0');
start(',JANE,\n(asda'); enter(); doc('Enter in an unclosed parenthetical closes it', ',JANE,\n(asda)\n @2:0');
start(',JANE,\n(asda)\nHi.'); cm.setCursor({line:1, ch:2}); enter(); doc('Enter in a parenthetical with dialogue below moves there', ',JANE,\n(asda)\nHi. @2:0');
start(',JANE,\n(asda)'); enter(); enter(); doc('Enter twice after a parenthetical starts a new paragraph', ',JANE,\n(asda)\n\n @3:0');

// Option+Shift+Up/Down select whole paragraphs
{
  const ak = (code, shift) => cm.triggerOnKeyDown({ type:'keydown', keyCode:code, altKey:true, shiftKey:!!shift, preventDefault(){}, stopPropagation(){} });
  const sel = () => JSON.stringify(cm.getSelection()) + ' @' + cm.getCursor('head').line + ':' + cm.getCursor('head').ch;
  function chk(label, want){ const got = sel(); const ok = got === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + ' -> ' + got + (ok ? '' : '   wanted ' + want)); }
  cm.setValue('One two.\nThree.\n\n,ANNA,\nHi.\n\nEnd.');
  cm.setCursor({line:0, ch:0}); ak(40, true); chk('Option+Shift+Down selects the paragraph', '"One two.\\nThree." @1:6');
  ak(40, true); chk('again extends to the next paragraph', '"One two.\\nThree.\\n\\n,ANNA,\\nHi." @4:3');
  ak(38, true); chk('Option+Shift+Up goes back to its start', '"One two.\\nThree.\\n\\n" @3:0');
  cm.setCursor({line:4, ch:1}); ak(38, true); chk('from inside a paragraph to its start', '",ANNA,\\nH" @3:0');
  cm.setCursor({line:0, ch:3}); ak(40); chk('Option+Down moves to the paragraph end', '"" @1:6');
  ak(40); chk('again to the end of the next one', '"" @4:3');
}

// Title page: Cmd+Option+9 (here Ctrl+Shift+9) shows it, the first time as the bare commands between two ---; again hides it
const TP = (t, a, size, lang, mode, auto, typing) => '---\n\n→ TITLE PAGE\nTitle: ' + t + '\nAuthor: ' + a + '\n\n→ SETTINGS\nPage size: ' + (size || 'A4') + '\nLanguage: ' + (lang || 'English') + '\nAutocomplete: ' + (auto || 'On') + '\nTyping: ' + (typing || 'Standard') + '\nMode: ' + (mode || 'Day') + '\n\n---';
{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  start('Action.'); k9();
  doc('Cmd+Option+9 shows the title page with headings and settings, cursor after Title:', TP('', '') + '\n\nAction. @3:7');
  type('Night'); tab(); doc('Tab goes to the next command', TP('Night', '') + '\n\nAction. @4:8');
  type('Fabrizio'); shiftEnter(); type('Peter'); doc('Shift+Enter adds a second line to the command', TP('Night', 'Fabrizio\nPeter') + '\n\nAction. @5:5');
  tab(); doc('Tab skips the heading and goes to Page size', TP('Night', 'Fabrizio\nPeter') + '\n\nAction. @8:13');
  tab(); doc('Tab goes on to Language', TP('Night', 'Fabrizio\nPeter') + '\n\nAction. @9:17');
  tab(); doc('Tab goes on to Autocomplete', TP('Night', 'Fabrizio\nPeter') + '\n\nAction. @10:16');
  tab(); doc('Tab goes on to Typing', TP('Night', 'Fabrizio\nPeter') + '\n\nAction. @11:16');
  tab(); doc('Tab goes on to Mode', TP('Night', 'Fabrizio\nPeter') + '\n\nAction. @12:9');
  tab(); doc('Tab stays on the last command', TP('Night', 'Fabrizio\nPeter') + '\n\nAction. @12:9');
  enter(); type('Background: x'); doc('Enter after the last command starts a new command line right below', TP('Night', 'Fabrizio\nPeter', 'A4', 'English', 'Day\nBackground: x') + '\n\nAction. @13:13');
  k9();
  const hidden = [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16].every(i => /sm-gone/.test(cm.getLineHandle(i).wrapClass || ''));
  const ok = hidden && cm.getCursor().line === 17;
  if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'pressed again: hidden without any height, cursor below it');
  cm.setCursor({line:0, ch:0});
  { const ok2 = cm.getCursor().line === 17; if (!ok2) fails++; console.log((ok2 ? 'ok   ' : 'FAIL ') + 'the cursor cannot enter the hidden title page'); }
  k9(); doc('shown again with what was typed, no second template', TP('Night', 'Fabrizio\nPeter', 'A4', 'English', 'Day\nBackground: x') + '\n\nAction. @3:12');
  cm.setCursor({line:5, ch:2}); tab(); doc('Tab from a second line goes to the next command', TP('Night', 'Fabrizio\nPeter', 'A4', 'English', 'Day\nBackground: x') + '\n\nAction. @8:13');
  k9();
}
// Settings: Up/Down on an active Page size or Language line; Language renames the headings and commands
{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const up = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:38, key:'ArrowUp', preventDefault(){}, stopPropagation(){} });
  const down = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:40, key:'ArrowDown', preventDefault(){}, stopPropagation(){} });
  start(''); k9(); type('Night'); tab(); tab();
  down(); doc('Down on Page size: US Letter', TP('Night', '', 'US Letter') + '\n\n @7:20');
  down(); doc('again: back to A4', TP('Night', '', 'A4') + '\n\n @7:13');
  tab(); down();
  doc('Down on Language: Deutsch, the title page in German', '---\n\n→ TITELSEITE\nTitel: Night\nAutor:in: \n\n→ EINSTELLUNGEN\nSeitenformat: A4\nSprache: Deutsch\nAutovervollständigung: Ein\nTippen: Standard\nModus: Tag\n\n---\n\n @8:16');
  down(); doc('Italiano', '---\n\n→ FRONTESPIZIO\nTitolo: Night\nAutore: \n\n→ IMPOSTAZIONI\nFormato: A4\nLingua: Italiano\nAutocompletamento: Attivo\nDigitazione: Standard\nModalità: Giorno\n\n---\n\n @8:16');
  up(); doc('Up goes back to Deutsch', '---\n\n→ TITELSEITE\nTitel: Night\nAutor:in: \n\n→ EINSTELLUNGEN\nSeitenformat: A4\nSprache: Deutsch\nAutovervollständigung: Ein\nTippen: Standard\nModus: Tag\n\n---\n\n @8:16');
  up(); doc('and to English', TP('Night', '') + '\n\n @8:17');
  cm.setCursor({line:6, ch:0}); cm.setCursor({line:7, ch:3}); up();
  { const ok = cm.getValue() === TP('Night', '') + '\n\n'; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'reached with the arrow keys the setting stays as it is'); }
  cm.setCursor({line:8, ch:12}); type('x');
  cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  doc('the values cannot be typed or deleted', TP('Night', '') + '\n\n @8:12');
  cm.replaceRange('', {line:7, ch:0}, {line:8, ch:5}, '+delete');
  { const ok = cm.getValue() === TP('Night', '') + '\n\n'; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'a selection into a setting line cannot delete it'); }
  cm.setCursor({line:8, ch:3});
  { const ok = !/sm-set-on/.test(cm.getLineHandle(8).wrapClass || ''); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'reached without click or Tab the chip is not active'); }
  cm.setCursor({line:7, ch:3}); tab();
  { const ok = /sm-set-on/.test(cm.getLineHandle(8).wrapClass || ''); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'reached with Tab the chip is active (blue)'); }
  k9(); // hide again, then load an older script
  cm.setValue('---\nTitle: A\n---\n\nAction.'); cm.setCursor({line:6, ch:0}); k9();
  doc('an older title page gets the heading and settings when shown', '---\n\n→ TITLE PAGE\nTitle: A\n\n→ SETTINGS\nPage size: A4\nLanguage: English\nAutocomplete: On\nTyping: Standard\nMode: Day\n\n---\n\nAction. @3:8');
  k9();
}
{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  start('.i HOUSE - DAY\n\nAction.'); k9();
  const sp = cm.getLineHandle(13).wrapClass || '';
  { const ok = !/sm-sp2/.test(sp); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'one empty line between title page and slugline'); }
  k9(); cm.setCursor({line:14, ch:0});
  cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  doc('Backspace never joins a slugline to the hidden title page', TP('', '') + '\n\n.i HOUSE - DAY\n\nAction. @15:0');
  start('Background: she grew up here.\n\n.i HOUSE - DAY\n\nAction.');
  { const ok = !cm.getAllMarks().length && !/sm-t-note/.test(cm.getLineHandle(0).textClass || ''); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'Background: in the script is plain action'); }
}

{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  // a script opens with the cursor on line 0: the hidden title page stays hidden all of it
  cm.setValue('---\nTitle: A\n\nAuthor: B\n---\n\n.i HOUSE - DAY\n\nAction.'); cm.setCursor({line:0, ch:0});
  k9(); k9();
  cm.setValue('---\nTitle: A\n\nAuthor: B\n---\n\n.i HOUSE - DAY\n\nAction.'); cm.setCursor({line:0, ch:0});
  cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const gone = [0,1,2,3,4,5,6].every(i => /sm-gone/.test(cm.getLineHandle(i).wrapClass || ''));
  { const ok = gone; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'hidden title page hides all its lines, cursor or not'); }
  doc('showing adds the empty lines after and before ---', '---\n\n→ TITLE PAGE\nTitle: A\n\nAuthor: B\n\n→ SETTINGS\nPage size: A4\nLanguage: English\nAutocomplete: On\nTyping: Standard\nMode: Day\n\n---\n\n.i HOUSE - DAY\n\nAction. @16:0');
}

{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  // empty page: show the title page, type nothing, hide it again; the cursor goes to an empty script line at the left edge
  start(''); k9(); k9();
  doc('hiding an untouched title page on an empty page leaves an empty script line below it', TP('', '') + '\n\n @15:0');
  type('F');
  doc('typing then starts the script, the closing --- stays intact', TP('', '') + '\n\nF @15:1');
  { const ok = [0,1,2,3,4,5,6,7,8,9,10,11,12,13].every(i => /sm-gone/.test(cm.getLineHandle(i).wrapClass || '')); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'the title page stays hidden while typing below it'); }
}

{
  // a loaded script is hidden and coloured at once, before the browser paints: no flash of the title page
  cm.setValue('---\n\nTitle: A\n\n---\n\nAction.');
  { const ok = [0,1,2,3,4,5].every(i => /sm-gone/.test(cm.getLineHandle(i).wrapClass || '')); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'a loaded script hides its title page at once'); }
}

{
  cm.setValue('---\nTitle: A\n---\n\nAction.'); cm.setCursor({line:6, ch:7});
  doc('a loaded title page gets its empty lines at once', '---\n\nTitle: A\n\n---\n\nAction. @6:7');
}

// Headings written before 29 November 2026 began with // (//TITLE PAGE). They are read and written anew with the arrow
// (U+2192 and a space) as soon as the script is in the editor, in every language; a note in the script stays a note
{
  const A = '→';
  const set = '\nPage size: A4\nLanguage: English\nAutocomplete: On\nTyping: Standard\nMode: Day\n\n---\n\n';
  cm.setValue('---\n\n//TITLE PAGE\nTitle: A\nAuthor: B\n\n//SETTINGS' + set + '//TITLE PAGE\n\nAction.'); cm.clearHistory();
  eq2('an older script: the // headings become arrow headings, a note below stays', cm.getValue(), '---\n\n' + A + ' TITLE PAGE\nTitle: A\nAuthor: B\n\n' + A + ' SETTINGS' + set + '//TITLE PAGE\n\nAction.');
  eq2('opening it leaves nothing to undo', JSON.stringify(cm.historySize()), '{"undo":0,"redo":0}');
  eq2('the heading is the arrow, one space and the word', [...cm.getLine(2)].slice(0, 3).map(c => c.charCodeAt(0)).join(','), '8594,32,84');
  // shown for the next two checks, then hidden again as the checks further down expect it
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const wasGone = /sm-gone/.test(cm.getLineHandle(2).wrapClass || '');
  if (wasGone) k9();
  eq2('arrow headings have the gap below them', /sm-head/.test(cm.getLineHandle(2).wrapClass || '') + ' ' + /sm-head/.test(cm.getLineHandle(6).wrapClass || ''), 'true true');
  { const before = cm.getValue(); cm.replaceRange('x', {line:2, ch:3}, null, '+input'); cm.replaceRange('', {line:6, ch:0}, {line:6, ch:2}, '+delete');
    eq2('arrow headings cannot be changed or deleted', cm.getValue(), before); }
  if (wasGone) k9();
  cm.setValue('---\n\n//TITELSEITE\nTitel: A\nAutor:in: B\n\n//EINSTELLUNGEN\nSeitenformat: A4\nSprache: Deutsch\nAutovervollständigung: Ein\nTippen: Standard\nModus: Tag\n\n---\n\nAktion.');
  eq2('German // headings', cm.getLine(2) + '|' + cm.getLine(6), A + ' TITELSEITE|' + A + ' EINSTELLUNGEN');
  cm.setValue('---\n\n// FRONTESPIZIO\nTitolo: A\nAutore: B\n\n//  impostazioni\nFormato: A4\nLingua: Italiano\nAutocompletamento: Attivo\nDigitazione: Standard\nModalità: Giorno\n\n---\n\nAzione.');
  eq2('Italian // headings, also with spaces after the slashes and in small letters', cm.getLine(2) + '|' + cm.getLine(6), A + ' FRONTESPIZIO|' + A + ' IMPOSTAZIONI');
  cm.setValue('---\n\n' + A + 'TITLE PAGE\nTitle: A\nAuthor: B\n\n' + A + '   SETTINGS' + set + 'Action.');
  eq2('an arrow without its one space gets it', cm.getLine(2) + '|' + cm.getLine(6), A + ' TITLE PAGE|' + A + ' SETTINGS');
  cm.setValue('---\n\n' + A + ' TITLE PAGE\nTitle: A\nAuthor: B\n\n' + A + ' SETTINGS' + set + A + ' SETTINGS\n\nAction.');
  eq2('below the title page an arrow line is plain text', cm.getLine(15) + '|' + /sm-head/.test(cm.getLineHandle(15).wrapClass || ''), A + ' SETTINGS|false');
}

// An older title page like the one in the screenshot: mixed languages, D typed as the language, the first German heading
{
  cm.setValue('---\n\n//TITLE PAGE\nTitel: \nAutor:in: \n\n//SKRIPTEINSTELLUNGEN\nSeitenformat: US Letter\nSprache: D\n\n---');
  { const want = '---\n\n→ TITELSEITE\nTitel: \nAutor:in: \n\n→ EINSTELLUNGEN\nSeitenformat: US Letter\nSprache: Deutsch\n\n---\n\n'; const ok = cm.getValue() === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'D is read as Deutsch, everything in German, the old heading renamed'); }
  cm.setValue('---\n\n→ TITLE PAGE\nTitle: \nAuthor: \n\n→ SETTINGS\nPage size: letter\nLanguage: Klingon\n\n---');
  { const ok = cm.getValue() === '---\n\n→ TITLE PAGE\nTitle: \nAuthor: \n\n→ SETTINGS\nPage size: US Letter\nLanguage: English\n\n---\n\n'; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'unknown values become English and US Letter in their proper form'); }
  if (/sm-gone/.test(cm.getLineHandle(2).wrapClass || '')) cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  { const ok = /sm-head/.test(cm.getLineHandle(2).wrapClass || '') && /sm-head/.test(cm.getLineHandle(6).wrapClass || ''); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'both headings have the gap below them'); }
  // Locked: the commands Title: and Author: and the headings; the values stay free
  cm.setCursor({line:3, ch:7}); type('Night');
  cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  doc('the title can be typed and deleted', '---\n\n→ TITLE PAGE\nTitle: Nigh\nAuthor: \n\n→ SETTINGS\nPage size: US Letter\nLanguage: English\nAutocomplete: On\nTyping: Standard\nMode: Day\n\n---\n\n @3:11');
  cm.setCursor({line:3, ch:7}); cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  cm.setCursor({line:3, ch:2}); type('x');
  cm.setCursor({line:2, ch:5}); type('x');
  cm.setCursor({line:4, ch:0}); cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  cm.replaceRange('', {line:3, ch:0}, {line:4, ch:3}, '+delete');
  { const ok = cm.getValue() === '---\n\n→ TITLE PAGE\nTitle: Nigh\nAuthor: \n\n→ SETTINGS\nPage size: US Letter\nLanguage: English\nAutocomplete: On\nTyping: Standard\nMode: Day\n\n---\n\n'; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'Title:, Author: and the headings cannot be changed or deleted' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue()))); }
}

// Tab on an empty script below a title page starts the ring at .i, like an empty page
{
  cm.setValue('---\n\n→ TITLE PAGE\nTitle: \nAuthor: \n\n→ SETTINGS\nPage size: A4\nLanguage: English\n\n---\n\n'); cm.setCursor({line:12, ch:0});
  tab(); doc('Tab below a title page on an empty script: .i', '---\n\n→ TITLE PAGE\nTitle: \nAuthor: \n\n→ SETTINGS\nPage size: A4\nLanguage: English\n\n---\n\n.i  @12:3');
}

// A script that ends with the closing --- of a hidden title page gets a script line below it; Tab works there
{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  cm.setValue('---\n\n→ TITLE PAGE\nTitle: A\nAuthor: \n\n→ SETTINGS\nPage size: US Letter\nLanguage: English\n\n---');
  if (!/sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9();
  { const ok = /sm-gone/.test(cm.getLineHandle(0).wrapClass || ''); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'title page hidden'); }
  doc('nothing below a hidden title page: an empty script line is added, cursor on it', '---\n\n→ TITLE PAGE\nTitle: A\nAuthor: \n\n→ SETTINGS\nPage size: US Letter\nLanguage: English\n\n---\n\n @12:0');
  tab(); doc('Tab there starts with .i', '---\n\n→ TITLE PAGE\nTitle: A\nAuthor: \n\n→ SETTINGS\nPage size: US Letter\nLanguage: English\n\n---\n\n.i  @12:3');
}

// Opening a script with the cursor on line 0 of a hidden title page: Tab works on the script, not inside the title page
{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  cm.setValue('---\n\n→ TITLE PAGE\nTitle: A\nAuthor: \n\n→ SETTINGS\nPage size: US Letter\nLanguage: English\n\n---\n\n');
  if (!/sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9();
  cm.setCursor({line:0, ch:0}); cm.setValue(cm.getValue());
  tab(); doc('Tab right after opening starts the script with .i', '---\n\n→ TITLE PAGE\nTitle: A\nAuthor: \n\n→ SETTINGS\nPage size: US Letter\nLanguage: English\n\n---\n\n.i  @12:3');
}

// The newer local copy laid over the server version while the title page is hidden: no second title page
{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const srv = '---\n\n→ TITLE PAGE\nTitle: A\nAuthor: B\n\n→ SETTINGS\nPage size: US Letter\nLanguage: English\n\n---\n\n.i X - DAY\n\nfasdfa';
  const loc = srv.replace('US Letter', 'A4') + '\n\nMore.';
  cm.setValue(srv);
  if (!/sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9();
  cm.replaceRange(loc, {line:0, ch:0}, {line:cm.lastLine(), ch:cm.getLine(cm.lastLine()).length}, '+restore');
  { const ok = cm.getValue() === loc; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'restoring the local copy replaces everything, the hidden title page too' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue()))); }
  { const ok = /sm-gone/.test(cm.getLineHandle(0).wrapClass || ''); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'and the title page is hidden again'); }
}

// Cmd+Z after a language switch takes back the value and the names together, and goes on further back
{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const undo = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:90, key:'z', ctrlKey:true, preventDefault(){}, stopPropagation(){} });
  const down = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:40, key:'ArrowDown', preventDefault(){}, stopPropagation(){} });
  const T = '---\n\n→ TITLE PAGE\nTitle: A\nAuthor: B\n\n→ SETTINGS\nPage size: A4\nLanguage: English\nAutocomplete: On\nTyping: Standard\nMode: Day\n\n---\n\nAction.';
  cm.setValue(T); cm.clearHistory();
  if (/sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9();
  cm.setCursor({line:3, ch:8}); type('x');
  cm.setCursor({line:7, ch:0}); cm.setCursor({line:7, ch:3}); tab(); down();
  { const ok = /Sprache: Deutsch/.test(cm.getValue()) && /Titel: Ax/.test(cm.getValue()); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'switched to Deutsch'); }
  undo();
  { const ok = cm.getValue() === T.replace('Title: A', 'Title: Ax'); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'one Cmd+Z: all English again' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue()))); }
  undo();
  { const ok = cm.getValue() === T; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'next Cmd+Z goes on to the typed x' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue()))); }
  // deleting the empty line after the opening ---: it comes back, and Cmd+Z still gets past it
  cm.setValue(T); cm.clearHistory();
  cm.setCursor({line:14, ch:7}); type('y');
  cm.setCursor({line:2, ch:0}); cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  undo(); undo(); undo();
  { const ok = cm.getValue() === T; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'Cmd+Z gets past an automatic empty line' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue()))); }
  k9();
}

// Undo history survives hidden text: Reformat with a hidden title page, and typing in a view, can both be taken back
{
  const undo = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:90, key:'z', ctrlKey:true, preventDefault(){}, stopPropagation(){} });
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const T = '---\n\n→ TITLE PAGE\nTitle: A\nAuthor: B\n\n→ SETTINGS\nPage size: A4\nLanguage: English\n\n---\n\n.i house  -  day\n\nshe   waits.';
  cm.setValue(T); cm.clearHistory();
  if (!/sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9();
  cm.setCursor({line:15, ch:5}); type('x');
  cm.triggerOnKeyDown({ type:'keydown', keyCode:13, key:'Enter', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  { const ok = /\.i HOUSE \u2013 DAY/.test(cm.getValue()); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'Reformat with a hidden title page'); }
  undo();
  { const ok = cm.getValue() === T + 'x'; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'Cmd+Z takes Reformat back' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue()))); }
  undo();
  { const ok = cm.getValue() === T; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'and then the typed x' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue()))); }
  // hidden text still cannot be changed
  cm.replaceRange('Z', {line:3, ch:2}, null, '+input');
  { const ok = cm.historySize().undo === 0 && cm.historySize().redo === 2; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'the redo steps are still there' + (ok ? '' : ' ' + JSON.stringify(cm.historySize()))); }
  { const ok = cm.getValue() === T; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'the hidden title page stays read only'); }
  // control characters are dropped, ordinary text stays
  cm.setCursor({line:15, ch:12}); type('a\u001ab');
  { const ok = /she {3}waits\.ab$/.test(cm.getValue()); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'a control character typed in is dropped' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue().slice(-20)))); }
}

// Cmd+A and Backspace with a hidden title page: the script is deleted, the title page stays, one Cmd+Z brings it back
{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const T = '---\n\n→ TITLE PAGE\nTitle: A\nAuthor: B\n\n→ SETTINGS\nPage size: A4\nLanguage: English\n\n---\n\n.i HOUSE - DAY\n\nShe waits.';
  cm.setValue(T); cm.clearHistory();
  if (!/sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9();
  cm.execCommand('selectAll');
  cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  { const ok = cm.getValue() === T.split('\n').slice(0, 11).join('\n') + '\n\n'; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'Cmd+A and Backspace delete the script, the hidden title page stays at the top' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue()))); }
  { const c = cm.getCursor().line, vis = !/sm-gone/.test(cm.getLineHandle(c).wrapClass || ''); const ok = vis && c > 10; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'the cursor stays on a visible line below the title page (line ' + c + ')'); }
  cm.replaceRange('Z', cm.getCursor(), null, '+input'); { const ok = /---\n\nZ$/.test(cm.getValue()); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'and typing starts the script there' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue().slice(-15)))); }
  cm.triggerOnKeyDown({ type:'keydown', keyCode:90, key:'z', ctrlKey:true, preventDefault(){}, stopPropagation(){} });
  cm.triggerOnKeyDown({ type:'keydown', keyCode:90, key:'z', ctrlKey:true, preventDefault(){}, stopPropagation(){} });
  { const ok = cm.getValue() === T; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'one Cmd+Z brings it back' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue()))); }
  // in a view: Cmd+A and Backspace delete what is visible only, and Cmd+Z brings it back
  k9(); cm.setValue('.i HOUSE - DAY\n\nShe waits.\n\n,ANNA,\nHi.'); cm.clearHistory(); cm.setCursor({line:5, ch:3});
  cm.triggerOnKeyDown({ type:'keydown', keyCode:51, key:'3', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  cm.execCommand('selectAll'); cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  { const ok = /She waits/.test(cm.getValue()) && !/Hi\./.test(cm.getValue()); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'in the dialogue view only the visible dialogue is deleted' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue()))); }
  cm.triggerOnKeyDown({ type:'keydown', keyCode:90, key:'z', ctrlKey:true, preventDefault(){}, stopPropagation(){} });
  { const ok = cm.getValue() === '.i HOUSE - DAY\n\nShe waits.\n\n,ANNA,\nHi.'; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'Cmd+Z brings it back in the view' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue()))); }
  cm.triggerOnKeyDown({ type:'keydown', keyCode:27, key:'Escape', preventDefault(){}, stopPropagation(){} });
}

// The --- of a visible title page stay intact; Cmd+A and Backspace still delete everything; unchanged lines are not redrawn
{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const bs = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  const T = '---\n\n→ TITLE PAGE\nTitle: A\nAuthor: B\n\n→ SETTINGS\nPage size: A4\nLanguage: English\n\n---\n\n.i HOUSE - DAY';
  cm.setValue(T); cm.clearHistory();
  if (/sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9();
  cm.setCursor({line:12, ch:0}); bs(); bs();
  { const ok = cm.getValue().split('\n').filter(l => /^---\s*$/.test(l)).length === 2; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'Backspace at the start of the script never joins it to the closing ---' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue().slice(-30)))); }
  cm.replaceRange('F', {line:10, ch:3}, null, '+input');
  cm.replaceRange('F', {line:0, ch:3}, null, '+input');
  { const ok = cm.getLine(0) === '---' && /^---$/m.test(cm.getValue().split('\n').slice(1).join('\n')); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'nothing can be typed onto a ---'); }
  // a no-op redraw changes no line
  let n = 0; const orig = cm.removeLineClass; cm.removeLineClass = function(){ n++; return orig.apply(this, arguments); };
  cm.triggerOnKeyDown({ type:'keydown', keyCode:54, key:'6', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  cm.triggerOnKeyDown({ type:'keydown', keyCode:54, key:'6', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  cm.removeLineClass = orig;
  { const ok = n === 0; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'a redraw that changes nothing leaves every line alone (' + n + ' lines touched)'); }
  cm.execCommand('selectAll'); bs();
  { const ok = cm.getValue() === ''; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'with the title page shown, Cmd+A and Backspace delete everything' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue().slice(0, 30)))); }
  k9();
}

// The script directly below the closing --- (no empty line): still its own paragraph in every respect
{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const bs = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  const T = '---\n\n→ TITLE PAGE\nTitle: A\nAuthor: B\n\n→ SETTINGS\nPage size: A4\nLanguage: English\n\n---\n.i HOUSE - DAY\n\nShe waits.';
  cm.setValue(T); cm.clearHistory();
  if (!/sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9();
  { const ok = /sm-l-slug/.test(cm.getLineHandle(11).wrapClass || '') && !/sm-gone/.test(cm.getLineHandle(11).wrapClass || ''); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'a slugline right under --- is a slugline and stays visible when the title page is hidden'); }
  cm.execCommand('selectAll'); bs();
  { const ok = cm.getValue() === T.split('\n').slice(0, 11).join('\n') + '\n\n'; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'the title page stays at the top, followed by an empty line and the cursor line' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue()))); }
  { const c = cm.getCursor().line, ok = !/She waits|HOUSE/.test(cm.getValue()) && !/sm-gone/.test(cm.getLineHandle(c).wrapClass || ''); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'Cmd+A and Backspace delete it, the cursor stays visible' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue().slice(-20)) + ' line ' + c)); }
  cm.triggerOnKeyDown({ type:'keydown', keyCode:90, key:'z', ctrlKey:true, preventDefault(){}, stopPropagation(){} });
  { const ok = cm.getValue() === T && cm.historySize().undo === 0; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'one Cmd+Z brings everything back' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue().slice(-30)) + JSON.stringify(cm.historySize()))); }
  k9(); cm.setCursor({line:12, ch:0});
  cm.triggerOnKeyDown({ type:'keydown', keyCode:13, key:'Enter', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  { const ok = /\n---\n\n\.i HOUSE \u2013 DAY/.test(cm.getValue()); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'Reformat sets the script off from --- by an empty line' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue().slice(-40)))); }
  k9();
}

// Cmd+A with a hidden title page, then typing: the letters start the script below the title page, which stays intact
{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const T = '---\n\n→ TITLE PAGE\nTitle: A\nAuthor: B\n\n→ SETTINGS\nPage size: A4\nLanguage: English\n\n---\n\n.i HOUSE - DAY\n\nShe waits.';
  cm.setValue(T); cm.clearHistory();
  if (!/sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9();
  cm.execCommand('selectAll');
  cm.replaceSelection('H', 'end', '+input');
  { const ok = cm.getValue() === T.split('\n').slice(0, 11).join('\n') + '\n\nH' && !cm.somethingSelected(); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'Cmd+A and typing: the title page stays, the script begins with the letter' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue()))); }
  cm.replaceRange('i', cm.getCursor(), null, '+input');
  { const ok = /\n\nHi$/.test(cm.getValue()) && cm.getLine(0) === '---'; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'the next letter follows it' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue()))); }
  cm.execCommand('selectAll');
  cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  cm.replaceRange('N', cm.getCursor(), null, '+input');
  { const ok = cm.getValue() === T.split('\n').slice(0, 11).join('\n') + '\n\nN'; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'Cmd+A, Backspace, then typing: the letter starts the script' + (ok ? '' : ' -> ' + JSON.stringify(cm.getValue()))); }
}

// Page cap: three A4 pages hold 87 one line actions (29 per page); a 4th page is refused, typing within page 3 works
const full = Array.from({length:87}, (_, i) => 'Line ' + i + '.').join('\n\n');
cm.setValue(full); const endPos = () => ({line: cm.lastLine(), ch: cm.getLine(cm.lastLine()).length});
cm.replaceRange('\n\nOne more.', endPos(), endPos(), '+input');
{ const ok = cm.getValue() === full; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'a fourth page is refused'); }
cm.replaceRange(' Yes.', endPos(), endPos(), '+input');
{ const ok = cm.getValue() === full + ' Yes.'; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'typing that stays on page 3 works'); }
cm.setValue(full + '\n\nOne more.');
{ const ok = cm.getValue().endsWith('One more.'); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'a loaded longer script is kept'); }
// Nothing below the last page: on three full pages (57 of 58 lines used on page 3) Enter at the end makes one new
// paragraph and no more (for a note or an export command, nothing printed goes in there), pasted empty lines are
// refused, and so is Enter that splits a paragraph into two (one more element); empty lines between paragraphs still go in
{
  const same = (label, want) => { want = want || full; const ok = cm.getValue() === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + cm.lineCount() + ' lines, ' + JSON.stringify(cm.getValue().slice(-40)))); };
  const kd = (o) => cm.triggerOnKeyDown(Object.assign({ type:'keydown', keyCode:13, key:'Enter', preventDefault(){}, stopPropagation(){} }, o || {}));
  const typ = (s, at) => { for (const c of s){ const p = at ? at() : endPos(); cm.replaceRange(c, p, p, '+input'); } };
  cm.setValue(full); cm.setCursor(endPos()); kd(); kd(); kd(); same('three full pages: Enter at the end makes one new paragraph, no more', full + '\n\n');
  typ('Action.'); same('and nothing printed goes in there', full + '\n\n');
  typ('// a note, longer than one row: the scene could also end at the window, with the light going out'); same('but a note does', full + '\n\n// a note, longer than one row: the scene could also end at the window, with the light going out');
  cm.setValue(full + '\n\n'); typ('/pdf'); same('and so does an export command, letter by letter', full + '\n\n/pdf');
  cm.setValue(full + '\n\n'); typ('/fuel MARA'); same('and so does /fuel with a name, letter by letter', full + '\n\n/fuel MARA');
  cm.setValue(full); cm.setCursor(endPos()); kd({ altKey:true }); cm.replaceRange('Yes.', endPos(), endPos(), '+input'); same('three full pages: Option+Enter at the end, and the one line left takes text', full + '\nYes.');
  // between the lines: a new paragraph between two others takes a note or a command at any time, printed text not
  const mid = () => ({line:4, ch:cm.getLine(4).length}); // the middle one of the three empty lines after Line 1.
  cm.setValue(full.replace('Line 1.', 'Line 1.\n\n')); typ('Tom.', mid); same('three full pages: printed text between the lines is refused', full.replace('Line 1.', 'Line 1.\n\n'));
  typ('// check the clock', mid); same('a note between the lines goes in', full.replace('Line 1.', 'Line 1.\n\n// check the clock'));
  cm.setValue(full.replace('Line 1.', 'Line 1.\n\n')); typ('/scriptin', mid); same('an export command between the lines goes in', full.replace('Line 1.', 'Line 1.\n\n/scriptin'));
  { const ok = cm.smPages().full.length + 1 === 3; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'notes and commands take no room: still three pages'); }
  // A note holds 400 characters after its // (line breaks not counted); after a / that begins a paragraph only as many
  // characters go in as the longest command has (8: scriptin); a / typed in front of a paragraph's text still works
  const N400 = 'n'.repeat(200) + ' ' + 'o'.repeat(199);
  cm.setValue('.i HOUSE - DAY\n\n'); typ('//' + N400 + 'xy'); same('a note takes 400 characters after its //, no more', '.i HOUSE - DAY\n\n//' + N400);
  cm.setValue('.i HOUSE - DAY\n\n//' + 'a'.repeat(200) + '\n'); typ('b'.repeat(205)); same('line breaks in a note are not counted', '.i HOUSE - DAY\n\n//' + 'a'.repeat(200) + '\n' + 'b'.repeat(200));
  cm.setValue('.i HOUSE - DAY\n\n'); cm.replaceRange('//' + N400 + '!', endPos(), endPos(), 'paste'); same('a pasted note over 400 characters is refused', '.i HOUSE - DAY\n\n');
  cm.setValue('.i HOUSE - DAY\n\n'); typ('/pdfxyzabcd'); same('after the /: eight characters (the longest command, scriptin), no more', '.i HOUSE - DAY\n\n/pdfxyzab');
  cm.setValue('.i HOUSE - DAY\n\n'); typ('/abcdefghi'); same('the same for something that is no command', '.i HOUSE - DAY\n\n/abcdefgh');
  cm.setValue('.i HOUSE - DAY\n\n'); typ('/fuel ' + 'M'.repeat(39)); same('after /fuel and its space: 38 characters for the name, no more', '.i HOUSE - DAY\n\n/fuel ' + 'M'.repeat(38));
  cm.setValue('.i HOUSE - DAY\n\nAnna waits at the window.'); typ('//', () => ({line:2, ch:cm.getLine(2).indexOf('A')}));
  same('// typed in front of a paragraph turns it into a note', '.i HOUSE - DAY\n\n//Anna waits at the window.');
  const longTitle = 'T'.repeat(450);
  cm.setValue('---\n\n→ TITLE PAGE\nTitle: \nAuthor: \n\n→ SETTINGS\nPage size: A4\nLanguage: English\nAutocomplete: On\nTyping: Standard\nMode: Day\n\n---\n\nAction.');
  cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} }); // show the title page (it starts hidden, read only)
  cm.replaceRange(longTitle, {line:3, ch:7}, {line:3, ch:7}, '+input');
  { const ok = cm.getLine(3) === 'Title: ' + longTitle; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'the title page headings (→ TITLE PAGE) are no notes: a long title goes in'); }
  cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} }); // and hide it again
  cm.setValue(full);
  cm.replaceRange('\n\n\n\n', endPos(), endPos(), 'paste'); same('three full pages: pasted empty lines at the end are refused');
  cm.replaceRange('\n\n', {line:10, ch:4}, {line:10, ch:4}, '+input'); same('three full pages: Enter splitting a paragraph is refused');
  cm.replaceRange('\n\n', {line:0, ch:7}, {line:0, ch:7}, '+input');
  { const ok = cm.getValue() === full.replace('Line 0.', 'Line 0.\n\n') && cm.smPages().full.length + 1 === 3; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'three full pages: empty lines between paragraphs still go in'); }
  // room left on page 3: Enter at the end works until the cursor line is the last line of page 3; what is typed there fits
  const some = Array.from({length:82}, (_, i) => 'Line ' + i + '.').join('\n\n');
  cm.setValue(some); cm.setCursor(endPos());
  let n = 0; for (let i = 0; i < 40; i++){ const before = cm.lineCount(); kd(); if (cm.lineCount() === before) break; n++; }
  const room = cm.lineCount() - cm.getValue().replace(/\s+$/, '').split('\n').length;
  cm.replaceRange('Last.', endPos(), endPos(), '+input');
  const ok = n > 0 && n < 40 && room >= 2 && cm.getValue().endsWith('Last.') && cm.smPages().full.length + 1 === 3;
  if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'room on page 3: Enter at the end stops at the last line of page 3, text typed there fits (' + n + ' Enter, ' + room + ' empty lines)');
  // Spaces at the end of a line never carry the cursor past the text column: one space between words, as in print (a
  // second one at the end of a line is not taken), and on full pages a space that would hang past a full row is refused
  const sp = (k) => { let n = 0; for (let i = 0; i < k; i++){ const v = cm.getValue(); cm.replaceRange(' ', endPos(), endPos(), '+input'); if (cm.getValue() !== v) n++; } return n; };
  const row = 'word '.repeat(10) + 'words';
  { const ok = row.length === 55; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + 'test row is 55 characters'); }
  const lastIs = (label, want) => { const got = cm.getLine(cm.lastLine()), ok = got === want && cm.smPages().full.length + 1 <= 3; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + JSON.stringify(got) + ', ' + (cm.smPages().full.length + 1) + ' pages')); };
  let ns;
  cm.setValue('.i HOUSE - DAY\n\nShe waits.'); ns = sp(6); lastIs('spaces at the end of a line: one is taken, no more (' + ns + ')', 'She waits. ');
  cm.replaceRange('Then', endPos(), endPos(), '+input'); lastIs('and the next word goes on', 'She waits. Then');
  cm.setValue('.i HOUSE - DAY\n\n' + row); ns = sp(5); lastIs('a full row: the one space hangs past it, no more (' + ns + ')', row + ' ');
  cm.replaceRange('Next', endPos(), endPos(), '+input'); lastIs('and the next word starts a new row', row + ' Next');
  cm.setValue('.i HOUSE - DAY\n\nAction.\n\n'); ns = sp(9); lastIs('an empty line: one space (' + ns + ')', ' ');
  // three full pages, every line of page 3 used: a space after a short last line still lets a letter in on its row ...
  cm.setValue(full + '\nYes.'); ns = sp(9); lastIs('page 3 full: one space after a short last line (' + ns + ')', 'Yes. ');
  cm.replaceRange('x', endPos(), endPos(), '+input'); lastIs('and a letter on its row', 'Yes. x');
  // ... but after a full row nothing more goes in, neither the space nor a letter
  cm.setValue(full + '\n' + row); ns = sp(5); lastIs('page 3 full after a full row: no space (' + ns + ')', row);
  cm.replaceRange('x', endPos(), endPos(), '+input'); lastIs('and no letter', row);
  // the empty lines a full script already has at the end stay, and can be deleted
  cm.setValue(full + '\n\n\n\n'); cm.replaceRange('', {line:cm.lastLine() - 1, ch:0}, endPos(), '+delete');
  { const ok2 = cm.getValue() === full + '\n\n\n'; if (!ok2) fails++; console.log((ok2 ? 'ok   ' : 'FAIL ') + 'empty lines already at the end can be deleted'); }
}

// /pdf + Enter on a line of its own: the line is emptied, nothing else changes
start('.i HOUSE - DAY\n\nShe waits.\n\n'); type('/pdf'); enter();
check('/pdf + Enter empties the line', '"" cursor 4:0');
eq2('/pdf + Enter leaves the script as it was', cm.getValue(), '.i HOUSE - DAY\n\nShe waits.\n\n');
start('She waits.\n/pdf'); enter();
check('/pdf inside a paragraph stays text', '"" cursor 3:0');
// Transitions in the script's language: .t gives the first one, Up/Down cycle the list, a change of language translates them
{
  const down = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:40, key:'ArrowDown', preventDefault(){}, stopPropagation(){} });
  const DE = '---\n\n→ TITELSEITE\nTitel: A\nAutor:in: \n\n→ EINSTELLUNGEN\nSeitenformat: A4\nSprache: Deutsch\n\n---\n\nAction.\n\n';
  start(DE); type('.t');
  check('.t in a German script: SCHNITT AUF:', '".t SCHNITT AUF:" cursor 14:15');
  down(); check('Down: AUFBLENDE:', '".t AUFBLENDE:" cursor 14:13');
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const toLang = () => { const ln = cm.getValue().split('\n').findIndex(l => /^(Seitenformat|Format|Formato|Page size):/.test(l)); cm.setCursor({line:ln, ch:3}); tab(); };
  const last = () => cm.getLine(cm.lastLine());
  k9(); toLang(); down();
  eq2('Language to Italiano translates the transition', last(), '.t DISSOLVENZA IN APERTURA:');
  cm.changeGeneration(true); down(); eq2('English', last(), '.t FADE IN:');
  cm.execCommand('undo'); eq2('one Cmd+Z takes the language and the transition back', last() + ' / ' + cm.getValue().split('\n').find(l => /^(Lingua|Language|Sprache):/.test(l)), '.t DISSOLVENZA IN APERTURA: / Lingua: Italiano');
  k9(); cm.setValue(DE + '.t MY OWN TRANSITION:'); k9(); toLang(); down();
  eq2('a transition of your own stays as typed', last(), '.t MY OWN TRANSITION:');
}

// Action has the frame line on its left in colorForeground (sm-l-act), nothing else has
{
  const T = '---\n\n→ TITLE PAGE\nTitle: A\n\n---\n\n.i ROOM - DAY\n\nShe waits.\nAnd waits.\n\n,ANNA,\n(quietly)\nNo.\n\n,TOM, On one line.\n\n// mine\nmore\n\n.s THE DOOR\n\n.t CUT TO:\n\n.act_new ONE\n\n/AI NOTES · 3 credits left/\n–\nVOICE: Fine.\n\n/pdf\n\n@AI NOTES\n\n=== \n\n... and leaves.\n\n/pdf\nis no command here\n\n@anna writes.';
  cm.setValue(T);
  const c = () => cm.smClasses(), on = l => l.map((x, i) => /\bsm-l-act\b/.test(x) ? cm.getLine(i) : '').filter(Boolean).join(' | ');
  const want = 'She waits. | And waits. | ... and leaves. | /pdf | is no command here | @anna writes.';
  eq2('the line beside action only', on(c().full), want); eq2('the same after a change', on(c().inc), want);
  const typed = (str) => { cm.setValue(''); const seen = []; for (const ch of str){ cm.type(ch); const x = c(); seen.push(on(x.inc) ? 1 : 0); if (JSON.stringify(x.inc) !== JSON.stringify(x.full)) seen.push('differs'); } return seen.join(''); };
  eq2('typing: with the first letter', typed('She'), '111');
  eq2('typing a slugline: never', typed('.i RO'), '00000'); eq2('typing /pdf: never', typed('/pdf'), '0000'); eq2('typing a cue: never', typed(',AN'), '000');
  eq2('typing a note: never', typed('// a'), '0000'); eq2('typing three dots and a word: from the second dot', typed('...a'), '0111');
}

// Up/Down on an active cue change its name only while the cue has no dialogue
{
  const ev = (k, c) => cm.triggerOnKeyDown({ type:'keydown', keyCode:c, key:k, preventDefault(){}, stopPropagation(){} });
  const down = () => ev('ArrowDown', 40), up = () => ev('ArrowUp', 38);
  const click = (ln, ch) => { cm.signal('mousedown', {}); cm.setCursor({line:ln, ch:ch}); };
  const S = ',REGULA,\nEin Brief.\n\n,TIM,\nHast du ihn noch?\n\n';
  const at = (last, k) => { cm.setValue(S + last); click(6, 3); k(); return cm.getLine(6); };
  for (const [n, k] of [['Up', up], ['Down', down]]){
    eq2(n + ': a name with dialogue stays', at(',TIM,\nLesen Sie ihn vor.', k), ',TIM,');
    eq2(n + ': also after a parenthetical', at(',TIM,\n(leise)\nLesen Sie ihn vor.', k), ',TIM,');
    eq2(n + ': also with the dialogue on the line of the cue', at(',TIM, Lesen Sie ihn vor.', k), ',TIM, Lesen Sie ihn vor.');
  }
  eq2('no dialogue yet: the name changes', at(',TIM,', up), ',REGULA,');
  eq2('only a parenthetical: it changes too', at(',TIM,\n(leise)', up), ',REGULA,');
  eq2('the last cue in the script, a line below: another paragraph is no dialogue', at(',TIM,\n\nEs regnet.', up), ',REGULA,');
  eq2('a cue without a name above its dialogue can be given one', at(',,\nLesen Sie ihn vor.', up), ',TIM,');
  up(); eq2('and Up goes on through the names', cm.getLine(6), ',REGULA,');
  down(); eq2('Down back', cm.getLine(6), ',TIM,');
  cm.replaceRange('!', {line:7, ch:18}, null, '+input'); click(6, 3); up();
  eq2('once something else was typed it stays', cm.getLine(6), ',TIM,');
}

// Cue extensions in the script's language: Up/Down cycle each word once, a change of language translates them
{
  const down = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:40, key:'ArrowDown', preventDefault(){}, stopPropagation(){} });
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const click = (ln, ch) => { cm.signal('mousedown', {}); cm.setCursor({line:ln, ch:ch}); };
  const DE = '---\n\n→ TITELSEITE\nTitel: A\nAutor:in: \n\n→ EINSTELLUNGEN\nSeitenformat: A4\nSprache: Deutsch\n\n---\n\n,ANNA (V.O.),\nHallo.';
  cm.setValue(DE);
  const cue = () => cm.getValue().split('\n').find(l => l.startsWith(',ANNA'));
  const cueLn = () => cm.getValue().split('\n').findIndex(l => l.startsWith(',ANNA'));
  click(cueLn(), 8); down(); eq2('German: Down after V.O. gives WEITER (OFF stands for V.O., O.S. and O.C.)', cue(), ',ANNA (WEITER),');
  down(); eq2('then OFF', cue(), ',ANNA (OFF),');
  down(); eq2('and WEITER again', cue(), ',ANNA (WEITER),');
  const ln = cm.getValue().split('\n').findIndex(l => /^Seitenformat:/.test(l)); cm.setCursor({line:ln, ch:3}); if (cm.getCursor().line !== ln){ k9(); cm.setCursor({line:ln, ch:3}); } tab(); down();
  eq2('Language to Italiano: WEITER becomes SEGUE', cue(), ',ANNA (SEGUE),');
  down(); eq2("English: CONT'D", cue(), ",ANNA (CONT'D),");
}

// Times of day in the script's language: a change of language translates the time in every slugline
{
  const down = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:40, key:'ArrowDown', preventDefault(){}, stopPropagation(){} });
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  cm.setValue('---\n\n→ TITELSEITE\nTitel: A\nAutor:in: \n\n→ EINSTELLUNGEN\nSeitenformat: A4\nSprache: Deutsch\n\n---\n\n.i KÜCHE - NACHT\n\nAction.\n\n.e GARTEN - AM NÄCHSTEN TAG - REGEN\n\nAction.\n\n.i FLUR - TAGEBUCH');
  const ln = cm.getValue().split('\n').findIndex(l => /^Seitenformat:/.test(l));
  cm.setCursor({line:ln, ch:3}); if (cm.getCursor().line !== ln){ k9(); cm.setCursor({line:ln, ch:3}); } tab(); down();
  const slugs = () => cm.getValue().split('\n').filter(l => /^\.[ie] /.test(l)).join(' | ');
  eq2('Italiano: NOTTE, IL GIORNO DOPO, a word that only starts like a time stays', slugs(), '.i KÜCHE - NOTTE | .e GARTEN - IL GIORNO DOPO - REGEN | .i FLUR - TAGEBUCH');
  down(); eq2('English', slugs(), '.i KÜCHE - NIGHT | .e GARTEN - THE NEXT DAY - REGEN | .i FLUR - TAGEBUCH');
}

// A finished /pdf alone in its paragraph is shown as a command (colorRed)
cm.setValue('Action.\n\n/pdf'); eq2('/pdf alone: shown as a command', /sm-t-cmd/.test(cm.getLineHandle(2).textClass || ''), true);
eq2('/pdf alone: ↵ in the left margin', [...w.document.querySelectorAll('.sm-cmdmark')].map(e => e.textContent).join(''), '\u21b5');
cm.setValue('Action.\n\n/pd'); eq2('/pd not yet', /sm-t-cmd/.test(cm.getLineHandle(2).textClass || ''), false);
eq2('/pd: no ↵', w.document.querySelectorAll('.sm-cmdmark').length, 0);
cm.setValue('Action.\n/pdf'); eq2('/pdf inside a paragraph: not a command', /sm-t-cmd/.test(cm.getLineHandle(1).textClass || ''), false);

// Nothing below the title page: no export command lights up, Enter exports nothing. /pdf needs a printed element,
// /scriptin and /fdx count notes as content
{
  const cmd = i => /sm-t-cmd/.test(cm.getLineHandle(i).textClass || ''), marks = () => w.document.querySelectorAll('.sm-cmdmark').length;
  const tp = '---\n\n→ TITLE PAGE\nTitle: A\nAuthor: B\n\n---\n\n';
  cm.setValue('/pdf'); eq2('empty script: /pdf not a command', cmd(0), false); eq2('empty script: no ↵', marks(), 0);
  cm.setValue('/scriptin\n\n/fdx'); eq2('empty script: /scriptin and /fdx not commands', cmd(0) + ' ' + cmd(2), 'false false');
  cm.setValue(tp + '/pdf'); eq2('title page only: /pdf not a command', cmd(8), false); eq2('title page only: no ↵', marks(), 0);
  cm.setValue(tp + '// a note\n\n/pdf\n\n/scriptin\n\n/fdx'); eq2('only a note: /pdf no, /scriptin and /fdx yes', [10, 12, 14].map(cmd).join(' '), 'false true true');
  eq2('only a note: ↵ for /scriptin and /fdx', marks(), 2);
  cm.setValue(tp + '===\n\n/scriptin'); eq2('only a page break: /scriptin not a command', cmd(10), false);
  cm.setValue(tp + 'Action.\n\n/pdf'); eq2('with action: /pdf is a command', cmd(10), true);
  // the first text lights up a command further down, removing it turns the command off again
  cm.setValue(tp + '\n\n/pdf'); eq2('before typing: off', cmd(10), false);
  cm.replaceRange('Action.', {line:8, ch:0}, null, '+input'); cm.smView(); eq2('typed above: on', cmd(10), true); eq2('typed above: ↵', marks(), 1);
  cm.replaceRange('', {line:8, ch:0}, {line:8, ch:7}, '+delete'); cm.smView(); eq2('deleted again: off', cmd(10), false); eq2('deleted again: no ↵', marks(), 0);
  // Enter on an inactive command downloads nothing and keeps the line
  const made = []; const orig = w.URL.createObjectURL; w.URL.createObjectURL = b => { made.push(b); return 'blob:x'; };
  cm.setValue('/scriptin'); cm.setCursor({line:0, ch:9}); enter();
  eq2('empty script: Enter on /scriptin exports nothing', made.length + ' ' + JSON.stringify(cm.getLine(0)), '0 "/scriptin"');
  cm.setValue('// a note\n\n/scriptin'); cm.setCursor({line:2, ch:9}); enter();
  eq2('only a note: Enter on /scriptin exports', made.length + ' ' + JSON.stringify(cm.getLine(2)), '1 ""');
  w.URL.createObjectURL = orig;
}

// Mode: Day or Night on the title page, Up/Down; the editor takes the colours of OptS_theme_ui light or dark at once
{
  w.app = { option_sets:{ _theme_ui:{ values:{ a:{db_value:'light', colorbackground:'#F9F9F9', colorforeground:'#1C2F42', colorblue:'#009ECE', colorframe:'#E2E2E2', colorinactive:'#929BA4', colorred:'#F2505D'},
    b:{db_value:'dark', colorbackground:'#323232', colorforeground:'#DFDFDF', colorblue:'#81C7E3', colorframe:'#454545', colorinactive:'#9B948D', colorred:'#FBA6B4'} } } } };
  const down = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:40, key:'ArrowDown', preventDefault(){}, stopPropagation(){} });
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const host = w.document.getElementById('sm-editor'), bg = () => host.style.getPropertyValue('--sm-bg') + ' ' + host.style.getPropertyValue('--sm-blue-alt');
  cm.setValue('---\n\n→ TITELSEITE\nTitel: A\nAutor:in: \n\n→ EINSTELLUNGEN\nSeitenformat: A4\nSprache: Deutsch\nModus: Tag\n\n---\n\nAction.');
  eq2('Tag: light colours, the dark blue for the shot cursor', bg(), '#F9F9F9 #81C7E3');
  const ln = cm.getValue().split('\n').findIndex(l => /^Sprache:/.test(l));
  cm.setCursor({line:ln, ch:3}); if (cm.getCursor().line !== ln){ k9(); cm.setCursor({line:ln, ch:3}); } tab(); down();
  eq2('Down on Modus: Nacht', cm.getLine(ln + 1), 'Modus: Nacht');
  eq2('Nacht: dark colours at once, the light blue for the shot cursor', bg(), '#323232 #009ECE');
  { const r = w.document.documentElement.style; eq2('Nacht: the menu gets the dark background, frame and foreground', ['--sm-page-bg', '--sm-page-frame', '--sm-page-fg'].map(v => r.getPropertyValue(v)).join(' '), '#323232 #454545 #DFDFDF'); }
  { const r = w.document.documentElement.style; eq2('Nacht: the Guide gets the dark colorInactive (cue names, table lines)', r.getPropertyValue('--sm-page-inactive'), '#9B948D'); }
  // the logo follows through bubble_fn_mode (JavaScript to Bubble element j2bMode)
  const sent = []; w.bubble_fn_mode = v => sent.push(v);
  down(); down(); eq2('logo: Bubble gets light, then dark', sent.join(' '), 'light dark');
  down(); eq2('again: Tag', cm.getLine(ln + 1) + ' ' + bg(), 'Modus: Tag #F9F9F9 #81C7E3');
  eq2('Tag: the Guide gets the light colorInactive', w.document.documentElement.style.getPropertyValue('--sm-page-inactive'), '#929BA4');
  down(); cm.setCursor({line:ln, ch:3}); tab(); cm.setCursor({line:ln - 1, ch:3}); tab(); down();
  eq2('Language to Italiano: Nacht becomes Notte', cm.getValue().split('\n').find(l => /^Modalità:/.test(l)), 'Modalità: Notte');
  cm.setValue('---\n\nTitle: A\n\n---\n\nAction.'); eq2('no Mode line: Day', bg(), '#F9F9F9 #81C7E3');
  delete w.app;
}

// Autocomplete on the title page: Off stops name, location and time completion; transitions still work
{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const down = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:40, key:'ArrowDown', preventDefault(){}, stopPropagation(){} });
  const off = lang => lang === 'de' ? '---\n\n→ TITELSEITE\nTitel: A\nAutor:in: B\n\n→ EINSTELLUNGEN\nSeitenformat: A4\nSprache: Deutsch\nAutovervollständigung: Aus\nTippen: Standard\nModus: Tag\n\n---\n\n'
    : '---\n\n→ TITLE PAGE\nTitle: A\nAuthor: B\n\n→ SETTINGS\nPage size: A4\nLanguage: English\nAutocomplete: Off\nTyping: Standard\nMode: Day\n\n---\n\n';
  const body = '.i HOUSE - LIVING ROOM - DAY\n\n,ANNA,\nHi.\n\n';
  start(off('en') + body); type('.ih'); check('Off: no location completion', '".i H" cursor 20:4');
  type('ouse - l'); check('Off: no second location', '".i HOUSE - L" cursor 20:12');
  type('iving room - d'); check('Off: no time of day', '".i HOUSE - LIVING ROOM - D" cursor 20:26');
  start(off('en') + body); type(',a'); check('Off: no name completion', '",A," cursor 20:2');
  start(off('en') + body); type('.t'); check('Off: transitions still come', '".t CUT TO:" cursor 20:10');
  start(off('de') + body); type(',a'); check('Aus (Deutsch): no name completion', '",A," cursor 20:2');
  start(off('en').replace('Off', 'On') + body); type(',a'); check('On: names complete', '",ANNA," cursor 20:2 selected "NNA"');
  // Up/Down on the active Autocomplete line, in the script's language
  start('Action.'); k9(); if (!/^---/.test(cm.getValue()) || /sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9(); tab(); tab(); tab(); tab();
  eq2('Tab reaches Autocomplete: On', cm.getLine(cm.getCursor().line), 'Autocomplete: On');
  down(); eq2('Down: Off', cm.getLine(9), 'Autocomplete: Off');
  down(); eq2('again: On', cm.getLine(9), 'Autocomplete: On');
  down(); cm.setCursor({line:7, ch:3}); tab(); down();
  eq2('Language to Deutsch: Off becomes Aus', cm.getLine(9), 'Autovervollständigung: Aus');
  down(); eq2('Italiano: Disattivo', cm.getLine(9), 'Autocompletamento: Disattivo');
  k9();
  // A title page from before Autocomplete and Typing gets them, On and Standard, right above Mode
  cm.setValue('---\n\n→ TITLE PAGE\nTitle: A\nAuthor: B\n\n→ SETTINGS\nPage size: A4\nLanguage: English\nMode: Night\n\n---\n\nAction.');
  if (!/sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9();
  k9();
  eq2('an older title page gets Autocomplete: On and Typing: Standard above Mode', cm.getValue().split('\n').slice(7, 12).join(' | '), 'Page size: A4 | Language: English | Autocomplete: On | Typing: Standard | Mode: Night');
  k9();
  // Without a title page completion is on
  start('.i HOUSE - DAY\n\n'); type('.eh'); check('no title page: on', '".e HOUSE" cursor 2:4 selected "OUSE"');
}

// Typing on the title page: Standard or Typewriter (the line being typed stays at the middle of the window)
{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const down = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:40, key:'ArrowDown', preventDefault(){}, stopPropagation(){} });
  const keyOf = (key, code, mods) => cm.triggerOnKeyDown(Object.assign({ type:'keydown', keyCode:code, key, preventDefault(){}, stopPropagation(){} }, mods || {}));
  const host = w.document.getElementById('sm-editor');
  const tp = t => '---\n\n→ TITLE PAGE\nTitle: A\nAuthor: B\n\n→ SETTINGS\nPage size: A4\nLanguage: English\nAutocomplete: On\nTyping: ' + t + '\nMode: Day\n\n---\n\n';
  // Up/Down on the active Typing line, in the script's language
  start('Action.'); k9(); if (!/^---/.test(cm.getValue()) || /sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9(); tab(); tab(); tab(); tab(); tab();
  eq2('Tab reaches Typing: Standard', cm.getLine(cm.getCursor().line), 'Typing: Standard');
  eq2('Standard: the editor has no room below for the typewriter', host.classList.contains('sm-typewriter'), false);
  down(); eq2('Down: Typewriter', cm.getLine(10), 'Typing: Typewriter');
  eq2('Typewriter: the editor gets room below its last line', host.classList.contains('sm-typewriter'), true);
  down(); eq2('again: Standard', cm.getLine(10), 'Typing: Standard');
  eq2('Standard again: no room below', host.classList.contains('sm-typewriter'), false);
  down(); cm.setCursor({line:7, ch:3}); tab(); down();
  eq2('Language to Deutsch: Typewriter becomes Schreibmaschine', cm.getLine(10), 'Tippen: Schreibmaschine');
  down(); eq2('Italiano: Macchina da scrivere', cm.getLine(10), 'Digitazione: Macchina da scrivere');
  eq2('still the typewriter in Italian', host.classList.contains('sm-typewriter'), true);
  k9();
  // a value typed in another language or in English is read too
  cm.setValue('---\n\n→ TITELSEITE\nTitel: A\nAutor:in: B\n\n→ EINSTELLUNGEN\nSeitenformat: A4\nSprache: Deutsch\nAutovervollständigung: Ein\nTippen: Typewriter\nModus: Tag\n\n---\n\nAction.');
  eq2('Tippen: Typewriter (an English value in German) is the typewriter', host.classList.contains('sm-typewriter'), true);
  eq2('and is written in German', cm.getLine(10), 'Tippen: Schreibmaschine');
  // Only typing asks for the middle of the window: characters, Enter, Backspace; not arrows, clicks, Cmd+Z or Reformat
  start(tp('Typewriter') + '.i HOUSE - DAY\n\nAction.');
  let n = cm.typewriterCount();
  type('x'); eq2('Typewriter: a typed character centres the line', cm.typewriterCount(), n + 1);
  keyOf('Enter', 13); eq2('Enter centres it', cm.typewriterCount(), n + 2);
  keyOf('Backspace', 8); eq2('Backspace centres it', cm.typewriterCount(), n + 3);
  n = cm.typewriterCount();
  keyOf('ArrowUp', 38); keyOf('ArrowDown', 40); eq2('arrow keys do not', cm.typewriterCount(), n);
  cm.setCursor({line:15, ch:2}); eq2('a click (the cursor placed) does not', cm.typewriterCount(), n);
  keyOf('z', 90, { ctrlKey:true }); eq2('Cmd+Z does not', cm.typewriterCount(), n);
  keyOf('Enter', 13, { ctrlKey:true, shiftKey:true }); eq2('Reformat does not', cm.typewriterCount(), n);
  start(tp('Standard') + 'Action.'); n = cm.typewriterCount();
  type('x'); keyOf('Enter', 13); eq2('Standard: typing scrolls nothing extra', cm.typewriterCount(), n);
  // without a title page: Standard
  start('Action.'); n = cm.typewriterCount(); type('x');
  eq2('no title page: Standard', cm.typewriterCount() === n && !host.classList.contains('sm-typewriter'), true);
  // A title page from before Typing gets it, Standard, right above Mode, in its own language
  cm.setValue('---\n\n→ TITELSEITE\nTitel: A\nAutor:in: B\n\n→ EINSTELLUNGEN\nSeitenformat: A4\nSprache: Deutsch\nAutovervollständigung: Aus\nModus: Nacht\n\n---\n\nAction.');
  if (!/sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9();
  k9();
  eq2('an older German title page gets Tippen: Standard above Modus', cm.getValue().split('\n').slice(9, 12).join(' | '), 'Autovervollständigung: Aus | Tippen: Standard | Modus: Nacht');
  k9();
}

// Tab on the closing --- of the title page starts the script with .i
{
  const T = '---\n\n→ TITLE PAGE\nTitle: A\nAuthor: B\n\n→ SETTINGS\nPage size: A4\nLanguage: English\nAutocomplete: On\nTyping: Standard\nMode: Day\n\n---';
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  const show = () => { if (/sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9(); };
  for (const [label, text, want] of [
    ['nothing below: .i two lines below ---', T, T + '\n\n.i  @15:3'],
    ['empty lines below: .i two lines below ---', T + '\n\n', T + '\n\n.i  @15:3'],
    ['script below: .i in front of it', T + '\n\nAction.', T + '\n\n.i \n\nAction. @15:3']]){
    cm.setValue(text); show(); cm.setCursor({line:13, ch:3}); tab(); doc(label, want);
  }
  cm.setValue(T); if (/sm-gone/.test(cm.getLineHandle(13).wrapClass || '') || cm.getCursor().line < 13) k9(); cm.setCursor({line:13, ch:3}); tab(); tab();
  doc('Tab again goes on in the ring: .e', T + '\n\n.e  @15:3');
  cm.setValue(T + '\n'); if (/sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9(); cm.setCursor({line:14, ch:0}); tab();
  doc('Tab on the empty line right below ---: .i with an empty line between, cursor on it', T + '\n\n.i  @15:3');
  cm.setValue(T); if (/sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9(); cm.setCursor({line:13, ch:3}); tab();
  doc('Tab on --- as the very last line: cursor on the new .i', T + '\n\n.i  @15:3');
  cm.setValue(T + '\n\nAction.'); if (/sm-gone/.test(cm.getLineHandle(0).wrapClass || '')) k9(); cm.setCursor({line:14, ch:0}); tab();
  doc('the same above existing text: .i in front of it', T + '\n\n.i \n\nAction. @15:3');
  k9();
}

// Emphasis tokens in the editor: faint markers without width, underlined and italic text between
{
  cm.setValue('She is _very_ *tired* and _*both*_ here.');
  const toks = cm.getLineTokens(0).filter(t => t.type).map(t => t.type + '[' + t.string + ']').join(' ');
  eq2('editor tokens for _ and *', toks, 'smmk smmk-o[_] smu[very] smmk smmk-c[_] smmk smmk-o[*] smi[tired] smmk smmk-c[*] smmk smmk-o[_*] smu smi[both] smmk smmk-c[*_]');
  cm.setValue(',ANNA,\nI _said_ no.');
  eq2('emphasis in dialogue', cm.getLineTokens(1).filter(t => t.type).map(t => t.type + '[' + t.string + ']').join(' '), 'smmk smmk-o[_] smu[said] smmk smmk-c[_]');
}

// Backspace or Delete on one marker of a pair removes both
{
  const bs = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:8, key:'Backspace', preventDefault(){}, stopPropagation(){} });
  const del = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:46, key:'Delete', preventDefault(){}, stopPropagation(){} });
  start('a _test_ b'); cm.setCursor({line:0, ch:8}); bs(); check('Backspace on the closing _ removes both', '"a test b" cursor 0:6');
  start('a _test_ b'); cm.setCursor({line:0, ch:3}); bs(); check('Backspace on the opening _ removes both', '"a test b" cursor 0:2');
  start('a *test* b'); cm.setCursor({line:0, ch:2}); del(); check('Delete on the opening * removes both', '"a test b" cursor 0:2');
  start('a *test* b'); cm.setCursor({line:0, ch:7}); del(); check('Delete on the closing * removes both', '"a test b" cursor 0:6');
  start('a _*x*_ b'); cm.setCursor({line:0, ch:7}); bs(); check('nested: only the _ pair', '"a *x* b" cursor 0:5');
  start('a_b c'); cm.setCursor({line:0, ch:2}); bs(); check('a single _ is deleted alone', '"ab c" cursor 0:1');
  cm.execCommand('undo'); start('a _test_ b'); cm.setCursor({line:0, ch:8}); bs(); cm.execCommand('undo'); check('one Cmd+Z brings both back', '"a _test_ b" cursor 0:8');
}

// Empty cues get a name on Reformat: the one who spoke before the last speaker, across scenes; one character: that one
start(',MARIA,\nHallo.\n\n,THOMAS,\nHi.\n\n,,\nWie gehts?\n\n,,\nGut, danke.\n\n.e STREET - DAY\n\n,,\nUnd jetzt?'); reformatAll();
eq2('Reformat fills empty cues alternately, across a scene change', cm.getValue().split('\n').filter(l => l.startsWith(',')).join(' '), ',MARIA, ,THOMAS, ,MARIA, ,THOMAS, ,MARIA,');
start(',MARIA,\nHallo.\n\n,THOMAS,\nHi.\n\n,,\nWie gehts?\n\n,,\nGut, danke.');
eq2('/pdf fills empty cues as Reformat does, the script stays as typed', cm.smPdfLayout().pages.flat().filter(r => r.kind === 'cue').map(r => r.s.trim()).join(' ') + ' | ' + cm.getValue().split('\n').filter(l => l.startsWith(',')).join(' '), 'MARIA THOMAS MARIA THOMAS | ,MARIA, ,THOMAS, ,, ,,');
start(',ANNA,\nHallo.\n\n,,\nNoch da?'); reformatAll();
eq2('only one character so far: that one', cm.getValue().split('\n').filter(l => l.startsWith(',')).join(' '), ',ANNA, ,ANNA,');
start(',,\nHallo?\n\n,ANNA (V.O.),\nJa.\n\n,BEN,\nOkay.\n\n,(O.S.),\nHier.'); reformatAll();
eq2('no character before: stays empty; an extension stays', cm.getValue().split('\n').filter(l => l.startsWith(',')).join(' '), ',, ,ANNA (V.O.), ,BEN, ,ANNA (O.S.),');
start(',MARIA,\nHallo.\n\n,THOMAS,\nHi.\n\n,,\nWie gehts?'); cm.setCursor({line:7, ch:3}); reformatAll();
check('the cursor stays in the same word', '"Wie gehts?" cursor 7:3');
cm.execCommand('undo'); eq2('one Cmd+Z takes it back', cm.getLine(6), ',,');

// Capitals while typing: sluglines, shots, transitions after their short form, cues between the commas
start('Action.\n\n'); type('.sclose on her'); check('shot: description in capitals, .s stays', '".s CLOSE ON HER" cursor 2:15');
start('Action.\n\n'); type('.iehouse'); check('.ie stays lowercase, location in capitals', '".ie HOUSE" cursor 2:9');
start('Action.\n\n'); type('She waits.'); check('action stays as typed', '"She waits." cursor 2:10');
start('Action.\n\n,ANNA,\nHi.\n\n'); type(',b'); check('cue name in capitals', '",B," cursor 5:2');
start('Action.\n\n,ANNA,\nHi.\n\n,BEN (v.o.),'); cm.setCursor({line:5, ch:6}); type('x'); check('cue extension in capitals', '",BEN (Xv.o.)," cursor 5:7');
start('Action.\n\n,ANNA,\nhi'); check('dialogue below a cue stays as typed', '"hi" cursor 3:2');
start('Action.\n\n.i HOUSE\n'); type('garden'); check('second line of a slugline in capitals', '"GARDEN" cursor 3:6');
rf('a hyphen inside a word stays', '.i metro-station - day', '.i METRO-STATION \u2013 DAY');

// Emphasis markers do not get in the way of completion
{ const T = '.i _POLIZEIWACHE_ - TAG\n\n,_ANNA_,\nHi.\n\n';
  start(T); type('.ip'); check('a marked location completes from its first letter', '".i POLIZEIWACHE" cursor 5:4 selected "OLIZEIWACHE"');
  start(T); type('.i_'); check('a marker alone completes nothing', '".i _" cursor 5:4');
  start(T); type('.i_p'); check('a marker typed in front stays in front', '".i _POLIZEIWACHE" cursor 5:5 selected "OLIZEIWACHE"');
  start(T); type('.ipolizeiwache - t'); check('a marked time of day completes too', '".i POLIZEIWACHE - TAG" cursor 5:19 selected "AG"');
  start(T); type(',a'); check('a marked name completes from its first letter', '",ANNA," cursor 5:2 selected "NNA"');
  start(T); type(',*a'); check('a marker typed in front of a name stays in front', '",*ANNA," cursor 5:3 selected "NNA"');
  start(T); type(',*'); check('a marker alone completes no name', '",*," cursor 5:2'); }
cm.setValue('Action.\n\n,ANNA,\nHi.'); cm.smClasses(); eq2('a cue line wraps at the cue width', /sm-t-cue/.test(cm.lineClass(2, 'text')), true);
cm.setValue(',*BEAMTER*,\nHi.'); eq2('a cue shows its emphasis', cm.getLineTokens(0).filter(t => t.type).map(t => t.type + '[' + t.string + ']').join(' '), 'smcue[,*BEAMTER*,] smmk smmk-o[*] smi[BEAMTER] smmk smmk-c[*]');

// A name that begins every other fitting name is offered first, the longer one after its next letter
{ const T = '.i HAUS - TAG\n\n,ANNA,\nHi.\n\n,ANNADFG,\nYo.\n\n,ANDREA,\nNo.\n\n.i HAUSFLUR - NACHT\n\n';
  start(T); type(',ann'); check('ANNA first when ANNADFG begins with it', '",ANNA," cursor 13:4 selected "A"');
  start(T); type(',annad'); check('after ANNA a D offers ANNADFG', '",ANNADFG," cursor 13:6 selected "FG"');
  start(T); type(',a'); check('ANNA and ANDREA differ: nothing yet', '",A," cursor 13:2');
  start(T); type('.ih'); check('HAUS first when HAUSFLUR begins with it', '".i HAUS" cursor 13:4 selected "AUS"');
  start(T); type('.ihausf'); check('after HAUS an F offers HAUSFLUR', '".i HAUSFLUR" cursor 13:8 selected "LUR"'); }

// Act lines: .act becomes .act_new with its space, Up/Down switch to .act_end, the title in capitals while typing
{ const up = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:38, key:'ArrowUp', preventDefault(){}, stopPropagation(){} });
  const down = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:40, key:'ArrowDown', preventDefault(){}, stopPropagation(){} });
  const T = '.i HAUS - TAG\n\nAction.\n\n';
  start(T); type('.act'); check('.act becomes .act_new with its space', '".act_new " cursor 4:9');
  down(); check('Down switches to .act_end', '".act_end " cursor 4:9');
  up(); check('Up switches back to .act_new', '".act_new " cursor 4:9');
  type(' act one'); check('a space right after it is not doubled, the title in capitals', '".act_new ACT ONE" cursor 4:16');
  down(); check('Down on the active act line keeps the title', '".act_end ACT ONE" cursor 4:16');
  start(T); type('.act_end end'); check('an underscore takes the completion back, .act_end typed in full', '".act_end END" cursor 4:12');
  start(T); type('.actx'); check('.act followed by another letter is .act_new then that letter', '".act_new X" cursor 4:10');
  start(T); type('.a'); check('.a alone is left alone', '".a" cursor 4:2');
  rf('Reformat: act command lowercase, title in capitals', '.ACT_NEW  act   one\n\n.act_end end\nof act one', '.act_new ACT ONE\n\n.act_end END\nOF ACT ONE'); }

// Below a hidden title page only the title page and the one empty line after it are hidden: Enter at the start of the
// first paragraph moves it down, and the new empty line shows
{
  const gone = i => /sm-gone/.test(cm.getLineHandle(i).wrapClass || '');
  cm.setValue('---\n\n→ TITLE PAGE\nTitle: A\nAuthor: B\n\n---\n\nTest'); cm.smView();
  eq2('hidden title page: the empty line after it is hidden too', gone(6) + ' ' + gone(7) + ' ' + gone(8), 'true true false');
  cm.setCursor({line:8, ch:0}); enter(); cm.smView();
  eq2('Enter at the start of the first paragraph: it moves down', JSON.stringify(cm.getLine(9)) + ' ' + gone(8), '"Test" false');
}
// Enter in a line that starts with / and has text after it: a plain new line, as in the middle of any line
start('Action.\n\n/Test'); cm.setCursor({line:2, ch:1}); enter();
eq2('Enter after the / of /Test makes a new line', JSON.stringify(cm.getValue()), JSON.stringify('Action.\n\n/\nTest'));

// Bubble goes to the current page without the # part (menu, language): the script's link is put back at once
{
  const link = '#' + 'a'.repeat(32) + '.' + 'b'.repeat(43), real = cm.smSync.link;
  cm.smSync.link = () => link;
  w.history.pushState(null, '', '/version-test/scriptin?view=about&lang=en_us');
  eq2('pushState without the link: the link is put back', w.location.search + w.location.hash, '?view=about&lang=en_us' + link);
  w.history.replaceState(null, '', '/version-test/scriptin?view=editor&lang=en_us');
  eq2('replaceState without the link: the link is put back', w.location.search + w.location.hash, '?view=editor&lang=en_us' + link);
  cm.smSync.link = () => '';
  w.history.replaceState(null, '', '/version-test/scriptin');
  eq2('no script yet: the address stays as Bubble sets it', w.location.search + w.location.hash, '');
  cm.smSync.link = real;
}
// A page Bubble loads anew without the link (the language switch) or a reload gets it back from this tab, within five
// seconds and on the same page; an address typed or opened from elsewhere does not
{
  const L = '#' + 'a'.repeat(32) + '.' + 'b'.repeat(43), P = '/version-test/scriptin', k = cm.smKeptLink, T = 1000000;
  const st = (o) => JSON.stringify(Object.assign({link:L, path:P, at:T}, o || {}));
  eq2('language switch (referrer fuel.social): link back', k(st(), '', 'https://fuel.social/', P, 'navigate', T + 900), L);
  eq2('reload: link back', k(st(), '', '', P, 'reload', T + 900), L);
  eq2('typed address, no referrer: no link', k(st(), '', '', P, 'navigate', T + 900), '');
  eq2('coming from another site: no link', k(st(), '', 'https://example.com/', P, 'navigate', T + 900), '');
  eq2('more than five seconds later: no link', k(st(), '', 'https://fuel.social/', P, 'navigate', T + 6000), '');
  eq2('another page: no link', k(st(), '', 'https://fuel.social/', '/version-test/m_index', 'navigate', T + 900), '');
  eq2('the address has its own link: kept as it is', k(st(), '#' + 'c'.repeat(32) + '.' + 'd'.repeat(43), '', P, 'reload', T + 900), '');
  eq2('nothing kept: nothing put back', k(null, '', '', P, 'reload', T + 900), '');
  eq2('the cursor is kept with the link', JSON.stringify(cm.smKeptCursor(st({cur:{line:12, ch:5}}))), '{"line":12,"ch":5}');
  eq2('no cursor kept: none', cm.smKeptCursor(st()), null);
}

// /fuel: the space comes by itself, the name of the role goes to capitals, no completion; with a name and something to
// share it shows as a command (↵); Enter does nothing yet; it takes no room and is left out of the exports
{
  const cmd = i => /sm-t-cmd/.test(cm.getLineHandle(i).textClass || ''), marks = () => w.document.querySelectorAll('.sm-cmdmark').length;
  start('.i HOUSE - DAY\n\n,ANNA,\nHi.\n\n'); type('/fuel'); check('/fuel gets its space at once', '"/fuel " cursor 5:6');
  type('mara'); check('the name goes to capitals', '"/fuel MARA" cursor 5:10');
  start('.i HOUSE - DAY\n\n,ANNA,\nHi.\n\n'); type('/fuel an'); check('no completion of the name (ANNA is in the script)', '"/fuel AN" cursor 5:8');
  start('.i HOUSE - DAY\n\n,ANNA,\nHi.\n\n'); type('/fuel '); check('a space typed right after it is not doubled', '"/fuel " cursor 5:6');
  start('.i HOUSE - DAY\n\nShe waits.\n'); type('/fuel'); check('inside a paragraph: no space added', '"/fuel" cursor 3:5');
  cm.setValue('Action.\n\n/fuel MARA'); eq2('/fuel MARA alone: shown as a command', cmd(2), true); eq2('/fuel MARA: ↵ in the left margin', marks(), 1);
  cm.setValue('Action.\n\n/fuel '); eq2('/fuel without a name: not a command', cmd(2), false); eq2('/fuel without a name: no ↵', marks(), 0);
  cm.setValue('Action.\n/fuel MARA'); eq2('/fuel MARA inside a paragraph: not a command', cmd(1), false);
  cm.setValue('// a note\n\n/fuel MARA'); eq2('only a note: nothing to share', cmd(2), false);
  cm.setValue('.act_new ACT ONE\n\n/fuel MARA'); eq2('only an act line: nothing to share', cmd(2), false);
  cm.setValue(',ANNA,\n(quietly)\n\n/fuel MARA'); eq2('only a cue without dialogue: nothing to share', cmd(3), false);
  cm.setValue(',ANNA,\nHi.\n\n/fuel MARA'); eq2('a cue with dialogue: something to share', cmd(3), true);
  cm.setValue('/fuel MARA\n\n/scriptin'); eq2('a /fuel line is no content for /scriptin', cmd(2), false);
  cm.setValue('.i HOUSE - DAY\n\nShe waits.\n\n/fuel MARA'); cm.setCursor({line:4, ch:10}); enter();
  eq2('Enter on /fuel MARA does nothing yet', JSON.stringify(cm.getValue()) + ' ' + cm.getCursor().line + ':' + cm.getCursor().ch, JSON.stringify('.i HOUSE - DAY\n\nShe waits.\n\n/fuel MARA') + ' 4:10');
  cm.setValue('.i A - DAY\n\nOne.\n\n/fuel MARA');
  eq2('/fdx leaves /fuel out', (cm.smFdx().match(/<Paragraph Type="([^"]+)"/g) || []).map(x => x.slice(17, -1)).join(','), 'Scene Heading,Action');
}

// Final Draft import (test/fdx/*.fdx): elements, extensions, language, page size, the page limit, undo
{ const fs = require('fs'), path = require('path');
  const fdx = n => fs.readFileSync(path.join(__dirname, 'fdx', n + '.fdx'), 'utf8');
  const imp = n => { cm.setValue('---\n\n→ TITLE PAGE\nTitle: \nAuthor: \n\n→ SETTINGS\nPage size: A4\nLanguage: English\nAutocomplete: Off\nTyping: Typewriter\nMode: Night\n\n---\n\n.i OLD - DAY\n\nOld script.'); cm.clearHistory(); return cm.smImportFdx(fdx(n)); };
  const body = () => cm.getValue().split('\n---\n')[1].trim();
  const pre = k => (cm.getValue().match(new RegExp('^' + k + ': ?(.*)$', 'm')) || [])[1];
  let r = imp('en');
  eq2('English file imported', JSON.stringify(r), '{"ok":true,"lang":"en","cut":false}');
  eq2('every Final Draft element mapped', body(), '.act_new ACT ONE\n\n.i BAR - DAY\n\nTwo men sip beers in *complete* silence. The _door_ opens.\n\n,DAVID (V.O.),\n(quietly)\nAren\'t you afraid of A.I. taking your job?\n\n,SAM,\nYeah, but what can I do?\n\n,DAVID (ON PHONE),\nLearn to fly.\n\n// check the timing here\n\n.s CLOSE ON THE GLASS\n\n.t CUT TO:\n\n.ei CAR - NIGHT\n\nIt is raining and the wipers are slow.\n\n,DAVID,\nLeft.\n\n,SAM,\nRight.\n\n// They argue.\n\n.act_end END OF ACT ONE');
  eq2('title and author from the title page', pre('Title') + ' / ' + pre('Author'), 'Learn To Fly / Fabrizio Test');
  eq2('page size from the file', pre('Page size'), 'US Letter');
  eq2('Mode, Autocomplete and Typing stay as they were', pre('Mode') + ' / ' + pre('Autocomplete') + ' / ' + pre('Typing'), 'Night / Off / Typewriter');
  cm.execCommand('undo');
  eq2('one Cmd+Z brings the old script back', /\.i OLD - DAY\n\nOld script\./.test(cm.getValue()) && !/BAR/.test(cm.getValue()), true);
  r = imp('de');
  eq2('German recognised, title page in German, V.O. and O.S. become OFF', r.lang + ' | ' + pre('Sprache') + ' | ' + body().split('\n').filter(l => /^,/.test(l)).join(' '), 'de | Deutsch | ,TOM (OFF), ,ANNA (OFF),');
  eq2('INNEN. becomes .i', body().split('\n')[0], '.i KÜCHE - TAG');
  r = imp('fr'); eq2('French refused, the script stays', JSON.stringify(r) + ' ' + /Old script/.test(cm.getValue()), '{"ok":false,"reason":"language"} true');
  r = imp('it'); eq2('Italian recognised, INT./EST. becomes .ie, O.S. becomes F.C.', r.lang + ' ' + body().split('\n')[0] + ' ' + body().split('\n').find(l => /^,/.test(l)), 'it .ie CUCINA - GIORNO ,TOM (F.C.),');
  r = imp('es'); eq2('Spanish refused, the script stays', JSON.stringify(r) + ' ' + /Old script/.test(cm.getValue()), '{"ok":false,"reason":"language"} true');
  r = imp('notfdx'); eq2('not a Final Draft file: ignored', JSON.stringify(r) + ' ' + /Old script/.test(cm.getValue()), '{"ok":false,"reason":"notfdx"} true');
  r = imp('finaldraft13');
  eq2('Final Draft 13 file: title (not the header\'s page number), author, US Letter', pre('Title') + ' / ' + pre('Author') + ' / ' + pre('Page size'), 'SCRIPT TITLE / Name of First Writer / US Letter');
  eq2('Final Draft 13 file: scene headings as typed in Final Draft go to capitals', body().split('\n').filter(l => /^\.[ie] /.test(l)).join(' | '), '.i HOUSE - DAY | .e STREET - NIGHT | .i HOUSE - BATHROOM - NIIGHTTTT');
  eq2('Final Draft 13 file: acts and cues', body().split('\n').filter(l => /^(\.act|,)/.test(l)).join(' | '), '.act_new ACT 1 | ,JOHN, | ,JANE, | ,JOHN (V.O.), | ,JANE, | .act_end END OF ACT 1');
  // Export (/fdx): every element as Final Draft's, and back through the import unchanged
  { const T = fs.readFileSync(path.join(__dirname, 'fdx', 'roundtrip.scriptin'), 'utf8');
    cm.setValue(T); const x = cm.smFdx();
    eq2('export: well-formed Final Draft file', !new w.DOMParser().parseFromString(x, 'application/xml').getElementsByTagName('parsererror').length && /^<\?xml[\s\S]*<FinalDraft[\s\S]*<\/FinalDraft>\s*$/.test(x), true);
    eq2('export: element types in order', (x.match(/<Paragraph Type="([^"]+)"/g) || []).map(t => t.slice(17, -1)).join(','), 'New Act,Scene Heading,Action,Character,Parenthetical,Dialogue,Character,Dialogue,Note,Shot,Transition,Scene Heading,Action,Scene Heading,Action,Character,Dialogue,Character,Dialogue,Scene Heading,Action,End of Act');
    eq2('export: scene heading words, emphasis and US Letter', /<Text>INT\. BAR – DAY<\/Text>/.test(x) && /<Text Style="Underline">complete<\/Text>/.test(x) && /<Text Style="Italic\+Underline">Fast\.<\/Text>/.test(x) && /<PageSize Height="11\.00" Width="8\.50"\/>/.test(x), true);
    eq2('export: a note is a Note element', /<Paragraph Type="Note"[^>]*>\s*<Text>check the timing here<\/Text>/.test(x), true);
    cm.setValue('.i OLD\n\nX.'); cm.smImportFdx(x);
    // .ei prints as I/E. like .ie (the script language's slugline words), so it comes back as .ie
    eq2('export then import gives the script back', body(), T.split('\n---\n')[1].trim().replace('.ei CAR', '.ie CAR'));
    cm.setValue('.i A - DAY\n\nOne.\n\n===\n\nTwo.\n\n/fdx');
    eq2('export: a page break starts the next element on a new page, the command is left out', (cm.smFdx().match(/<Paragraph Type="Action"[^>]*>/g) || []).map(t => /StartsNewPage="Yes"/.test(t)).join(','), 'false,true'); }
  r = imp('long'); eq2('a long script: only the first three pages', r.cut + ' ' + (cm.smPages().full.length + 1), 'true 3');
  eq2('a long script: A4 from the file', pre('Page size'), 'A4'); }

// Enter in an empty script (nothing but empty lines below the title page) does nothing: with the title page hidden the
// lines would pile up, hidden, above the cursor, and the first letter would land that many lines down
{
  const TP = ['---', '', '→ TITLE PAGE', 'Title: ', 'Author: ', '', '→ SETTINGS', 'Page size: A4', 'Language: English', 'Autocomplete: On', 'Mode: Day', '', '---', '', ''].join('\n');
  cm.setValue(''); cm.setCursor({line:0, ch:0}); enter(); enter(); enter();
  eq2('empty script: Enter adds nothing', JSON.stringify(cm.getValue()) + ' ' + cm.getCursor().line, '"" 0');
  cm.setValue(TP); cm.setCursor({line:cm.lastLine(), ch:0});
  const t0 = cm.getValue(), l0 = cm.getCursor().line;
  enter(); enter(); enter(); enter();
  eq2('empty script below a title page: four Enters add nothing, the cursor stays', (cm.getValue() === t0) + ' ' + (cm.getCursor().line === l0), 'true true');
  type('a');
  eq2('the first letter then lands on that same line', (cm.getValue() === t0 + 'a') + ' ' + (cm.getCursor().line === l0), 'true true');
  cm.setValue('\n\n'); cm.setCursor({line:1, ch:0}); enter();
  eq2('only empty lines: Enter adds nothing either', JSON.stringify(cm.getValue()), '"\\n\\n"');
  cm.setValue('\nAction.'); cm.setCursor({line:0, ch:0}); enter();
  eq2('an empty line above the first paragraph: Enter still moves the paragraph down', JSON.stringify(cm.getValue()), '"\\n\\nAction."');
  cm.setValue('Action.\n\n'); cm.setCursor({line:2, ch:0}); enter();
  eq2('an empty line below text: Enter still adds a line', JSON.stringify(cm.getValue()), '"Action.\\n\\n\\n"');
}
// /fuel, what goes to the server: marked plain text, the script language as en_us/de_de/it_it, title and author
{
  const tp = '---\n\n→ TITLE PAGE\nTitle: Bottleneck\nAuthor: Fabrizio\n\n→ SETTINGS\nPage size: A4\nLanguage: Deutsch\nAutocomplete: On\nTyping: Standard\nMode: Day\n\n---\n\n';
  const sc = cm.smFuelScene(tp + '.act_new ACT ONE\n\n.i küche - nacht\n\n// a note\n\nSie _wartet_ *lange*.\nDann geht sie.\n\n,ANNA (OFF),\nHallo.\n(leise)\nJa.\n\n,TOM,\n(seufzt)\n\n,,\nNein.\n\n.s close on the letter\n\n.t SCHNITT AUF:\n\n===\n\n/fuel MARA');
  eq2('fuel scene: elements and marks', JSON.stringify(sc.scene), JSON.stringify('S INNEN. KÜCHE - NACHT\nA Sie wartet lange.\nA Dann geht sie.\nC ANNA (OFF)\nD Hallo.\nP (leise)\nD Ja.\nC ANNA\nD Nein.\nH CLOSE ON THE LETTER\nT SCHNITT AUF:'));
  eq2('fuel scene: language, title, author', sc.language + ' ' + sc.title + ' ' + sc.author, 'de_de Bottleneck Fabrizio');
  const sc2 = cm.smFuelScene('.i HOUSE - DAY\n\nShe waits.');
  eq2('fuel scene without a title page: English, no title, no author', sc2.language + '|' + sc2.title + '|' + sc2.author, 'en_us||');
}

// The title page shown for the first time between the two Enters of /fuel (Cmd+Option+9 adds it at the top): the ↵ of
// the /fuel line moves down with it once, not twice (it stood behind the end of the script and stayed after the lock)
{
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  cm.setValue('.i HOUSE - DAY\n\nShe waits.\n\n/fuel MARA'); cm.setCursor({line:4, ch:10}); enter(); k9();
  const fl = cm.getValue().split('\n').findIndex(l => /^\/fuel/.test(l)), c = cm.smClasses();
  eq2('title page added after the first Enter: the ↵ stays on the /fuel line', c.cmdInc + ' ' + c.cmdFull, JSON.stringify([{line:fl, ch:0}]) + ' ' + JSON.stringify([{line:fl, ch:0}]));
  k9();
}
let mp4Check = () => {};// /mp4: the scene typed out as a video. What it types (mp4Scene), the open cue at the end, and the export itself with
// the renderer (src/mp4.js) stubbed: nothing is published, the line is emptied, the share done shows below the line
{
  const sc = t => { const s = cm.smMp4Scene(t); return s.els.map(e => e.k + ' ' + e.segs.map(g => g.t).join('')).join('\n') + (s.open ? '\n(open)' : ''); };
  const EN = '.e HOTEL ROOFTOP - NIGHT\n\nForty floors up.\n\n,SUYIN,\nFor the view.\n\n,REN,';
  eq2('mp4: slugline in English, an empty cue at the end is the open line', sc(EN), 'S EXT. HOTEL ROOFTOP - NIGHT\nA Forty floors up.\nC SUYIN\nD For the view.\nC REN\n(open)');
  const DE = '---\n\n→ TITELSEITE\nTitel: Die Frage\nAutor:in: \n\n→ EINSTELLUNGEN\nSprache: Deutsch\n\n---\n\n' + EN;
  eq2('mp4: AUSSEN. in a German script', sc(DE).split('\n')[0], 'S AUSSEN. HOTEL ROOFTOP - NIGHT');
  eq2('mp4: EST. in an Italian script', sc(DE.replace('Sprache: Deutsch', 'Sprache: Italiano')).split('\n')[0], 'S EST. HOTEL ROOFTOP - NIGHT');
  eq2('mp4: INNEN/AUSSEN. for .ie in German', sc(DE.replace('.e HOTEL', '.ie HOTEL')).split('\n')[0], 'S INNEN/AUSSEN. HOTEL ROOFTOP - NIGHT');
  eq2('mp4: title from the title page', cm.smMp4Scene(DE).title, 'Die Frage');
  eq2('mp4: without an empty cue at the end, no open line', sc('.i HOUSE - DAY\n\n,MARA,\nHi.'), 'S INT. HOUSE - DAY\nC MARA\nD Hi.');
  eq2('mp4: an empty cue in the middle is left out (as /fuel does)', sc('.i HOUSE - DAY\n\n,MARA,\n\nShe waits.'), 'S INT. HOUSE - DAY\nA She waits.');
  eq2('mp4: an open cue keeps its parenthetical', sc('.i HOUSE - DAY\n\n,MARA,\nHi.\n\n,TOM,\n(quietly)'), 'S INT. HOUSE - DAY\nC MARA\nD Hi.\nC TOM\nP (quietly)\n(open)');
  eq2('mp4: ,, at the end gets its name as with Reformat', sc('.i HOUSE - DAY\n\n,MARA,\nHi.\n\n,TOM,\nYes.\n\n,,'), 'S INT. HOUSE - DAY\nC MARA\nD Hi.\nC TOM\nD Yes.\nC MARA\n(open)');
  eq2('mp4: the /mp4 line itself after the open cue does not count', sc('.i HOUSE - DAY\n\n,MARA,\nHi.\n\n,TOM,\n\n/mp4'), 'S INT. HOUSE - DAY\nC MARA\nD Hi.\nC TOM\n(open)');
  eq2('mp4: /fuel still leaves the open cue out', JSON.stringify(cm.smMp4Scene('x').open), 'false');
  eq2('mp4: progress EN', cm.smMp4Say('busy', 0.42), 'Creating video … 42 %');
  // File names of all exports: never a space
  eq2('file name: The Ask -> The_Ask.mp4', cm.smFileName('The Ask', 'mp4'), 'The_Ask.mp4');
  eq2('file name: the same for /pdf, /scriptin and /fdx', ['pdf', 'scriptin', 'fdx'].map(x => cm.smFileName('The Ask', x)).join(' '), 'The_Ask.pdf The_Ask.scriptin The_Ask.fdx');
  eq2('file name: forbidden characters and several spaces become one underscore', cm.smFileName('  Act 1:  The / Ask?  ', 'pdf'), 'Act_1_The_Ask.pdf');
  eq2('file name: without a title', cm.smFileName('', 'scriptin') + ' ' + cm.smFileName(' ? ', 'scriptin'), 'script.scriptin script.scriptin');
  eq2('file name: accents and dashes stay', cm.smFileName('Die Frage – Café', 'mp4'), 'Die_Frage_–_Café.mp4');
  const got = [];
  w.SM_MP4 = { supported: () => Promise.resolve(true), render: (s, o) => { got.push([s, o]); o.progress(0.5); return Promise.resolve(new w.Blob(['x'], {type:'video/mp4'})); } };
  w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
  const clicks = []; const oc = w.HTMLAnchorElement.prototype.click; w.HTMLAnchorElement.prototype.click = function(){ clicks.push(this.download); };
  w.bubble_fn_fuel = v => clicks.push('FUEL ' + v);
  cm.setValue('Action.\n\n/mp4'); eq2('mp4: /mp4 alone is shown as a command', /sm-t-cmd/.test(cm.getLineHandle(2).textClass || ''), true);
  start('.i HOUSE - DAY\n\n,MARA,\nHi.\n\n,TOM,\n\n'); type('/mp4'); enter();
  check('/mp4 + Enter empties the line', '"" cursor 7:0');
  eq2('/mp4 + Enter: the script stays as it was, not locked', cm.getValue() + '|' + cm.smLocked(), '.i HOUSE - DAY\n\n,MARA,\nHi.\n\n,TOM,\n\n|false');
  const n = w.document.querySelector('.sm-mp4-note');
  eq2('/mp4 + Enter: the share done shows below the line', n ? n.textContent : '', 'Creating video … 0 %');
  mp4Check = () => {
    eq2('/mp4: the renderer got the scene with its open cue', got.length ? got[0][0].open + ' ' + got[0][0].els.length : '', 'true 4');
    eq2('/mp4: colours from the editor', got.length ? Object.keys(got[0][1].colors).join(',') : '', 'bg,fg,frame,inactive,blue');
    eq2('/mp4: downloaded as script.mp4 (no title), nothing sent to fuel.social', clicks.filter(c => /mp4|FUEL/.test(c)).join(' '), 'script.mp4');
    eq2('/mp4: the note is gone afterwards', w.document.querySelector('.sm-mp4-note') ? 'still there' : 'gone', 'gone');
    w.HTMLAnchorElement.prototype.click = oc;
  };
}
// /fuel: the first Enter asks, the second publishes through Bubble; yes locks the script, no gives it back
{
  const note = () => { const n = w.document.querySelector('.sm-fuel-note'); return n ? n.textContent : ''; };
  const ro = () => cm.view.state.readOnly;
  const sent = [];
  w.bubble_fn_fuel = v => sent.push(v);
  cm.smSync.ready = cb => cb('t'.repeat(32));
  const script = '.i HOUSE - DAY\n\nShe waits.\n\n/fuel MARA';
  cm.setValue(script); cm.setCursor({line:4, ch:10}); enter();
  const keys = /Mac|iPhone|iPad|iPod/i.test(w.navigator.platform || w.navigator.userAgent || '') ? 'Cmd+Option+9' : 'Ctrl+Shift+9';
  eq2('first Enter: the confirmation below the line (no title, no name)', note(), 'Press Enter again to publish this scene on fuel.social, without a title or your name, and share it with your friends and followers. After publishing, only people you invite can see it, and you can no longer edit it. By pressing Enter again, you accept the Terms of Use and acknowledge the Privacy Policy. Press any other key to cancel. To add a title and your name, open the title page (' + keys + ').');
  eq2('confirmation in German, title and name', cm.smFuelSay('both', {title:'Bottleneck', author:'Fabrizio'}, 'de'), 'Dr\u00fcck noch einmal Enter, um \u00abBottleneck\u00bb mit deinem Namen, Fabrizio, auf fuel.social zu ver\u00f6ffentlichen und mit deinen Freunden und Followern zu teilen. Danach k\u00f6nnen nur Eingeladene die Szene sehen, und du kannst sie nicht mehr bearbeiten. Mit dem erneuten Dr\u00fccken von Enter akzeptierst du die Nutzungsbedingungen und nimmst die Datenschutzerkl\u00e4rung zur Kenntnis. Dr\u00fcck eine andere Taste, um abzubrechen.');
  eq2('confirmation in Italian, title only', cm.smFuelSay('title', {title:'Bottleneck', keys:'Ctrl+Shift+9'}, 'it'), 'Premi di nuovo Invio per pubblicare la scena \u201cBottleneck\u201d su fuel.social, senza il tuo nome, e condividerla con i tuoi amici e follower. Dopo la pubblicazione, solo chi inviterai potr\u00e0 vederla e non potrai pi\u00f9 modificarla. Premendo di nuovo Invio accetti i Termini d\u2019uso e prendi atto della Privacy Policy. Premi un altro tasto per annullare. Per aggiungere il tuo nome, apri il frontespizio (Ctrl+Shift+9).');
  eq2('error when Bubble does not answer, EN', cm.smFuelSay('error', {}, 'en'), 'fuel.social couldn\u2019t be reached. Press Enter to try again.');
  eq2('error when Bubble does not answer, DE', cm.smFuelSay('error', {}, 'de'), 'fuel.social ist nicht erreichbar. Dr\u00fcck Enter, um es noch einmal zu versuchen.');
  eq2('error when Bubble does not answer, IT', cm.smFuelSay('error', {}, 'it'), 'fuel.social non \u00e8 raggiungibile. Premi Invio per riprovare.');
  eq2('fuel.social is slanted, as in About', [...w.document.querySelectorAll('.sm-fuel-note .sm-fuel-url')].map(e => e.textContent).join(','), 'fuel.social');
  const links = () => [...w.document.querySelectorAll('.sm-fuel-note a.sm-fuel-link')];
  eq2('Terms of Use and Privacy Policy are links', links().map(a => a.textContent + ' ' + a.getAttribute('href')).join(' | '), 'Terms of Use https://fuel.social/legal/terms-of-use?lang=en_us | Privacy Policy https://fuel.social/legal/privacy-policy?lang=en_us');
  eq2('the links open in a new tab and take no Tab stop', links().map(a => a.target + ' ' + a.rel + ' ' + a.tabIndex).join(' | '), '_blank noopener noreferrer -1 | _blank noopener noreferrer -1');
  {
    const md = new w.MouseEvent('mousedown', {bubbles:true, cancelable:true});
    links()[0].dispatchEvent(md);
    eq2('a press on a link keeps the focus in the editor', md.defaultPrevented, true);
    eq2('and leaves the confirmation in place', /^Press Enter again to publish/.test(note()), true);
  }
  eq2('legal pages in German and Italian', cm.smFuelLegalUrl('terms-of-use', 'de') + ' ' + cm.smFuelLegalUrl('privacy-policy', 'it'), 'https://fuel.social/legal/terms-of-use?lang=de_de https://fuel.social/legal/privacy-policy?lang=it_it');
  eq2('the error has no links', cm.smFuelSay('error', {}, 'en').indexOf('Terms'), -1);
  eq2('a title with link marks stays plain text', cm.smFuelSay('both', {title:'[[terms:x]] fuel.social', author:'A'}, 'en').indexOf('“[[terms:x]] fuel.social”') > 0, true);
  eq2('first Enter: nothing sent, text unchanged', sent.length + ' ' + (cm.getValue() === script), '0 true');
  cm.setCursor({line:2, ch:0}); eq2('moving off the line takes the confirmation away', note(), '');
  cm.setCursor({line:4, ch:10}); enter(); enter();
  eq2('second Enter: sent to Bubble', sent.length, 1);
  const pl = JSON.parse(sent[0] || '{}');
  eq2('the six values and the host code', [pl.token, pl.role, pl.scene_text, pl.language, pl.title, pl.author, pl.code].join('|'), 't'.repeat(32) + '|MARA|S INT. HOUSE - DAY\nA She waits.|en_us|||k7Qm2xVp9T');
  eq2('while publishing: read only, no confirmation', ro() + ' ' + JSON.stringify(note()), 'true ""');
  cm.replaceRange('x', {line:2, ch:0}, null, '+input'); eq2('while publishing: the text cannot change', cm.getValue(), script);
  w.smFueled('no');
  eq2('no: free again, the line stays, not locked', ro() + ' ' + (cm.getValue() === script) + ' ' + cm.smLocked(), 'false true false');
  cm.setCursor({line:4, ch:10}); enter(); eq2('after no: Enter asks again', /^Press Enter again to publish/.test(note()), true);
  enter(); eq2('and the second Enter sends again', sent.length, 2);
  w.localStorage.setItem('scriptin.capacitor.text', script);
  w.smFueled('yes');
  eq2('yes: locked, the /fuel line emptied, not read only (exports still go)', cm.smLocked() + ' ' + JSON.stringify(cm.getValue()) + ' ' + ro(), 'true ' + JSON.stringify('.i HOUSE - DAY\n\nShe waits.\n\n') + ' false');
  eq2('yes: Cmd+Z cannot go back past it', JSON.stringify(cm.historySize()), '{"undo":0,"redo":0}');
  eq2('yes: the copy in this browser is gone', w.localStorage.getItem('scriptin.capacitor.text'), null);
  cm.replaceRange('x', {line:2, ch:0}, null, '+input'); eq2('locked: typing is refused', cm.getValue(), '.i HOUSE - DAY\n\nShe waits.\n\n');
  cm.replaceRange('', {line:2, ch:0}, {line:2, ch:4}, '+delete'); eq2('locked: deleting is refused', cm.getValue(), '.i HOUSE - DAY\n\nShe waits.\n\n');
  w.smFueled('yes'); eq2('a second yes changes nothing', cm.smLocked(), true);
  // Locked: a new paragraph takes only what is on the way to /pdf, /scriptin or /fdx; the export runs, the line is emptied
  const L0 = '.i HOUSE - DAY\n\nShe waits.\n\n';
  const typ = (t, ln, ch) => cm.replaceRange(t, {line:ln, ch:ch}, null, '+input');
  typ('/', 4, 0); typ('p', 4, 1); typ('d', 4, 2); typ('f', 4, 3);
  eq2('locked: /pdf can be typed on the empty line', cm.getLine(4), '/pdf');
  typ('x', 4, 4); eq2('locked: nothing after /pdf', cm.getLine(4), '/pdf');
  cm.replaceRange('', {line:4, ch:1}, {line:4, ch:4}, '+delete'); typ('f', 4, 1); typ('u', 4, 2);
  eq2('locked: no second /fuel', cm.getLine(4), '/f');
  cm.replaceRange('', {line:4, ch:0}, {line:4, ch:2}, '+delete'); eq2('locked: deleting the command again', cm.getValue(), L0);
  typ('/', 2, 0); eq2('locked: no / in front of a line of the script', cm.getValue(), L0);
  typ('/', 1, 0); eq2('locked: no / on the empty line between two paragraphs', cm.getValue(), '.i HOUSE - DAY\n\nShe waits.\n\n');
  cm.replaceRange('', {line:2, ch:10}, {line:3, ch:0}, '+delete'); eq2('locked: an empty line of the script cannot go', cm.getValue(), L0);
  reformatAll(); eq2('locked: Reformat changes nothing', cm.getValue(), L0);
  cm.setCursor({line:2, ch:10}); enter(); [...'/scriptin'].forEach((c, k) => typ(c, 4, k));
  eq2('locked: Enter after the last line, then /scriptin', cm.getLine(4) + ' ' + cm.getLine(3) + '|', '/scriptin |');
  const made = []; const orig = w.URL.createObjectURL; w.URL.createObjectURL = b => { made.push(b); return 'blob:x'; };
  cm.setCursor({line:4, ch:9}); enter();
  eq2('locked: Enter on /scriptin exports and empties the line', made.length + ' ' + JSON.stringify(cm.getLine(4)), '1 ""');
  w.URL.createObjectURL = orig;
  eq2('locked: still locked, nothing saved locally', cm.smLocked() + ' ' + w.localStorage.getItem('scriptin.capacitor.text'), 'true null');
  eq2('locked: no Final Draft import', cm.smImportFdx('<FinalDraft/>').reason, 'readonly');
  // the title page can still be shown, and Mode changed; an export still works after that
  const k9 = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:57, key:'9', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} });
  k9(); const tl = cm.getValue().split('\n');
  eq2('locked: Cmd+Option+9 shows the title page', tl[0] + ' ' + tl.some(l => /^Mode: Day$/.test(l)), '--- true');
  const ml = tl.findIndex(l => /^Mode:/.test(l));
  cm.setCursor({line:ml, ch:2}); cm.triggerOnKeyDown({ type:'keydown', keyCode:40, key:'ArrowDown', preventDefault(){}, stopPropagation(){} });
  if (cm.getLine(ml) !== 'Mode: Night'){ cm.setCursor({line:ml - 1, ch:2}); tab(); cm.triggerOnKeyDown({ type:'keydown', keyCode:40, key:'ArrowDown', preventDefault(){}, stopPropagation(){} }); }
  eq2('locked: Mode can be changed', cm.getLine(ml), 'Mode: Night');
  const last = cm.lastLine(); typ('/', last, 0); typ('f', last, 1); typ('d', last, 2); typ('x', last, 3);
  eq2('locked: after Mode, /fdx can still be typed', cm.getLine(last), '/fdx');
  const sw = cm.getValue().split('\n').indexOf('She waits.'); typ('Z', sw, 0);
  eq2('locked: after Mode, the script still cannot change', cm.getLine(sw), 'She waits.');
}

// /mp4 finishes in promises (the renderer is stubbed): wait for those, but exit before any timer of the earlier
// downloads fires (jsdom would try to follow their links)
const ticks = n => n ? Promise.resolve().then(() => ticks(n - 1)) : Promise.resolve();
ticks(100).then(() => {
  mp4Check();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0); // jsdom keeps timers alive, so exit explicitly
});
}
