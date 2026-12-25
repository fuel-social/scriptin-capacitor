// The scriptin file: /txt exports the script as written, that .txt dropped on the page brings it back
const { w, cm } = require('./harness')();
let fails = 0;
function eq2(label, got, want){ const ok = String(got) === String(want); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + JSON.stringify(got) + '   wanted ' + JSON.stringify(want))); }
const enter = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:13, key:'Enter', preventDefault(){}, stopPropagation(){} });
// scriptin import: /txt comes back exactly as it was, dropped as a real file too
let dropCheck = async () => {};
{ const fs = require('fs'), path = require('path');
  const T = fs.readFileSync(path.join(__dirname, 'fdx', 'roundtrip.scriptin'), 'utf8').replace('Autocomplete: On\nMode: Day', 'Autocomplete: Off\nTyping: Typewriter\nMode: Night');
  const old = '---\n\n→ TITLE PAGE\nTitle: Old\nAuthor: \n\n→ SETTINGS\nPage size: A4\nLanguage: English\nAutocomplete: On\nTyping: Standard\nMode: Day\n\n---\n\n.i OLD - DAY\n\nOld script.';
  const reset = () => { cm.setValue(old); cm.clearHistory(); };
  const imp = t => { reset(); return JSON.stringify(cm.smImportTxt(t)); };
  const stays = () => cm.getValue() === old;
  eq2('scriptin import: taken', imp(T), '{"ok":true,"cut":false}');
  eq2('scriptin import: marks, notes, title page and settings unchanged', cm.getValue(), T.trim() + '\n');
  cm.execCommand('undo'); eq2('scriptin import: one Cmd+Z brings the old script back', stays(), true);
  imp(T.replace(/\n/g, '\r\n').replace(/^/, '\uFEFF')); eq2('scriptin import: Windows line ends and a byte order mark', cm.getValue(), T.trim() + '\n');
  eq2('without a title page, a mark is enough', imp('She waits.\n\n,NORA,\nHi.') + ' ' + JSON.stringify(cm.getValue()), '{"ok":true,"cut":false} ' + JSON.stringify('She waits.\n\n,NORA,\nHi.\n'));
  eq2('a title page and action only is taken', imp(T.split('\n---\n')[0] + '\n---\n\nShe waits.'), '{"ok":true,"cut":false}');
  for (const t of ['Shopping list\n\nMilk, eggs, bread', 'alksdalsdkjf\n\n,asdasdfasdfasdf-----\n\nINT. asdlfkas - DAY\n\n---\n\nand some more gibberish', '---\n\nfoo\n\n---\n\nbar'])
    eq2('another .txt is refused, the script stays', imp(t) + stays(), '{"ok":false,"reason":"format"}true');
  eq2('an empty file is refused', imp(' \n') + stays(), '{"ok":false,"reason":"format"}true');
  eq2('a file that is no text is refused', imp('.i A\u0000\uFFFD') + stays(), '{"ok":false,"reason":"format"}true');
  eq2('a long file: only the first three pages', imp('.i A - DAY\n\n' + 'Line.\n\n'.repeat(400)) + ' ' + (cm.smPages().full.length + 1), '{"ok":true,"cut":true} 3');
  dropCheck = async () => {
    const drop = async (name, text) => {
      reset();
      const e = new w.Event('drop', { bubbles:true, cancelable:true });
      e.dataTransfer = { types:['Files'], items:[{ kind:'file', type:/txt$/.test(name) ? 'text/plain' : '' }], files:[{ name, text:() => Promise.resolve(text) }] };
      w.document.body.dispatchEvent(e); await new Promise(r => setTimeout(r, 20));
      return stays() ? 'stays' : cm.getValue() === T.trim() + '\n' ? 'replaced' : 'other';
    };
    eq2('dropped files: .txt, .TXT, another .txt, .scriptin, .fountain', [await drop('a.txt', T), await drop('A.TXT', T), await drop('b.txt', 'Milk'), await drop('a.scriptin', T), await drop('a.fountain', T)].join(' '), 'replaced replaced stays stays stays');
    // the messages: a title and its details, a line each
    const msg = () => { const d = w.document.querySelector('.sm-drop'); return !d.parentNode.classList.contains('sm-dropping') ? 'none' : [d.firstChild.textContent].concat([...d.lastChild.children].map(x => x.textContent)).join(' | '); };
    const only = 'This file can\u2019t be imported | Only scriptin (.txt) or Final Draft (.fdx)', inv = 'Drop your script here to import | scriptin (.txt) or Final Draft (.fdx) | 3 pages max';
    await drop('b.txt', 'Milk'); eq2('another .txt dropped: the message', msg(), only);
    await drop('fr.fdx', fs.readFileSync(path.join(__dirname, 'fdx', 'fr.fdx'), 'utf8')); eq2('a French .fdx dropped: the message', msg(), 'This script can\u2019t be imported | Only English, German, or Italian');
    await drop('a.fountain', T); eq2('another kind of file dropped: the message', msg(), only);
    await drop('a.txt', T); eq2('a .txt from scriptin dropped: no message', msg(), 'none');
    const drag = (ev, type, n) => { const e = new w.Event(ev, { bubbles:true, cancelable:true }); e.dataTransfer = { types:['Files'], items:Array(n || 1).fill({ kind:'file', type }), files:[] }; w.document.body.dispatchEvent(e); return e.dataTransfer.dropEffect; };
    drag('dragenter', ''); eq2('unknown kind dragged: the invitation', msg() + ' ' + drag('dragover', ''), inv + ' | Replaces the current script copy'); drag('dragleave', ''); eq2('dragged out again: gone', msg(), 'none');
    drag('dragenter', 'text/plain'); eq2('a .txt dragged: the invitation', msg(), inv + ' | Replaces the current script'); drag('dragleave', 'text/plain');
    cm.setValue(''); drag('dragenter', ''); eq2('nothing in the editor: nothing is replaced', msg(), inv); drag('dragleave', ''); reset();
    drag('dragenter', 'image/png'); eq2('a picture dragged: the message', msg() + ' ' + drag('dragover', 'image/png'), only + ' none'); drag('dragleave', 'image/png'); eq2('let go: the message stays a moment', msg(), only);
    drag('dragenter', '', 2); drag('dragleave', '', 2);
    reset();
    let blob = null, name = ''; const cu = w.URL.createObjectURL, ck = w.HTMLAnchorElement.prototype.click;
    w.URL.createObjectURL = b => { blob = b; return 'blob:x'; }; w.HTMLAnchorElement.prototype.click = function(){ name = this.download; };
    const src = T.trim() + '\n\n/txt'; cm.setValue(src); cm.setCursor({ line:cm.lastLine(), ch:4 }); enter();
    w.URL.createObjectURL = cu; w.HTMLAnchorElement.prototype.click = ck;
    const got = blob ? await new Promise(r => { const fr = new w.FileReader(); fr.onload = () => r(fr.result); fr.readAsText(blob); }) : '';
    cm.smImportTxt(got);
    eq2('/txt downloads a file that comes back the same', name + ' ' + (cm.getValue() === T.trim() + '\n'), 'Learn_to_Fly.txt true');
  };
}

dropCheck().catch(e => { fails++; console.log('FAIL ' + e.stack); }).then(() => { console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); });
