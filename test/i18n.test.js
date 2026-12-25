// Texts that follow the page's language (?lang=): the messages while a file is dragged onto the page
const harness = require('./harness');
let fails = 0;
function eq(label, got, want){ const ok = got === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' -> ' + JSON.stringify(got) + '   wanted ' + JSON.stringify(want))); }
const EN = 'Drop your script here to import | scriptin (.txt) or Final Draft (.fdx) | 3 pages max | Replaces the current script | This file can\u2019t be imported | Only scriptin (.txt) or Final Draft (.fdx) | This script can\u2019t be imported | Only English, German, or Italian';
const cases = [
  ['', EN], ['?lang=en_us', EN], ['?lang=fr_fr', EN],
  ['?lang=de_de', 'Skript zum Importieren hier ablegen | scriptin (.txt) oder Final Draft (.fdx) | Max. 3 Seiten | Ersetzt das aktuelle Skript | Diese Datei kann nicht importiert werden | Nur scriptin (.txt) oder Final Draft (.fdx) | Dieses Skript kann nicht importiert werden | Nur Englisch, Deutsch oder Italienisch'],
  ['?view=editor&lang=it_it', 'Rilascia qui il tuo copione per importarlo | scriptin (.txt) o Final Draft (.fdx) | Massimo 3 pagine | Sostituisce il copione attuale | Impossibile importare questo file | Solo scriptin (.txt) o Final Draft (.fdx) | Impossibile importare questo copione | Solo inglese, tedesco o italiano']
];
for (const [q, want] of cases){
  const { cm } = harness({ url: 'https://fuel.social/version-test/scriptin' + q });
  eq('drop texts ' + (q || '(no lang)'), ['drop', 'files', 'max', 'replaces', 'format', 'formatSub', 'language', 'languageSub'].map(cm.smDropSay).join(' | '), want);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
