// ?example=1: the example scene from <script type="text/plain" id="smExample"> (Bubble's App Text scriptin Example)
// opens like a new script; the copy in this browser stays untouched, nothing is saved before something is typed
const harness = require('./harness');
const SCENE = '.i CAFÉ - TAG\n\nSophie setzt sich ans Fenster.\n\n,SOPHIE,\nUnauffällig genug?';
const LINK = '#' + 'a'.repeat(32) + '.' + 'b'.repeat(43);
const page = (text) => '<!doctype html><div id="box"><div id="sm-editor"></div><script type="text/plain" id="smExample">' + text + '</script></div>';
let fails = 0;
function eq(label, got, want){ const ok = got === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + JSON.stringify(got) + '   wanted ' + JSON.stringify(want))); }
const wait = ms => new Promise(r => setTimeout(r, ms));
(async function(){
  // the example opens, the draft of this browser stays, no record is asked for before typing
  {
    const created = [];
    const { w, cm } = harness({ html: page('\r\n' + SCENE.replace(/\n/g, '\r\n') + '\r\n\r\n'), url: 'https://fuel.social/version-test/scriptin?view=editor&lang=de_de&example=1',
      before: w => { w.localStorage.setItem('scriptin.capacitor.text', 'MY DRAFT'); w.bubble_fn_scriptCreate = v => created.push(v);
        if (!(w.crypto && w.crypto.subtle)) Object.defineProperty(w, 'crypto', { value: require('crypto').webcrypto, configurable: true }); } });
    await wait(100);
    eq('example=1: the editor shows the example (line ends and edges cleaned)', cm.getValue(), SCENE);
    eq('example=1: editable at once', cm.view.state.readOnly, false);
    await wait(2600);
    eq('example=1, nothing typed: no new record', created.length, 0);
    w.dispatchEvent(new w.Event('pagehide'));
    eq('example=1, leaving the page: the copy in this browser stays', w.localStorage.getItem('scriptin.capacitor.text'), 'MY DRAFT');
    cm.setCursor({ line: cm.lastLine(), ch: cm.getLine(cm.lastLine()).length });
    cm.type('!');
    await wait(2600);
    eq('example=1, typed: a new record is asked for', created.length, 1);
    w.dispatchEvent(new w.Event('pagehide'));
    eq('example=1, typed but no link yet: the copy in this browser still stays', w.localStorage.getItem('scriptin.capacitor.text'), 'MY DRAFT');
    // the address helper
    const ex = cm.smExampleText, el = { textContent: ' x\r\ny ' };
    eq('no example in the address: nothing', ex('?view=editor', '', el), '');
    eq('example=10 is not example=1', ex('?example=10', '', el), '');
    eq('example=1 among other values', ex('?view=editor&example=1&lang=de_de', '', el), 'x\ny');
    eq('the address has a script link: the script, not the example', ex('?example=1', LINK, el), '');
    eq('no element: nothing', ex('?example=1', '', null), '');
  }
  // with a script link in the address the example is ignored: the script loads
  {
    const { cm } = harness({ html: page(SCENE), url: 'https://fuel.social/version-test/scriptin?example=1' + LINK });
    await wait(100);
    eq('example=1 with a script link: empty and read only while the script loads', cm.getValue() + '|' + cm.view.state.readOnly, '|true');
  }
  // without example=1 the element is ignored: the copy in this browser opens as always
  {
    const { cm } = harness({ html: page(SCENE), url: 'https://fuel.social/version-test/scriptin?view=editor',
      before: w => w.localStorage.setItem('scriptin.capacitor.text', 'MY DRAFT') });
    await wait(100);
    eq('no example=1: the copy in this browser', cm.getValue(), 'MY DRAFT');
  }
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
