// @ai: completion of @, the commands Up/Down step through, Backspace taking the completion back, the magenta command,
// Enter sending the script to the relay (payload), the answer streaming into an AI paragraph with its
// label, one Cmd+Z for all of it, the notes below a command that could not be sent, and what an AI paragraph is in the
// exports (no room on the pages, a Note in /fdx). The relay is a fake fetch. Run with: npm test
const harness = require('./harness');
const { TextDecoder, TextEncoder } = require('util');
let fails = 0;
function eq(label, got, want){ const ok = got === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + JSON.stringify(got) + '   wanted ' + JSON.stringify(want))); }
const URL0 = 'https://fuel.social/version-test/scriptin';
const CODE = 'AITEST01';
const wait = ms => new Promise(r => setTimeout(r, ms));
// until the answer is in (at most 20 seconds; how long it takes depends on the machine)
const idle = async e => { for (let i = 0; i < 1000 && e.cm.smAi().busy; i++) await wait(20); };

// A fake relay: answers with status and the credits left, then the events (Anthropic's stream) in pieces
function relay(w, opts){
  const calls = [];
  w.fetch = (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    if (opts.fail) return Promise.reject(new Error('offline'));
    const enc = new TextEncoder(), chunks = (opts.events || []).map(e => enc.encode(e));
    let i = 0;
    const reader = { read(){ return wait(5).then(() => i < chunks.length ? { done:false, value:chunks[i++] } : { done:true }); }, cancel(){} };
    return Promise.resolve({ ok: (opts.status || 200) === 200, status: opts.status || 200, headers: { get: k => k === 'X-AI-Left' ? String(opts.left) : null }, body: { getReader: () => reader } });
  };
  return calls;
}
function sse(texts, stop){
  const out = texts.map(t => 'event: content_block_delta\ndata: ' + JSON.stringify({ type:'content_block_delta', index:0, delta:{ type:'text_delta', text:t } }) + '\n\n');
  out.unshift('event: content_block_delta\ndata: ' + JSON.stringify({ type:'content_block_delta', index:0, delta:{ type:'thinking_delta', thinking:'hm' } }) + '\n\n');
  out.push('event: message_delta\ndata: ' + JSON.stringify({ type:'message_delta', delta:{ stop_reason: stop || 'end_turn' } }) + '\n\n');
  // one event split over two chunks
  const last = out.pop(); out.push(last.slice(0, 20), last.slice(20));
  return out;
}
// withCode: a code Bubble said yes to last time, with 20 credits (kept in this browser, so @ai works at once)
function open(withCode){
  const { w, cm } = harness({ url: URL0, before: w => { w.TextDecoder = TextDecoder; if (withCode){ w.localStorage.setItem('scriptin.capacitor.hostCode', CODE); w.localStorage.setItem('scriptin.capacitor.hostOk', CODE); w.localStorage.setItem('scriptin.capacitor.hostReads', CODE + '|20'); } } });
  const key = (name, code, mods) => cm.triggerOnKeyDown(Object.assign({ type:'keydown', keyCode:code, key:name, preventDefault(){}, stopPropagation(){} }, mods || {}));
  const at = () => { const c = cm.getCursor(); return c.line + ':' + c.ch; };
  const note = () => { const n = w.document.querySelector('.sm-ai-note'); return n ? n.textContent : ''; };
  return { w, cm, key, at, note, enter: () => key('Enter', 13), down: () => key('ArrowDown', 40), up: () => key('ArrowUp', 38), back: () => key('Backspace', 8), undo: () => key('z', 90, { ctrlKey:true }) };
}
const SCRIPT = '.i KITCHEN – DAY\n\nShe waits.\n\n,ANNA,\nYou two work it out.';
const lines = (e, a, b) => e.cm.getValue().split('\n').slice(a, b).join('|');
const smai = (e, ln) => e.cm.getLineTokens(ln).filter(t => /smai/.test(t.type)).map(t => t.string).join();

