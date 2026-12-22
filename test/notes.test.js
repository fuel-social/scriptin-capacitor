// The NOTES a script has been given: saved with the script in Bubble (field Notes, encrypted), sent along with the next
// @ai notes, kept in this browser while Bubble does not hand them over. Bubble is a small fake. Run with: npm test
const harness = require('./harness');
let fails = 0;
function eq(label, got, want){ const ok = got === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + JSON.stringify(got) + '   wanted ' + JSON.stringify(want))); }
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async f => { for (let i = 0; i < 1500 && !f(); i++) await wait(20); return !!f(); };
const URL0 = 'https://fuel.social/version-test/scriptin', TOKEN = 'a'.repeat(32), COPY = 'scriptin.capacitor.notes';
const { TextEncoder, TextDecoder } = require('util');
// db: the record; wired: Bubble's page takes the notes from the second item and hands them over as the fourth value
function open(db, wired, hash, store){
  const { w, cm } = harness({ url: URL0 + (hash || ''), before: w => {
    Object.defineProperty(w, 'crypto', { value: require('crypto').webcrypto, configurable: true });
    w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
    Object.keys(store || {}).forEach(k => w.localStorage.setItem(k, store[k]));
    w.bubble_fn_scriptCreate = () => setTimeout(() => w.smCreated(TOKEN), 5);
    w.bubble_fn_scriptSave = v => { const p = v.split('|'); db.raw = v; db.saves = (db.saves || 0) + 1; db.text = p[p.length - 1]; db.notes = wired ? p[1] : ''; setTimeout(() => w.smSaved('yes'), 5); };
    w.bubble_fn_scriptLoad = () => setTimeout(() => wired ? w.smLoaded('yes', db.text, 'no', db.notes) : w.smLoaded('yes', db.text, 'no'), 5);
  } });
  const copy = () => { const o = {}; for (let i = 0; i < w.localStorage.length; i++){ const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; };
  return { w, cm, copy, notes: () => cm.smSync.notes().join(' | '), saved: n => until(() => (db.saves || 0) >= n) };
}
(async () => {
for (const wired of [true, false]){
  const say = wired ? 'Bubble with Notes: ' : 'Bubble as it is today: ', db = {};
  const a = open(db, wired);
  a.cm.setValue('She waits.');
  await a.saved(1);
  eq(say + 'no NOTES yet: - between token and text', /^a{32}\|-\|v2\.[\w-]+\.[\w-]+$/.test(db.raw), true);
  a.cm.smSync.addNotes('SUBTEXT: She asks for "permission".');
  await a.saved(2);
  eq(say + 'a new NOTE is saved, encrypted', /^a{32}\|v2\.[\w-]+\.[\w-]+\|v2\.[\w-]+\.[\w-]+$/.test(db.raw) + ' ' + /permission/.test(db.raw), 'true false');
  const hash = a.w.location.hash;
  const b = open(db, wired, hash, a.copy());
  await until(() => b.cm.getValue());
  eq(say + 'the script opens again with its text and NOTES', b.cm.getValue() + ' / ' + b.notes(), 'She waits. / SUBTEXT: She asks for "permission".');
  eq(say + 'the copy in this browser ' + (wired ? 'is no longer needed' : 'stays'), (COPY + '.' + TOKEN) in b.copy(), !wired);
  const c = open(db, wired, hash);
  await until(() => c.cm.getValue());
  eq(say + 'on another device: ' + (wired ? 'the NOTES are there' : 'the text, no NOTES'), c.cm.getValue() + ' / ' + c.notes(), 'She waits. / ' + (wired ? 'SUBTEXT: She asks for "permission".' : ''));
  if (wired){
    // from a browser that kept them while Bubble did not hand them over
    const before = db.saves; db.notes = '';
    const d = open(db, true, hash, a.copy());
    await until(() => d.cm.getValue());
    await d.saved(before + 1);
    eq('NOTES only this browser has go into the database by themselves', /^v2\./.test(db.notes) + ' ' + d.notes(), 'true SUBTEXT: She asks for "permission".');
    db.notes = 'v2.broken.broken';
    const f = open(db, true, hash);
    await until(() => f.cm.getValue());
    eq('unreadable NOTES never keep a script from opening', f.cm.getValue() + ' / ' + f.notes(), 'She waits. / ');
    const g = open({}, true);
    g.cm.setValue('A first scene.'); g.cm.smSync.addNotes('One.'); g.cm.setValue('');
    eq('emptied before it had a link: the next scene starts without NOTES', g.notes(), '');
    const h = open({}, true);
    h.cm.setValue('A scene.');
    for (let i = 0; i < 12; i++) h.cm.smSync.addNotes(i + ' ' + 'x'.repeat(5000));
    eq('the oldest go first when it gets too long', h.cm.smSync.notes().map(t => t.split(' ')[0]).join(), '5,6,7,8,9,10,11');
  }
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
})();
