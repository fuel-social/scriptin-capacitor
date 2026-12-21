# Regeln für Claude in diesem Repo

Der Nutzer will diese Regeln nie wieder erklären müssen. Halte dich ohne Rückfrage daran.

## Release-Ablauf (fest, nicht diskutieren)

1. **Immer direkt auf `main` pushen.** `main` ist die Entwicklungsumgebung. Keine Feature-Branches, keine Rückfrage vor dem Push.
2. **Nach jedem Push auf `main`:** in Bubble (App `fuel-social`, Version Main/test, Seite `scriptin`, HTML-Element `htmlCapacitor`) in der Zeile `var RELEASE = '…';` den vollen Commit-Hash des neuen `main`-Stands eintragen. Nur diese eine Zeile ändern, nur in Main, nie in Live. Diese Änderung ist dauerhaft freigegeben.
3. **Deploy macht der Nutzer selbst** in Bubble (Main → Live). Damit geht automatisch alles live, auch der GitHub-Code. Der GitHub-Branch `live` wird nicht benutzt.

## Wie der Loader funktioniert

htmlCapacitor lädt:
- auf `/version-test`: den Branch `main` von Cloudflare Pages (main.scriptin-capacitor.pages.dev), nach jedem Push in 1–2 Minuten neu gebaut; Seite neu laden reicht
- auf Live: den festen Commit `RELEASE` über jsDelivr
- mit `?cap=<commit>`: diesen Commit, nur in diesem Tab

Bubble zeigt bei GitHub-Änderungen keinen eigenen Balken, und der Editor zeigt auch keinen (der Nutzer will keinen zweiten Balken neben dem von Bubble): nach einem Push lädt der Nutzer selbst neu. Build prüfen mit `?dbg` an der Adresse.

## Sonst

- Andere Änderungen an der Bubble-App nur nach ausdrücklicher Freigabe: erst analysieren und vorschlagen.
- Vor dem Push `npm test` ausführen (baut `capacitor.js` und `mp4.js`, beide mit committen).
- Kurz antworten, auf Deutsch.
- Deutsch immer in Schweizer Rechtschreibung: ss statt ß, « » als Anführungszeichen. Gilt für Antworten an den Nutzer, Editor-Texte und die Vorgaben der KI (Relay). Sonst Englisch oder Italienisch.