(async () => {
// ---- typing @: a command stands alone in a paragraph of its own ----
{
  const e = open(true);
  e.cm.setValue(SCRIPT); e.cm.setCursor({ line:5, ch:20 }); e.cm.type('@');
  eq('@ at the end of a line of dialogue stays an @', e.cm.getLine(5), 'You two work it out.@');
  e.cm.setValue(SCRIPT + '\n@ai notes');
  eq('a command right below a line (no new paragraph) is no command', smai(e, 6), '');

  e.cm.setValue(SCRIPT + '\n\n'); e.cm.setCursor({ line:7, ch:0 }); e.cm.type('@');
  eq('@ at the start of an empty paragraph completes to @AI NOTES', e.cm.getLine(7) + ' ' + e.at(), '@AI NOTES 7:9');
  eq('the command is marked (cm-smai, blue)', smai(e, 7), '@AI NOTES');
  e.down(); eq('Down: @AI PROOF', e.cm.getLine(7), '@AI PROOF');
  e.down(); eq('Down: back to @AI NOTES', e.cm.getLine(7), '@AI NOTES');
  e.up(); eq('Up: @AI PROOF', e.cm.getLine(7) + ' ' + e.at(), '@AI PROOF 7:9');
  e.back(); eq('Backspace right after: a plain @', e.cm.getLine(7) + ' ' + e.at(), '@ 7:1');
  eq('a plain @ is no command', smai(e, 7), '');
  e.cm.setValue('.i KITCHEN – DAY\n\n\n\nShe waits.'); e.cm.setCursor({ line:2, ch:0 }); e.cm.type('@');
  eq('the same in the middle of a script, below a slugline', e.cm.getLine(2), '@AI NOTES');
  e.cm.setValue(SCRIPT + '\n\n@ai notes\n\n@Ai Proof'); eq('typed in any case: a command too', smai(e, 7) + ' ' + smai(e, 9), '@ai notes @Ai Proof');
  e.cm.setValue(SCRIPT + '\n\n@ai versions\n\n@ai versions ↑\n\n@ai notes ↑\n\n@ai proof ↑');
  eq('versions and the arrows are no commands any more', [7, 9, 11, 13].map(i => smai(e, i)).join(''), '');
  eq('but such a line left in a script is still never printed', JSON.stringify(e.cm.smPdfLayout().pages), (e.cm.setValue(SCRIPT), JSON.stringify(e.cm.smPdfLayout().pages)));
  e.cm.setValue('She waits. @ai rewrite\n\n@ai rewrite');
  eq('anything else after @ai is plain text', smai(e, 0) + smai(e, 2), '');
}

// ---- an empty script: no command, nothing is sent (the same rule as /txt and /fdx) ----
{
  const PRE = '---\nTitle: Foo\n---\n\n';
  for (const [name, text] of [['an empty script', ''], ['only a title page', PRE], ['only a section mark', PRE + '===\n\n']]){
    const e = open(true), calls = relay(e.w, { left:19, events:sse(['ok']) });
    e.cm.setValue(text); const n = e.cm.lineCount() - 1;
    e.cm.setCursor({ line:n, ch:0 }); e.cm.type('@');
    eq(name + ': @ stays an @', e.cm.getLine(n), '@');
    for (const c of ['@AI NOTES', '@AI PROOF']){
      e.cm.setValue(text + c); e.cm.setCursor({ line:n, ch:9 });
      eq(name + ': ' + c + ' is not blue', smai(e, n), '');
      e.enter(); await idle(e);
      eq(name + ': Enter on ' + c + ' sends nothing', calls.length, 0);
    }
  }
  const e = open(true);
  e.cm.setValue('\n\n@AI NOTES'); e.cm.setCursor({ line:0, ch:0 }); e.cm.type('Hi');
  eq('the first text makes the command one', smai(e, 2), '@AI NOTES');
  e.cm.setValue('// a note\n\n@AI NOTES'); eq('a note is text, as for /txt', smai(e, 2), '@AI NOTES');
}

// ---- without credits (no code, a refused code, none left) @ is a plain character ----
{
  const e = open(false);
  const calls = relay(e.w, { left: 5, events: sse(['x']) });
  e.cm.setValue(SCRIPT + '\n\n'); e.cm.setCursor({ line:7, ch:0 }); e.cm.type('@');
  eq('no code: @ at the start of an empty paragraph stays an @', e.cm.getLine(7), '@');
  e.cm.setValue(SCRIPT + '\n\n@ai notes'); e.cm.setCursor({ line:7, ch:9 });
  eq('no code: a typed-out command is plain text, not blue', smai(e, 7), '');
  e.enter();
  eq('no code: Enter does what it does after any line (a new paragraph), nothing sent, no note', calls.length + ' ' + JSON.stringify(e.cm.getValue().split('\n').slice(7)) + ' ' + JSON.stringify(e.note()), '0 ["@ai notes","",""] ""');
  const f = open(true);
  f.cm.setValue(SCRIPT + '\n\n@ai notes'); 
  eq('with credits: blue', smai(f, 7), '@ai notes');
  f.w.smHostCode('yes', '0');
  eq('Bubble says 0 credits: plain at once', smai(f, 7), '');
  f.cm.setValue(SCRIPT + '\n\n'); f.cm.setCursor({ line:7, ch:0 }); f.cm.type('@');
  eq('and @ stays an @', f.cm.getLine(7), '@');
  f.w.smHostCode('yes', '');
  f.cm.setValue(SCRIPT + '\n\n@ai notes');
  eq('an empty AI_Reads field: no credits, plain', smai(f, 7), '');
  f.w.smHostCode('yes', '5');
  eq('credits again: blue at once', smai(f, 7), '@ai notes');
  f.w.smHostCode('no');
  eq('Bubble refuses the code: plain', smai(f, 7), '');
}

// ---- Enter with a code: sent, streamed, labelled ----
{
  const e = open(true);
  const calls = relay(e.w, { left: 17, events: sse(['The line ', 'does its job.\n\n', 'Anna leaves.']) });
  const OLD = '/AI VERSIONS · ↑ ANNA · 5 credits left/\n–\nRight.\n–\n(quietly)\nMaybe.';
  e.cm.setValue(SCRIPT + '\n\n// Anna is tired.\n\n@ai notes'); e.cm.setCursor({ line:9, ch:9 }); e.enter();
  const b = calls[0] && calls[0].body;
  eq('one request to the relay', calls.length + ' ' + (calls[0] && calls[0].url), '1 https://ai.fuel.social/');
  eq('with env, code, device, command and scope', [b.env, b.code, /^[a-f0-9]{32}$/.test(b.device), b.command, b.scope].join(' '), 'test AITEST01 true notes script');
  eq('the whole script with the writer\'s own notes, no marks, the command taken out', b.script, SCRIPT + '\n\n// Anna is tired.\n\n');
  eq('no NOTES given before', JSON.stringify(b.said), '[]');
  eq('at once: the command becomes the AI paragraph', e.cm.getValue(), SCRIPT + '\n\n// Anna is tired.\n\n/AI NOTES/');
  eq('the cursor goes to the end of the paragraph above', e.at(), '7:17');
  eq('the label alone waits (dots building up)', e.cm.lineClass(9, 'text'), 'sm-t-act sm-t-note sm-t-ai sm-ai-wait');
  eq('busy while it answers', e.cm.smAi().busy, true);
  await idle(e);
  eq('the answer streamed in below an en dash, credits left in the label', lines(e, 9), '/AI NOTES · 17 credits left/|–|The line does its job.|Anna leaves.');
  eq('as wide as action, no longer waiting', [9, 10, 11].map(i => e.cm.lineClass(i, 'text')).join(' / '), 'sm-t-act sm-t-note sm-t-ai / sm-t-act sm-t-note sm-t-ai / sm-t-act sm-t-note sm-t-ai');
  eq('an AI paragraph takes no room on the pages', JSON.stringify(e.cm.smPdfLayout().pages.map(p => p.length)), '[4]');
  eq('/fdx: a Note that says which command wrote it', /<Paragraph Type="Note"[^>]*>\s*<Text>AI NOTES: The line does its job. Anna leaves.<\/Text>/.test(e.cm.smFdx()), true);
  e.undo();
  eq('one Cmd+Z takes the answer back and brings the command back', e.cm.getValue(), SCRIPT + '\n\n// Anna is tired.\n\n@ai notes');
  eq('a command paragraph is never printed', JSON.stringify(e.cm.smPdfLayout().pages.map(p => p.length)), '[4]');
  e.cm.setCursor({ line:9, ch:9 }); e.enter(); await idle(e);
  eq('taken back, but remembered: the next request says what was said', JSON.stringify(calls[1].body.said), JSON.stringify(['The line does its job.\nAnna leaves.']));
  e.cm.setValue(SCRIPT + '\n\n@ai proof'); e.cm.setCursor({ line:7, ch:9 }); e.enter(); await idle(e);
  eq('proof gets no earlier NOTES, and is not one', ('said' in calls[2].body) + ' ' + e.cm.smSync.notes().length, 'false 2');

  // answers of the earlier commands stay what they were
  e.cm.setValue(SCRIPT + '\n\n' + OLD);
  eq('an earlier VERSIONS answer: still a note, as wide as dialogue', [7, 9, 11].map(i => e.cm.lineClass(i, 'text')).join(' / '), 'sm-t-act sm-t-note sm-t-ai / sm-t-dlg sm-t-note sm-t-ai / sm-t-par sm-t-note sm-t-ai');
  eq('still not printed, a Note in /fdx', JSON.stringify(e.cm.smPdfLayout().pages.map(p => p.length)) + ' ' + /<Text>AI VERSIONS: /.test(e.cm.smFdx()), '[4] true');
}

// ---- the ↵ in the left margin beside a command Enter runs ----
{
  const e = open(true), marks = () => { const c = e.cm.smClasses(); return e.w.document.querySelectorAll('.sm-cmdmark').length + ' ' + c.cmdInc + ' ' + (c.cmdInc === c.cmdFull); };
  e.cm.setValue(SCRIPT + '\n\n'); e.cm.setCursor({ line:7, ch:0 }); e.cm.type('@');
  eq('@ completed: ↵ beside it', marks(), '1 [{"line":7,"ch":0}] true');
  e.down(); eq('@AI PROOF too', marks(), '1 [{"line":7,"ch":0}] true');
  e.back(); eq('a plain @: none', marks(), '0 [] true');
  e.cm.setValue(SCRIPT + '\n\n@AI NOTES'); e.w.smHostCode('yes', '0');
  eq('no credits left: none, at once', marks(), '0 [] true');
  e.w.smHostCode('yes', '4'); eq('credits again: back', marks(), '1 [{"line":7,"ch":0}] true');
  relay(e.w, { left: 3, events: sse(['VOICE: Fine.']) }); e.cm.setCursor({ line:7, ch:9 }); e.enter(); await idle(e);
  eq('the answer has none', marks(), '0 [] true');
}

// ---- the chapters of NOTES: an en dash between them ----
{
  const e = open(true);
  const run = async (ev, pre) => { relay(e.w, { left: 5, events: sse(ev) }); e.cm.setValue((pre || '') + SCRIPT + '\n\n@ai notes'); const n = e.cm.lastLine(); e.cm.setCursor({ line:n, ch:9 }); e.enter(); await idle(e); return lines(e, n + 1); };
  eq('each chapter on its own', await run(['SUBTEXT: She asks for per', 'mission.\n\nCHARACTERS: Anna wants out.\nHer father knows.\n\nREADY FOR FUEL.SOCIAL: Not yet.']), '–|SUBTEXT: She asks for permission.|–|CHARACTERS: Anna wants out.|Her father knows.|–|READY FOR FUEL.SOCIAL: Not yet.');
  eq('marks, dashes between them and a name on a line of its own', await run(['**SUBTEXT:** One.\n–\n**VOICE**: Two.\n---\nECHOES:\nThree.']), '–|SUBTEXT: One.|–|VOICE: Two.|–|ECHOES: Three.');
  eq('a quoted cue is no chapter', await run(['VOICE: Two lines clash.\nANNA: You two work it out.']), '–|VOICE: Two lines clash.|ANNA: You two work it out.');
  eq('German and Italian', await run(['FIGUREN: Eins.\nANKLÄNGE: Zwei.\nBEREIT FÜR FUEL.SOCIAL: Ja.\nTENSIONE: Tre.\nPRONTA PER FUEL.SOCIAL: Sì.']), '–|FIGUREN: Eins.|–|ANKLÄNGE: Zwei.|–|BEREIT FÜR FUEL.SOCIAL: Ja.|–|TENSIONE: Tre.|–|PRONTA PER FUEL.SOCIAL: Sì.');
}

// ---- the whole script: @ai proof and @ai notes, anywhere ----
{
  const e = open(true);
  const calls = relay(e.w, { left: 3, events: sse(['Julia wants seven kilos, Anna says six. That is deliberate, but the hospitals call comes too early. It is cut off here']).slice(0, -2).concat([ 'event: message_delta\ndata: ' + JSON.stringify({ type:'message_delta', delta:{ stop_reason:'max_tokens' } }) + '\n\n' ]) });
  e.cm.setValue(SCRIPT + '\n\n@ai proof'); e.cm.setCursor({ line:7, ch:9 }); e.enter();
  eq('proof: the whole script, no TARGET, the command line taken out', calls[0].body.scope + ' ' + calls[0].body.script.indexOf('TARGET') + ' ' + JSON.stringify(calls[0].body.script.slice(-6)), 'script -1 "out.\\n\\n"');
  eq('the label stands where the command stood', e.cm.getLine(7), '/AI PROOF/');
  await idle(e);
  eq('cut off at the length limit: the unfinished last sentence goes', lines(e, 7), '/AI PROOF · 3 credits left/|–|Julia wants seven kilos, Anna says six. That is deliberate, but the hospitals call comes too early.');
  relay(e.w, { left: 6, events: sse(['1. "hear it form me" should read "from me".\n2. "Mirrens" does not match "Mirrans"', '; pick one.\n\n3. Anna says six kilos, Julia seven.']) });
  e.cm.setValue(SCRIPT + '\n\n@ai proof'); e.cm.setCursor({ line:7, ch:9 }); e.enter();
  await idle(e);
  eq('proof: each finding on its own, an en dash between them', lines(e, 7), '/AI PROOF · 6 credits left/|–|"hear it form me" should read "from me".|–|"Mirrens" does not match "Mirrans"; pick one.|–|Anna says six kilos, Julia seven.');
  relay(e.w, { left: 1, events: sse(['One more.']) });
  e.cm.setValue(SCRIPT + '\n\n@ai proof'); e.cm.setCursor({ line:7, ch:9 }); e.enter();
  await idle(e);
  eq('one credit left: credit, not credits', e.cm.getLine(7), '/AI PROOF · 1 credit left/');
  e.cm.setValue('@ai notes\n\n' + SCRIPT); e.cm.setCursor({ line:0, ch:9 });
  relay(e.w, { left: 2, events: sse(['A story about seven kilos.']) }); e.enter();
  await idle(e);
  eq('@ai notes at the top: notes on the whole script', lines(e, 0, 3), '/AI NOTES · 2 credits left/|–|A story about seven kilos.');
  const c2 = relay(e.w, { left: 2, events: sse(['A story about seven kilos.']) });
  e.cm.setValue(SCRIPT + '\n\n@ai notes'); e.cm.setCursor({ line:7, ch:9 }); e.enter();
  await idle(e);
  eq('@ai notes at the end, below dialogue: still the whole script', lines(e, 7, 8) + ' ' + c2[0].body.scope + ' ' + c2[0].body.script.indexOf('TARGET'), '/AI NOTES · 2 credits left/ script -1');
  relay(e.w, { left: 2, events: sse(['Gut.']) });
  const cmdAt = () => e.cm.getValue().split('\n').findIndex(l => /^@ai /.test(l)), label = () => e.cm.getValue().split('\n').find(l => /^\/AI /.test(l));
  e.cm.setValue('---\nTitle: Test\nLanguage: Deutsch\n---\n\nSie wartet.\n\n@ai notes'); e.cm.setCursor({ line:cmdAt(), ch:9 }); e.enter();
  await idle(e);
  eq('a German script: the label in German after the command', label(), '/AI NOTES · noch 2 Credits/');
  relay(e.w, { left: 1, events: sse(['Bene.']) });
  e.cm.setValue('---\nTitle: Test\nLanguage: Italiano\n---\n\n@ai notes\n\nAspetta.'); e.cm.setCursor({ line:cmdAt(), ch:9 }); e.enter();
  await idle(e);
  eq('an Italian script, notes on the whole script', label(), '/AI NOTES · ancora 1 credito/');
}

// ---- ↑ in the margin beside each proof finding whose quoted words are in the script: a press selects them there ----
{
  const e = open(false);
  const T = '// BACKGROUND: the Mirrans trade algae.\n\n.i ROOM – DAY\n\nAnna puts the Mirrens\' note down.\n\n,ANNA,\nBetter they hear it form me.\n\n/AI PROOF · 8 credits left/\n–\n"Better they hear it form me." should read "from me."\n–\n"the Mirrens\' note" doesn\'t match "Mirrans"; pick one.\n–\n"a line that is not there" is odd.';
  e.cm.setValue(T); e.cm.setCursor({ line:0, ch:0 }); e.cm.refresh();
  const marks = () => [...e.w.document.querySelectorAll('.sm-ai-jump')];
  eq('↑ beside the two findings whose words are in the script, not the third, not the dashes', marks().length + ' ' + marks().map(m => m.textContent).join(), '2 ↑,↑');
  eq('it is no text', e.cm.getValue() === T, true);
  marks()[0].dispatchEvent(new e.w.MouseEvent('mousedown', { bubbles:true, cancelable:true }));
  const sel = e.cm.listSelections()[0];
  eq('a press selects the quoted words in the script', e.cm.getRange(sel.anchor, sel.head) + ' @' + sel.anchor.line, 'Better they hear it form me. @7');
  e.cm.smAiJump(13);
  const sel2 = e.cm.listSelections()[0];
  eq('the second one: the action line, not the AI paragraph', e.cm.getRange(sel2.anchor, sel2.head) + ' @' + sel2.anchor.line, "the Mirrens' note @4");
  e.cm.replaceRange('from', { line:7, ch:20 }, { line:7, ch:24 });
  e.cm.setCursor({ line:0, ch:0 }); e.cm.refresh();
  e.cm.smView();
  eq('corrected: that ↑ is gone', marks().length, 1);
  e.cm.setCursor({ line:0, ch:0 }); e.cm.replaceRange('\n\n', { line:0, ch:0 }); e.cm.smView();
  marks()[0].dispatchEvent(new e.w.MouseEvent('mousedown', { bubbles:true, cancelable:true }));
  const sel3 = e.cm.listSelections()[0];
  eq('lines added above: the ↑ still leads to its words', e.cm.getRange(sel3.anchor, sel3.head) + ' @' + sel3.anchor.line, "the Mirrens' note @6");
  e.cm.triggerOnKeyDown({ type:'keydown', keyCode:54, key:'6', ctrlKey:true, shiftKey:true, preventDefault(){}, stopPropagation(){} }); e.cm.smView();
  eq('notes hidden: no ↑', marks().length, 0);
}

// ---- the script's language goes along; ↑ never leads into the title page ----
{
  const e = open(true), calls = relay(e.w, { left: 5, events: sse(['«Kiosk» Zwei Schreibweisen.\n«Titel:» fehlt.']) });
  const PRE = l => '---\n\n→ TITELSEITE\nTitel: Kiosk\nAutor:in: \n\n→ EINSTELLUNGEN\nSprache: ' + l + '\n\n---\n\n';
  for (const [l, cmd, want] of [['Deutsch', '@AI PROOF', 'de'], ['Italiano', '@AI NOTES', 'it'], ['English', '@AI PROOF', 'en'], ['', '@AI NOTES', undefined]]){
    e.cm.setValue((l ? PRE(l) : '') + SCRIPT + '\n\n' + cmd); e.cm.setCursor({ line:e.cm.lastLine(), ch:9 }); e.enter(); await idle(e);
    eq('Language ' + (l || 'not set') + ', ' + cmd, calls[calls.length - 1].body.language, want);
  }
  e.cm.setValue(PRE('Deutsch') + 'Der Kiosk ist zu.\n\n/AI PROOF · 5 credits left/\n–\n«Kiosk» Zwei Schreibweisen.\n–\n«Titel:» fehlt.');
  e.cm.setCursor({ line:12, ch:0 }); e.cm.refresh();
  const at = e.cm.getValue().split('\n').findIndex(x => x.indexOf('«Kiosk»') === 0);
  eq('words only in the title page: no ↑', e.w.document.querySelectorAll('.sm-ai-jump').length, 1);
  e.cm.smAiJump(at);
  const sel = e.cm.listSelections()[0];
  eq('the same word in both: the one in the scene', e.cm.getLine(sel.anchor.line), 'Der Kiosk ist zu.');
}

// ---- credits used up elsewhere in the meantime: the AI paragraph says so; relay not reached: the command comes back with a note ----
{
  const e = open(true);
  relay(e.w, { status: 402 });
  e.cm.setValue(SCRIPT + '\n\n@ai notes'); e.cm.setCursor({ line:7, ch:9 }); e.enter();
  await idle(e);
  eq('none left: the AI paragraph stays, its label says so', e.cm.getValue(), SCRIPT + '\n\n/AI NOTES · no credits left/');
  eq('none left: blue like every AI paragraph, waiting for nothing (no dots), no note below', e.cm.lineClass(7, 'text') + ' | ' + e.note(), 'sm-t-act sm-t-note sm-t-ai | ');
  e.undo();
  eq('Cmd+Z: the command is back', e.cm.getLine(7), '@ai notes');
  e.cm.setValue('---\n\n→ TITLE PAGE\nTitle: A\n\n→ SETTINGS\nLanguage: Deutsch\n\n---\n\nSie wartet.\n\n/AI NOTES · DREHBUCH · keine Credits mehr/\n\n/AI NOTES · SCENEGGIATURA · crediti esauriti/');
  eq('German and Italian: no dots either', [12, 14].map(i => /sm-ai-wait/.test(e.cm.lineClass(i, 'text'))).join(), 'false,false');
  e.cm.setValue(SCRIPT + '\n\n@ai notes');
  eq('none left: from now on plain text, @ is no command any more', smai(e, 7), '');
  e.w.smHostCode('yes', '3');
  relay(e.w, { fail: true }); e.w.console.error = () => {};
  e.cm.setCursor({ line:7, ch:9 }); e.enter();
  await idle(e);
  eq('not reached: the command is back, the note says Enter tries again', e.cm.getLine(7) + ' | ' + e.note(), '@AI NOTES | The AI couldn’t be reached. Press Enter to try again.');
  eq('not busy afterwards', e.cm.smAi().busy, false);
}

// ---- an AI paragraph is a note: no 400 character limit ----
{
  const e = open(false);
  const long = '/AI NOTES · 9 credits left/\n–\n' + 'word '.repeat(150).trim();
  e.cm.setValue(SCRIPT + '\n\n' + long);
  eq('longer than a note may be, and kept', e.cm.getLine(9).length > 400, true);
  e.cm.setCursor({ line:9, ch:e.cm.getLine(9).length }); e.cm.type(' more');
  eq('and it can still be typed into', /more$/.test(e.cm.getLine(9)), true);
}

console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
})();
