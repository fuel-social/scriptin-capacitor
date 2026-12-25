// The scriptin file: /scriptin exports the script as written, a .scriptin dropped on the page brings it back
const { w, cm } = require('./harness')();
let fails = 0;
function eq2(label, got, want){ const ok = String(got) === String(want); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + JSON.stringify(got) + '   wanted ' + JSON.stringify(want))); }
const enter = () => cm.triggerOnKeyDown({ type:'keydown', keyCode:13, key:'Enter', preventDefault(){}, stopPropagation(){} });
// scriptin import: /scriptin comes back exactly as it was, dropped as a real file too
let dropCheck = async () => {};
{ const fs = require('fs'), path = require('path');
  const T = fs.readFileSync(path.join(__dirname, 'fdx', 'roundtrip.scriptin'), 'utf8').replace('Autocomplete: On\nMode: Day', 'Autocomplete: Off\nTyping: Typewriter\nMode: Night');
  const old = '---\n\n→ TITLE PAGE\nTitle: Old\nAuthor: \n\n→ SETTINGS\nPage size: A4\nLanguage: English\nAutocomplete: On\nTyping: Standard\nMode: Day\n\n---\n\n.i OLD - DAY\n\nOld script.';
  const reset = () => { cm.setValue(old); cm.clearHistory(); };
  const imp = t => { reset(); return JSON.stringify(cm.smImportScriptin(t)); };
  const stays = () => cm.getValue() === old;
  eq2('scriptin import: taken', imp(T), '{"ok":true,"cut":false}');
  eq2('scriptin import: marks, notes, title page and settings unchanged', cm.getValue(), T.trim() + '\n');
  cm.execCommand('undo'); eq2('scriptin import: one Cmd+Z brings the old script back', stays(), true);
  imp(T.replace(/\n/g, '\r\n').replace(/^/, '\uFEFF')); eq2('scriptin import: Windows line ends and a byte order mark', cm.getValue(), T.trim() + '\n');
  eq2('a .scriptin with action only is taken', imp('She waits.') + ' ' + cm.getValue(), '{"ok":true,"cut":false} She waits.\n');
  eq2('an empty file is refused', imp(' \n') + stays(), '{"ok":false,"reason":"notscriptin"}true');
  eq2('a file that is no text is refused', imp('.i A\u0000\uFFFD') + stays(), '{"ok":false,"reason":"notscriptin"}true');
  eq2('a long .scriptin: only the first three pages', imp('.i A - DAY\n\n' + 'Line.\n\n'.repeat(400)) + ' ' + (cm.smPages().full.length + 1), '{"ok":true,"cut":true} 3');
  dropCheck = async () => {
    const drop = async (name, text) => {
      reset();
      const e = new w.Event('drop', { bubbles:true, cancelable:true });
      e.dataTransfer = { types:['Files'], items:[{ kind:'file', type:/txt$/.test(name) ? 'text/plain' : '' }], files:[{ name, text:() => Promise.resolve(text) }] };
      w.document.body.dispatchEvent(e); await new Promise(r => setTimeout(r, 20));
      return stays() ? 'stays' : cm.getValue() === T.trim() + '\n' ? 'replaced' : 'other';
    };
    eq2('dropped files: .scriptin, .SCRIPTIN, .txt, .fountain', [await drop('a.scriptin', T), await drop('A.SCRIPTIN', T), await drop('a.txt', T), await drop('a.fountain', T)].join(' '), 'replaced replaced stays stays');
    // a file of another kind: the message that only .scriptin and .fdx can be imported, while it is dragged and after a drop
    const msg = () => { const d = w.document.querySelector('.sm-drop'), h = d.parentNode.classList; return !h.contains('sm-dropping') ? 'none' : h.contains('sm-drop-msg') ? d.firstChild.textContent : 'invitation'; };
    const only = 'Only .scriptin and .fdx filescan be imported';
    await drop('a.fountain', T); eq2('another kind of file dropped: the message', msg(), only);
    await drop('a.scriptin', T); eq2('a .scriptin dropped: no message', msg(), 'none');
    const drag = (ev, type, n) => { const e = new w.Event(ev, { bubbles:true, cancelable:true }); e.dataTransfer = { types:['Files'], items:Array(n || 1).fill({ kind:'file', type }), files:[] }; w.document.body.dispatchEvent(e); return e.dataTransfer.dropEffect; };
    drag('dragenter', ''); eq2('unknown kind dragged: the invitation', msg() + ' ' + drag('dragover', ''), 'invitation copy'); drag('dragleave', ''); eq2('dragged out again: gone', msg(), 'none');
    drag('dragenter', 'image/png'); eq2('a picture dragged: the message', msg() + ' ' + drag('dragover', 'image/png'), only + ' none'); drag('dragleave', 'image/png'); eq2('let go: the message stays a moment', msg(), only);
    drag('dragenter', '', 2); drag('dragleave', '', 2);
    reset();
    let blob = null, name = ''; const cu = w.URL.createObjectURL, ck = w.HTMLAnchorElement.prototype.click;
    w.URL.createObjectURL = b => { blob = b; return 'blob:x'; }; w.HTMLAnchorElement.prototype.click = function(){ name = this.download; };
    const src = T.trim() + '\n\n/scriptin'; cm.setValue(src); cm.setCursor({ line:cm.lastLine(), ch:9 }); enter();
    w.URL.createObjectURL = cu; w.HTMLAnchorElement.prototype.click = ck;
    const got = blob ? await new Promise(r => { const fr = new w.FileReader(); fr.onload = () => r(fr.result); fr.readAsText(blob); }) : '';
    cm.smImportScriptin(got);
    eq2('/scriptin downloads a file that comes back the same', name + ' ' + (cm.getValue() === T.trim() + '\n'), 'Learn_to_Fly.scriptin true');
  };
}

dropCheck().catch(e => { fails++; console.log('FAIL ' + e.stack); }).then(() => { console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); });
