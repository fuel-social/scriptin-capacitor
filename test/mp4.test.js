// /mp4 in a real Chromium (Playwright): the editor is served from a local address (WebCodecs needs a secure context),
// /mp4 + Enter loads mp4.js from next to capacitor.js, renders the scene and downloads it. The file is checked with
// ffprobe when it is installed: H.264, 1080 x 1920, 30 frames a second, as long as the timeline says.
// Run with: npm run mp4 (part of npm test). MP4_OUT=<folder> keeps the video and a few frames as PNG for a look.
// The page uses a local monospace font like the visual test: the real GT Pressura Mono comes from Bubble's CDN.
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
let SCRIPT_USE = null;
const SCRIPT = [
  '---', '', '→ TITLE PAGE', 'Title: The Ask', 'Author: ', '', '→ SETTINGS', 'Page size: A4', 'Language: ' + (process.env.MP4_LANG || 'English'), 'Autocomplete: On', 'Mode: ' + (process.env.MP4_MODE || 'Day'), '', '---', '',
  '.e HOTEL ROOFTOP TERRACE – NIGHT', '',
  'Forty floors up, Singapore glitters below. REN (63), whose chips power half the world\'s AI, has slipped away from his own party. He leans on the railing next to SUYIN (41), elegant, unreadable.', '',
  ',SUYIN,', 'They all want your chips.', '', ',REN,', 'Not everyone.', '', ',SUYIN,', 'Hm. You\'re not paying attention.', '',
  ',REN,', 'I\'m paying attention to you.', '', ',SUYIN,', 'Do you know who I work for?', '', ',REN,', 'No.', '',
  ',SUYIN,', 'A small data center company. Here in Singapore.', '', ',REN,', 'And you want some.', '',
  ',SUYIN,', 'Yes. But not tonight.', '', ',REN,', 'Good.', '',
  ',SUYIN,', 'I used to come up here as a student. I couldn\'t afford a single drink.', '',
  ',REN,', 'You came up here to --', '', ',SUYIN,', 'For the view.', '', ',REN,', '', ''
].join('\n');
// MP4_SCRIPT=<file> renders that script instead (its length is checked the same way)
if (process.env.MP4_SCRIPT) SCRIPT_USE = fs.readFileSync(process.env.MP4_SCRIPT, 'utf8');
let fails = 0, checks = 0;
function ok(cond, label, extra){ checks++; if (!cond){ fails++; console.log('FAIL ' + label + (extra ? ' ' + extra : '')); } else console.log('ok   ' + label); }
const TYPES = {'.js':'text/javascript', '.css':'text/css', '.html':'text/html'};
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/') { res.writeHead(200, {'content-type':'text/html'}); res.end('<!doctype html><html><head><meta charset="utf-8"><style>@font-face{font-family:GTPressuraMonoRegular;src:local("DejaVu Sans Mono"),local("Liberation Mono"),local("Courier New")}body{margin:0;background:#F9F9F9}</style><link rel="stylesheet" href="/capacitor.css"></head><body><div id="sm-editor"></div></body></html>'); return; }
  const f = path.join(root, path.normalize(u));
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type':TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(res);
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://localhost:' + server.address().port + '/';
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 1200 }, acceptDownloads: true });
  page.on('pageerror', e => console.log('page error: ' + e.message));
  await page.goto(base);
  await page.evaluate(() => { try { localStorage.clear(); } catch (e){} window.SM_THEME = {}; });
  await page.addScriptTag({ url: base + 'capacitor.js' });
  await page.waitForFunction(() => document.getElementById('sm-editor').smCM);
  ok(await page.evaluate(() => window.SM_MP4 === undefined), 'mp4.js is not loaded before the first /mp4');
  await page.evaluate(t => { const cm = document.getElementById('sm-editor').smCM; cm.setValue(t); cm.focus(); cm.setCursor({line:cm.lastLine(), ch:0}); }, SCRIPT_USE || SCRIPT);
  await page.keyboard.type('/mp4');
  const t0 = Date.now();
  const dl = page.waitForEvent('download', { timeout: 240000 });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const note = await page.evaluate(() => { const n = document.querySelector('.sm-mp4-note'); return n ? n.textContent : ''; });
  ok(/^Creating video … \d+ %$/.test(note), 'the share done shows below the line', JSON.stringify(note));
  const d = await dl;
  const secs = (Date.now() - t0) / 1000;
  if (!SCRIPT_USE) ok(d.suggestedFilename() === 'The_Ask.mp4', 'downloaded as The_Ask.mp4 (never a space)', d.suggestedFilename());
  const out = process.env.MP4_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'mp4-'));
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, d.suggestedFilename());
  await d.saveAs(file);
  const tl = await page.evaluate(() => {
    const M = window.SM_MP4, cm = document.getElementById('sm-editor').smCM;
    const c = document.createElement('canvas').getContext('2d'); c.font = M.LOOK.SIZE + 'px monospace';
    return M.timeline(M.layout(cm.smMp4Scene(cm.getValue()), Math.floor(M.LOOK.TEXT_W / c.measureText('M').width))).end;
  });
  ok(await page.evaluate(() => !document.querySelector('.sm-mp4-note')), 'the note is gone after the download');
  // Rhythm: every export its own (a new seed), always equally long; the same seed gives the same rhythm
  const rh = await page.evaluate(() => {
    const M = window.SM_MP4, cm = document.getElementById('sm-editor').smCM, rows = M.layout(cm.smMp4Scene(cm.getValue()), 29);
    const a = M.timeline(rows, 1), b = M.timeline(rows, 2), c = M.timeline(rows, 1), d = M.timeline(rows);
    const gaps = tl => tl.ev.map((e, i) => i ? e[2] - tl.ev[i - 1][2] : 0);
    const ga = gaps(a), gb = gaps(b), diff = ga.filter((g, i) => Math.abs(g - gb[i]) > 0.001).length;
    // sentence pauses: the step after a full stop, read from the plain lengths' order
    const stops = []; a.ev.forEach((e, i) => { const r = rows[e[0]]; if (e[1] && r.cs[e[1] - 1].c === '.' && i + 1 < a.ev.length) stops.push(ga[i + 1]); });
    return {ends:[a.end, b.end, c.end, d.end].map(x => x.toFixed(6)), lasts:[a.ev[a.ev.length - 1][2], b.ev[b.ev.length - 1][2]].map(x => x.toFixed(6)),
            same:JSON.stringify(a.ev) === JSON.stringify(c.ev), diff:diff, n:ga.length, spread:Math.max(...stops) - Math.min(...stops)};
  });
  ok(new Set(rh.ends).size === 1 && rh.lasts[0] === rh.lasts[1], 'rhythm: every seed gives the same length', JSON.stringify(rh));
  ok(rh.same, 'rhythm: the same seed gives the same rhythm');
  ok(rh.diff > rh.n * 0.8, 'rhythm: another seed changes almost every step', rh.diff + ' of ' + rh.n);
  ok(rh.spread > 0.1, 'rhythm: the pauses after sentences are not all equal', rh.spread.toFixed(3) + ' s between shortest and longest');
  ok(await page.evaluate(() => !document.getElementById('sm-editor').smCM.smLocked()), 'nothing locked');
  console.log('     rendered in ' + secs.toFixed(1) + ' s, ' + (fs.statSync(file).size / 1e6).toFixed(2) + ' MB, ' + file);
  let probe = null;
  try { probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height,r_frame_rate:format=duration', '-of', 'json', file]).toString()); } catch (e){ console.log('     (no ffprobe: file not inspected)'); }
  if (probe){
    const s = probe.streams[0], dur = parseFloat(probe.format.duration);
    ok(s.codec_name === 'h264', 'H.264', s.codec_name);
    ok(s.width === 1080 && s.height === 1920, '1080 x 1920', s.width + 'x' + s.height);
    ok(s.r_frame_rate === '30/1', '30 frames a second', s.r_frame_rate);
    ok(Math.abs(dur - tl) < 0.2, 'as long as the timeline (' + tl.toFixed(1) + ' s)', String(dur));
    // No hairline inside a slugline bar in any frame: one column through the bars (right of the text, inside the
    // bar), every pixel of it read; between two dark runs there must be no light gap of one to three pixels
    try {
      // x 920: past the text column (it ends at 918) and inside the bar (it ends at 930)
      const col = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'crop=2:1920:920:0', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 28 });
      let seams = 0, frames = 0;
      for (let f = 0; f + 3840 <= col.length; f += 3840, frames++){
        let lastDark = -100, seam = false;
        for (let y = 0; y < 1920; y++){
          if (col[f + 2 * y] < 80){ const gap = y - lastDark - 1; if (gap >= 1 && gap <= 3) seam = true; lastDark = y; }
        }
        if (seam) seams++;
      }
      ok(seams === 0, 'no hairline inside a slugline bar (' + frames + ' frames)', seams + ' frames with one');
    } catch (e){ console.log('     (no ffmpeg: bars not inspected)'); }
    if (process.env.MP4_OUT){
      [2, 10, Math.floor(tl / 2), tl - 1].forEach(t => {
        try { execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', file, '-frames:v', '1', path.join(out, 'frame-' + Math.round(t) + '.png')]); } catch (e){}
      });
    }
  }
  await browser.close(); server.close();
  console.log(fails ? fails + ' failed' : 'all passed (' + checks + ' mp4 checks)');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
