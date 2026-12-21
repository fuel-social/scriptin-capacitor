// @ai: completion of @, the commands Up/Down step through, Backspace taking the completion back, the magenta command,
// Enter sending the script to the relay (payload, TARGET marks), the answer streaming into an AI paragraph with its
// label, one Cmd+Z for all of it, the notes below a command that could not be sent, and what an AI paragraph is in the
// exports (no room on the pages, a Note in /fdx). The relay is a fake fetch. Run with: npm test
const harness = require('./harness');
const { TextDecoder, TextEncoder } = require('util');
let fails = 0;
function eq(label, got, want){ const ok = got === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + JSON.stringify(got) + '   wanted ' + JSON.stringify(want))); }
const URL0 = 'https://fuel.social/version-test/scriptin';
const CODE = 'AITEST01';
const wait = ms => new Promise(r => setTimeout(r, ms));

// A fake relay: answers with status and the reads left, then the events (Anthropic's stream) in pieces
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
function open(withCode){
  const { w, cm } = harness({ url: URL0, before: w => { w.TextDecoder = TextDecoder; if (withCode) w.localStorage.setItem('scriptin.capacitor.hostCode', CODE); } });
  const key = (name, code, mods) => cm.triggerOnKeyDown(Object.assign({ type:'keydown', keyCode:code, key:name, preventDefault(){}, stopPropagation(){} }, mods || {}));
  const at = () => { const c = cm.getCursor(); return c.line + ':' + c.ch; };
  const note = () => { const n = w.document.querySelector('.sm-ai-note'); return n ? n.textContent : ''; };
  return { w, cm, key, at, note, enter: () => key('Enter', 13), down: () => key('ArrowDown', 40), up: () => key('ArrowUp', 38), back: () => key('Backspace', 8), undo: () => key('z', 90, { ctrlKey:true }) };
}
const SCRIPT = '.i KITCHEN – DAY\n\nShe waits.\n\n,ANNA,\nYou two work it out.';

