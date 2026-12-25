// Texts that follow the page's language (?lang=): the drop invitation, its line below and the language message
const harness = require('./harness');
let fails = 0;
function eq(label, got, want){ const ok = got === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + JSON.stringify(got) + '   wanted ' + JSON.stringify(want))); }
const cases = [
  ['', 'Drop a .scriptin or .fdx file to import', '3 pages max', 'replaces the current script', 'Only English, German, and Italian<br>scripts can be imported', 'Only .scriptin and .fdx files<br>can be imported'],
  ['?lang=en_us', 'Drop a .scriptin or .fdx file to import', '3 pages max', 'replaces the current script', 'Only English, German, and Italian<br>scripts can be imported', 'Only .scriptin and .fdx files<br>can be imported'],
  ['?lang=de_de', '.scriptin- oder .fdx-Datei zum Importieren hier ablegen', 'Max. 3 Seiten', 'ersetzt das aktuelle Skript', 'Nur englische, deutsche und italienische<br>Skripte können importiert werden', 'Nur .scriptin- und .fdx-Dateien<br>können importiert werden'],
  ['?view=editor&lang=it_it', 'Rilascia un file .scriptin o .fdx per importarlo', 'Massimo 3 pagine', 'sostituisce il copione attuale', 'Si possono importare solo copioni<br>in inglese, tedesco e italiano', 'Puoi importare solo<br>file .scriptin e .fdx'],
  ['?lang=fr_fr', 'Drop a .scriptin or .fdx file to import', '3 pages max', 'replaces the current script', 'Only English, German, and Italian<br>scripts can be imported', 'Only .scriptin and .fdx files<br>can be imported']
];
for (const [q, main, max, rep, lang, form] of cases){
  const { cm } = harness({ url: 'https://fuel.social/version-test/scriptin' + q });
  const say = cm.smDropSay;
  eq('drop texts ' + (q || '(no lang)'), [say('main'), say('max'), say('replaces'), say('language'), say('format')].join(' | '), [main, max, rep, lang, form].join(' | '));
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
