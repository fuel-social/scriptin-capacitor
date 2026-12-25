// Texts that follow the page's language (?lang=): the drop invitation, its line below and the language message
const harness = require('./harness');
let fails = 0;
function eq(label, got, want){ const ok = got === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + JSON.stringify(got) + '   wanted ' + JSON.stringify(want))); }
const cases = [
  ['', 'Drop scriptin (.scriptin) or<br>Final Draft file (.fdx) to import', '3 pages max', 'replaces the current script', 'Only English, German, and Italian<br>scripts can be imported'],
  ['?lang=en_us', 'Drop scriptin (.scriptin) or<br>Final Draft file (.fdx) to import', '3 pages max', 'replaces the current script', 'Only English, German, and Italian<br>scripts can be imported'],
  ['?lang=de_de', 'scriptin- (.scriptin) oder Final-Draft-Datei (.fdx)<br>zum Importieren hier ablegen', 'Max. 3 Seiten', 'ersetzt das aktuelle Skript', 'Importieren lassen sich nur englische,<br>deutsche und italienische Skripte'],
  ['?view=editor&lang=it_it', 'Rilascia qui il file di scriptin (.scriptin)<br>o di Final Draft (.fdx) per importarlo', 'Massimo 3 pagine', 'sostituisce il copione attuale', 'Si possono importare solo copioni<br>in inglese, tedesco e italiano'],
  ['?lang=fr_fr', 'Drop scriptin (.scriptin) or<br>Final Draft file (.fdx) to import', '3 pages max', 'replaces the current script', 'Only English, German, and Italian<br>scripts can be imported']
];
for (const [q, main, max, rep, lang] of cases){
  const { cm } = harness({ url: 'https://fuel.social/version-test/scriptin' + q });
  const say = cm.smDropSay;
  eq('drop texts ' + (q || '(no lang)'), [say('main'), say('max'), say('replaces'), say('language')].join(' | '), [main, max, rep, lang].join(' | '));
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
