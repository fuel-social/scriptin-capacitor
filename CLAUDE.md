# Regeln für Claude in diesem Repo

Der Nutzer will diese Regeln nie wieder erklären müssen. Halte dich ohne Rückfrage daran.

## Release-Ablauf (fest, nicht diskutieren)

1. **Immer direkt auf `main` pushen.** `main` ist die Entwicklungsumgebung. Keine Feature-Branches, keine Rückfrage vor dem Push.
2. **Nach jedem Push auf `main`, ohne zu fragen:** warten, bis Cloudflare den Stand gebaut hat (`gh api repos/fuel-social/scriptin-capacitor/commits/<hash>/check-runs`, Check «Cloudflare Pages» = success), dann in Bubble (App `fuel-social`, Version Main/test, Seite `scriptin`, HTML-Element `htmlCapacitor`) in der Zeile `var RELEASE = '…';` den vollen Commit-Hash eintragen (Bubble MCP `set_element_properties`, Feld `html`, sonst alles gleich lassen). Nur diese eine Zeile, nur in Main, nie in Live. Der Nutzer hat das ausdrücklich und dauerhaft freigegeben und will nie mehr danach gefragt werden. Diese Bubble-Änderung lässt den Bubble-Balken «neue Version» auf version-test erscheinen: so weiss der Nutzer, dass er neu laden kann. Deshalb erst eintragen, wenn Cloudflare fertig ist.
3. **Deploy macht der Nutzer selbst** in Bubble (Main → Live). Damit geht automatisch alles live, auch der GitHub-Code. Der GitHub-Branch `live` wird nicht benutzt.

## Wie der Loader funktioniert

htmlCapacitor lädt:
- auf `/version-test`: den Branch `main` von Cloudflare Pages (main.scriptin-capacitor.pages.dev), nach jedem Push in 1–2 Minuten neu gebaut; Seite neu laden reicht
- auf Live: den festen Commit `RELEASE` über jsDelivr
- mit `?cap=<commit>`: diesen Commit, nur in diesem Tab

Ein Push auf GitHub allein lässt keinen Bubble-Balken erscheinen; erst das Eintragen von RELEASE (Schritt 2) tut es. Der Editor zeigt keinen eigenen Balken (der Nutzer will keinen zweiten neben dem von Bubble). Build prüfen mit `?dbg` an der Adresse.

## Sonst

- Andere Änderungen an der Bubble-App nur nach ausdrücklicher Freigabe: erst analysieren und vorschlagen.
- Vor dem Push `npm test` ausführen (baut `capacitor.js` und `mp4.js`, beide mit committen).
- Kurz antworten, auf Deutsch.
- Deutsch immer in Schweizer Rechtschreibung: ss statt ß, « » als Anführungszeichen. Gilt für Antworten an den Nutzer, Editor-Texte und die Vorgaben der KI (Relay). Sonst Englisch oder Italienisch.