(async () => {
// ---- typing @ ----
{
  const e = open(false);
  e.cm.setValue(SCRIPT); e.cm.setCursor({ line:2, ch:10 });
  e.cm.type('@');
  eq('@ after a period at the end of an action paragraph completes to @ai notes', e.cm.getLine(2) + ' ' + e.at(), 'She waits.@ai notes 2:19');
  eq('the command is magenta (cm-smai)', e.cm.getLineTokens(2).filter(t => /smai/.test(t.type)).map(t => t.string).join(), '@ai notes');
  e.down();
  eq('Down: @ai versions', e.cm.getLine(2) + ' ' + e.at(), 'She waits.@ai versions 2:22');
  e.down();
  eq('Down again: back to @ai notes (only these two at the end of a paragraph)', e.cm.getLine(2), 'She waits.@ai notes');
  e.up();
  eq('Up: @ai versions', e.cm.getLine(2), 'She waits.@ai versions');
  e.back();
  eq('Backspace right after: a plain @', e.cm.getLine(2) + ' ' + e.at(), 'She waits.@ 2:11');
  eq('a plain @ is no command', e.cm.getLineTokens(2).filter(t => /smai/.test(t.type)).length, 0);
  e.back();
  eq('the next Backspace deletes it as usual', e.cm.getLine(2), 'She waits.');

  e.cm.setValue('She calls anna'); e.cm.setCursor({ line:0, ch:14 }); e.cm.type('@');
  eq('anna@ stays as typed (an e-mail address)', e.cm.getLine(0), 'She calls anna@');

  e.cm.setValue('She waits.\nThen she goes.'); e.cm.setCursor({ line:0, ch:10 }); e.cm.type('@');
  eq('not at the end of its paragraph: no completion', e.cm.getLine(0), 'She waits.@\nThen she goes.'.split('\n')[0]);

  e.cm.setValue(SCRIPT); e.cm.setCursor({ line:5, ch:20 }); e.cm.type('@');
  eq('at the end of dialogue too', e.cm.getLine(5), 'You two work it out.@ai notes');

  e.cm.setValue(SCRIPT); e.cm.setCursor({ line:0, ch:16 }); e.cm.type(' @');
  eq('not on a slugline', e.cm.getLine(0), '.i KITCHEN – DAY @');

  e.cm.setValue(SCRIPT + '\n\n'); e.cm.setCursor({ line:7, ch:0 }); e.cm.type('@');
  eq('alone at the start of an empty paragraph: @ai notes', e.cm.getLine(7), '@ai notes');
  e.down();
  eq('Down there: @ai proof (notes and proof alone)', e.cm.getLine(7), '@ai proof');
  eq('@ai proof alone is magenta', e.cm.getLineTokens(7).map(t => t.type).join(), 'smai');

  e.cm.setValue('She waits. @ai proof');
  eq('@ai proof at the end of a paragraph is plain text', e.cm.getLineTokens(0).filter(t => /smai/.test(t.type)).length, 0);
  e.cm.setValue('She waits. @ai rewrite');
  eq('anything else after @ai is plain text', e.cm.getLineTokens(0).filter(t => /smai/.test(t.type)).length, 0);
}

// ---- Enter without a host code: nothing is sent, a note says why ----
{
  const e = open(false);
  const calls = relay(e.w, { left: 5, events: sse(['x']) });
  e.cm.setValue(SCRIPT); e.cm.setCursor({ line:2, ch:10 }); e.cm.type('@'); e.enter();
  eq('no code: nothing sent, the command stays', calls.length + ' ' + e.cm.getLine(2), '0 She waits.@ai notes');
  eq('no code: the note below says how to get one', e.note(), 'To use @ai you need an access link with reads. Ask for one at info@fuel.social.');
  e.cm.setCursor({ line:0, ch:0 });
  eq('leaving the line takes the note away', e.note(), '');
}

// ---- Enter with a code: sent, streamed, labelled ----
{
  const e = open(true);
  const calls = relay(e.w, { left: 17, events: sse(['The line ', 'does its job.\n\n', 'Anna leaves.']) });
  e.cm.setValue(SCRIPT + '\n\n// Anna is tired.'); e.cm.setCursor({ line:5, ch:20 }); e.cm.type('@'); e.enter();
  const b = calls[0] && calls[0].body;
  eq('one request to the relay', calls.length + ' ' + (calls[0] && calls[0].url), '1 https://ai.fuel.social/');
  eq('with env, code, device, command and scope', [b.env, b.code, /^[a-f0-9]{32}$/.test(b.device), b.command, b.scope].join(' '), 'test AITEST01 true notes paragraph');
  eq('the whole script, the paragraph between TARGET marks, the command taken out', b.script, '.i KITCHEN – DAY\n\nShe waits.\n\n<<TARGET>>,ANNA,\nYou two work it out.<</TARGET>>\n\n// Anna is tired.');
  eq('at once: the command gone, the AI paragraph below the note that belongs to the paragraph', e.cm.getValue(), SCRIPT + '\n\n// Anna is tired.\n\n/AI NOTES/');
  eq('the cursor stays at the end of the paragraph', e.at(), '5:20');
  eq('the label alone waits (pulsing ellipsis), magenta', e.cm.lineClass(9, 'text'), 'sm-t-act sm-t-note sm-t-ai sm-ai-wait');
  eq('busy while it answers', e.cm.smAi().busy, true);
  await wait(200);
  eq('the answer streamed in, one paragraph, reads left in the label', e.cm.getLine(9) + '|' + e.cm.getLine(10), '/AI NOTES · 17 left/ The line does its job.|Anna leaves.');
  eq('the answer is magenta, no longer waiting', e.cm.lineClass(9, 'text') + ' / ' + e.cm.lineClass(10, 'text'), 'sm-t-act sm-t-note sm-t-ai / sm-t-act sm-t-note sm-t-ai');
  eq('done', e.cm.smAi().busy, false);
  eq('an AI paragraph takes no room on the pages', JSON.stringify(e.cm.smPdfLayout().pages.map(p => p.length)), '[4]');
  eq('/fdx: a Note that says which command wrote it', /<Paragraph Type="Note"[^>]*>\s*<Text>AI NOTES: The line does its job. Anna leaves.<\/Text>/.test(e.cm.smFdx()), true);
  e.undo();
  eq('one Cmd+Z takes the answer back and brings the command back', e.cm.getValue(), SCRIPT.replace('out.', 'out.@ai notes') + '\n\n// Anna is tired.');

  // a second answer on the same paragraph goes below the first
  e.cm.setValue(SCRIPT + '\n\n/ai notes · 16 left/ First answer.'); e.cm.setCursor({ line:5, ch:20 }); e.cm.type('@'); e.down(); e.enter();
  await wait(200);
  eq('versions: below the earlier AI paragraph, the versions on a line of their own', e.cm.getValue().split('\n').slice(7).join('|'), '/ai notes · 16 left/ First answer.||/AI VERSIONS · 17 left/|The line does its job.|Anna leaves.');
  eq('the label alone on its line is not waiting any more', e.cm.lineClass(9, 'text'), 'sm-t-act sm-t-note sm-t-ai');
  eq('/fdx: AI VERSIONS:', /<Text>AI VERSIONS: The line does its job. Anna leaves.<\/Text>/.test(e.cm.smFdx()), true);
  eq('sent as versions', calls[1].body.command + ' ' + calls[1].body.scope, 'versions paragraph');
}

// ---- versions: one below the other, an en dash between them; as wide as dialogue after dialogue ----
{
  const e = open(true);
  relay(e.w, { left: 5, events: sse(['1. Right. So do we make people with burns wait while you run a trial?\n', '2. Right. Seven kilos.', ' Tell me what they buy us.\n3', '. So. Who waits?']) });
  e.cm.setValue(SCRIPT); e.cm.setCursor({ line:5, ch:20 }); e.cm.type('@'); e.down(); e.enter();
  await wait(250);
  eq('numbers become an en dash on a line of its own between the versions', e.cm.getValue().split('\n').slice(7).join('|'), '/AI VERSIONS · 5 left/|Right. So do we make people with burns wait while you run a trial?|–|Right. Seven kilos. Tell me what they buy us.|–|So. Who waits?');
  eq('after dialogue: the versions are as wide as dialogue, the label as wide as action', [7, 8, 9].map(i => e.cm.lineClass(i, 'text')).join(' / '), 'sm-t-act sm-t-note sm-t-ai / sm-t-dlg sm-t-note sm-t-ai / sm-t-dlg sm-t-note sm-t-ai');
  const c = e.cm.smClasses();
  eq('the classes after the change are those of a full pass', JSON.stringify(c.inc) === JSON.stringify(c.full), true);

  relay(e.w, { left: 4, events: sse(['-\nShe waits for it.\n-\nShe waits.\n-\nNothing.']) });
  e.cm.setValue(SCRIPT); e.cm.setCursor({ line:2, ch:10 }); e.cm.type('@'); e.down(); e.enter();
  await wait(250);
  eq('dashes on their own lines become one en dash between the versions', e.cm.getValue().split('\n').slice(4, 10).join('|'), '/AI VERSIONS · 4 left/|She waits for it.|–|She waits.|–|Nothing.');
  eq('after action: as wide as action', e.cm.lineClass(5, 'text'), 'sm-t-act sm-t-note sm-t-ai');
  e.cm.setValue('.i ROOM – DAY\n\n,ANNA,\nNo.\n\n// mine\n\n/AI VERSIONS · 3 left/\nYes.\n–\n(quietly)\nMaybe.');
  e.cm.setCursor({ line:3, ch:3 });
  const d = e.cm.smClasses();
  eq('after a note of the dialogue too, a parenthetical as wide as one; a full pass agrees', d.full.slice(8).join(' / ') + ' ' + (JSON.stringify(d.inc) === JSON.stringify(d.full)), '|sm-t-dlg sm-t-note sm-t-ai / |sm-t-dlg sm-t-note sm-t-ai / |sm-t-par sm-t-note sm-t-ai / |sm-t-dlg sm-t-note sm-t-ai true');
  e.cm.replaceRange('', { line:2, ch:0 }, { line:3, ch:0 });
  const f = e.cm.smClasses();
  eq('the cue gone: the versions become as wide as action, at once', f.inc[7] + ' ' + (JSON.stringify(f.inc) === JSON.stringify(f.full)), '|sm-t-act sm-t-note sm-t-ai true');
}

// ---- the whole script: the answer stands where the command stood ----
{
  const e = open(true);
  const calls = relay(e.w, { left: 3, events: sse(['Julia wants seven kilos, Anna says six. That is deliberate, but the hospitals call comes too early. It is cut off here']) .slice(0, -2).concat([ 'event: message_delta\ndata: ' + JSON.stringify({ type:'message_delta', delta:{ stop_reason:'max_tokens' } }) + '\n\n' ]) });
  e.cm.setValue(SCRIPT + '\n\n@ai proof'); e.cm.setCursor({ line:7, ch:9 }); e.enter();
  eq('proof: the whole script, no TARGET, the command line taken out', calls[0].body.scope + ' ' + calls[0].body.script.indexOf('TARGET') + ' ' + JSON.stringify(calls[0].body.script.slice(-6)), 'script -1 "out.\\n\\n"');
  eq('the label stands where the command stood', e.cm.getLine(7), '/AI PROOF/');
  await wait(200);
  eq('cut off at the length limit: the unfinished last sentence goes', e.cm.getLine(7), '/AI PROOF · 3 left/ Julia wants seven kilos, Anna says six. That is deliberate, but the hospitals call comes too early.');
}

// ---- no reads left, relay not reached: the command comes back with a note ----
{
  const e = open(true);
  relay(e.w, { status: 402 });
  e.cm.setValue(SCRIPT); e.cm.setCursor({ line:2, ch:10 }); e.cm.type(' @'); e.enter();
  await wait(50);
  eq('no reads: the command is back where it was (with its space), the cursor at its end', e.cm.getValue().split('\n')[2] + ' ' + e.at() + ' ' + e.cm.getValue().split('\n').length, 'She waits. @ai notes 2:20 6');
  eq('no reads: the note says so', e.note(), 'Your access link has no @ai reads left. Ask for more at info@fuel.social.');
  relay(e.w, { fail: true }); e.w.console.error = () => {};
  e.enter();
  await wait(50);
  eq('not reached: the command is back, the note says Enter tries again', e.cm.getValue().split('\n')[2] + ' | ' + e.note(), 'She waits. @ai notes | The AI couldn’t be reached. Press Enter to try again.');
  eq('not busy afterwards', e.cm.smAi().busy, false);
}

// ---- an AI paragraph is a note: no 400 character limit, hidden with the notes ----
{
  const e = open(false);
  const long = '/AI NOTES · 9 left/ ' + 'word '.repeat(150).trim();
  e.cm.setValue(SCRIPT + '\n\n' + long);
  eq('longer than a note may be, and kept', e.cm.getLine(7).length > 400, true);
  e.cm.setCursor({ line:7, ch:e.cm.getLine(7).length }); e.cm.type(' more');
  eq('and it can still be typed into', /more$/.test(e.cm.getLine(7)), true);
}

// ---- version-test: a newer build of the editor shows a bar at the top ----
{
  const e = open(false);
  eq('a later build is newer', e.cm.smNewerBuild('20991231-235959'), true);
  eq('an earlier build is not', e.cm.smNewerBuild('20000101-000000'), false);
  eq('anything else is not', e.cm.smNewerBuild('<html>') + ' ' + e.cm.smNewerBuild(''), 'false false');
  e.cm.smUpdateShow(); e.cm.smUpdateShow();
  const bars = e.w.document.querySelectorAll('.sm-update');
  eq('one bar, with a link that reloads the page', bars.length + ' ' + (bars[0] && bars[0].textContent), '1 A new version of the editor is ready. Reload the page');
}

console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
})();
