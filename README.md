# Trading-Journal

Privates Trading-Journal für Optionen/IBKR – als **Android-App (APK)** und als **Web-App (PWA)**.
Statistiken, Kalender-Heatmap, Equity-Kurve mit Drawdown, Aufschlüsselungen (Basiswert, Call/Put, Wochentag, Uhrzeit, Haltedauer, DTE, Kontrakte, Prämie, Setup, Fehler, Emotion), R-Multiple, Plan-vs-Ist, Wochenreview, Disziplin und automatische „Erkenntnisse“.

**Datenschutz:** Dieses Repository enthält nur Code. Trades, Journal, Bilder und das IBKR-Flex-Token liegen ausschließlich lokal auf dem Gerät (IndexedDB). Kein Backend, keine Analyse-Dienste. Netzwerkzugriffe gehen nur an IBKR (Flex Web Service, nur Lesen).

## Nutzung
- **Android-App:** APK aus den Releases installieren. Automatischer IBKR-Abruf (Flex Web Service v3) beim Öffnen (max. alle 4 Std.) und per „Jetzt abrufen“.
- **Web-App:** https://andersalexanderthomasson.github.io/trading-journal/ → in Chrome „Zum Startbildschirm hinzufügen“. Im Browser blockiert IBKR direkte Abrufe (CORS) → dort Datei-Import (Flex-XML / CSV / Backup).

## Aufbau
- `src/` – Quellcode (HTML/CSS, `core.js` Modell & Statistik, `charts.js` SVG-Diagramme, `app.js`/`app2.js` Oberfläche)
- `build.py` – baut `docs/` (GitHub Pages) und die Android-Assets
- `android/` – schlanke WebView-Hülle mit nativer HTTP-Brücke nur zu IBKR; `android/build.sh <version> <code>` baut die signierte APK (Keystore liegt außerhalb des Repos)

## Update ausliefern
1. Code in `src/` ändern, `python3 build.py`
2. Commit & Push → GitHub Pages aktualisiert die Web-App automatisch
3. APK: `android/build.sh 1.0.1 2` (Versionscode erhöhen, gleicher Keystore!) und als Release-Datei hochladen – oder Tag `v1.0.1` pushen, wenn die Secrets für den Workflow gesetzt sind
