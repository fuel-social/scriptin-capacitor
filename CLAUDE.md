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

Bubble zeigt bei GitHub-Änderungen keinen eigenen Balken; dafür zeigt der Editor auf version-test oben einen Balken, sobald auf `main` ein neuerer Build liegt (`build.txt`, von `npm run build` geschrieben, mit committen). Build prüfen mit `?dbg` an der Adresse.

## Sonst

- Andere Änderungen an der Bubble-App nur nach ausdrücklicher Freigabe: erst analysieren und vorschlagen.
- Vor dem Push `npm test` ausführen (baut `capacitor.js` und `mp4.js`, beide mit committen).
- Kurz antworten, auf Deutsch.
