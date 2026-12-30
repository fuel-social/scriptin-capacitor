# scriptin-capacitor

Editor code for scriptin Machine.

The Bubble element htmlCapacitor (app fuel-social, page scriptin) holds only a small loader. On version-test it loads the branch `main` from Cloudflare Pages (main.scriptin-capacitor.pages.dev); on live it loads the fixed commit `RELEASE` written in htmlCapacitor (jsDelivr). See `CLAUDE.md` for the release rules.

- `capacitor.css`: editor styles
- `capacitor.js`: editor script, built from `src/` with `npm run build` (one file, CodeMirror 6 included); commit it with the sources
- `src/editor.js`: the editor logic; `src/cm6compat.js`: CodeMirror 6 with the CodeMirror 5 style calls and events the logic uses (only the lines near the window are drawn)
- `src/fdx.js`: Final Draft (.fdx) import, read into scriptin's markup; a file dropped on the page replaces the script (first three pages, Cmd+Z undoes it). Test files in `test/fdx/`
- `/txt` (`src/editor.js`, exportTxt and importTxt): the script as written, with marks, title page and settings, as a `.txt`; dropped on the page it comes back unchanged. Any other `.txt` (no scriptin title page and no mark) is refused with a message
- `vendor/`, `fonts/`: jsPDF and Courier Prime for the PDF export, loaded on the first export
- `mp4.js`: the /mp4 export (the scene typed out as a 1080 x 1920 video for phones), built from `src/mp4.js` with `npm run build` (Mediabunny included, MPL-2.0, see `vendor/mediabunny.LICENSE`); loaded on the first /mp4, commit it with the sources. Look and timing are the values in `LOOK` at the top of `src/mp4.js`
- `_headers`: lets fuel.social load the fonts and scripts (CORS)
- @ai (`src/editor.js`, section @ai): only with a host code that has AI credits left (Bubble's AI_Reads; without them @ is a plain character). Two commands, `@AI NOTES` and `@AI PROOF` (read in any case), each alone in a paragraph of its own, anywhere below the title page, always about the whole script, and only when there is any text below the title page (the same rule as `/txt` and `/fdx`; in an empty script `@` stays an `@`). `@` at the start of an empty paragraph completes to `@AI NOTES` (Up/Down: `@AI PROOF`), with ↵ in the left margin like the export commands. Enter sends the script, the language set on its title page (the answer comes in it; without one in the language the script is written in) and the host code to the relay at ai.fuel.social (Cloudflare Worker `scriptin-ai`), which uses one of the code's reads in Bubble (`ai-read`) and streams Claude's answer into an AI paragraph where the command stood (`/AI NOTES · 17 credits left/`, in the script's language; an en dash on its own line, the answer; the chapters of NOTES (`AI_CHAPTERS`) and proof findings separated by en dashes, a ↑ in the left margin beside each proof finding jumps to its words), blue like every note. AI paragraphs are notes: never printed, hidden with Cmd+Option+6, a Note (AI NOTES: ...) in /fdx. Answers of the earlier `@ai versions` stay notes. `test/ai.test.js` covers it with a fake relay
- NOTES are remembered (`src/editor.js`, makeSync): every answer to `@ai notes` is kept with the script, also when its paragraph is deleted, and goes to the relay with the next `@ai notes` as `said` (a list of texts, oldest first), so the same note is not given twice. Saved in DB Script, field Notes, encrypted like the text: `bubble_fn_scriptSave('<token>|<notes>|<cipher>')` (notes `-` when there are none) and the fourth value of `smLoaded`. While Bubble does not hand them over they are kept in this browser only. `test/notes.test.js` covers it with a fake Bubble

To release a change: run `npm test` (it builds `capacitor.js` first), commit, push to `main`, then put the new commit into `RELEASE` in htmlCapacitor (Bubble, Main). fuel.social/version-test/scriptin loads `main` (rebuilt on every push, revalidated on every visit): reload there to test. `?cap=<commit>` loads one commit from jsDelivr in that tab only. A Bubble deploy (Main to Live) takes `RELEASE` live with everything else. The GitHub branch `live` is not used.

## Tests and performance

`npm test` runs the pagination tests, the editor tests (simulated keys in jsdom) and a random edit test (`test/pages.test.js`): hundreds of random edits on a long script, after each one the incremental page count, line classes, hidden runs, cue and slugline index and export command marks must equal a full recomputation.

`test/host.test.js` covers the host code: /fuel needs an access link. Its code comes once with the address (`?code=...`), is kept in this browser with a random device id, and Bubble is asked about it through `bubble_fn_hostCode('<code>|<device>')` (j2bHostCode on the page scriptin runs `host-code-check` and answers `window.smHostCode('yes'|'no', reads)`, reads being the code's AI_Reads) when the page has loaded and again on every /fuel; the scene goes to `publish-on-fuel` with the code, which checks it once more. Without a code, or with a refused one, the note below the /fuel line says so and nothing is sent. Notes that say /fuel did not work are drawn in the theme's colorRed, the confirmation in blue. Once Bubble has said yes to the code, an empty script shows a placeholder (Your access to fuel.social is active., or …is active, including 17 AI credits. while the code has credits; the count follows every AI answer and is kept in this browser) in the script's type and in the inactive colour, a space after the cursor while the cursor is on its line and at the left edge while it is in the title page; it is no text and goes with the first character. A yes kept from the last visit shows it at once, and the cursor does not grow over it.

`npm run mp4` (also part of `npm test`) types /mp4 in a real Chromium, renders a one page scene and checks the download (H.264, 1080 x 1920, 30 fps, its length); `MP4_OUT=<folder>` keeps the video and a few frames.

`npm run visual` (also part of `npm test`) opens the editor in a real Chromium (Playwright) and measures every colour band and the cursor in many situations (selections over sluglines, shots, transitions, cues, several rows, emphasis): same height and top in every row, on whole device pixels, one piece per row, the text always above the bands. A release only goes out when it passes.

`npm run bench` loads a 510 page script (`BENCH_SCENES`, default 1700 scenes) and reports per keystroke the longest blocking piece of work in ms (CodeMirror and jsdom included). `BENCH_PLAIN=1` runs a bare CodeMirror 6 with the same text for comparison. The difference is the editor's own cost; the goal is at most 5 ms per keystroke on 500 pages.

How the editor stays fast on long scripts:

- Page count: after a change only the pages around it are laid out again (from two page starts before it, until a page start matches a known one); a change that moves every page after it lays out 4 pages at once and the rest in steps of 25 between keystrokes. Wrap results are kept.
- Line classes: only the paragraphs around a change, the empty lines beside them and the scene's slugline; whole script passes read each line once.
- Hidden runs (views, notes off, hidden title page) are only rebuilt when they change.
- Completion and the name ladder use an index of cue and slugline lines.
- Page numbers are placed from CodeMirror's height map, and only near the window.
- Reformat writes only the runs of lines that changed.
- Saving (this browser, Bubble) runs when the page is idle.
