# Layout-Entwurf (nicht in main übernehmen)

Links in den Bildern der Stand 0.9.0 im echten Obsidian 1.16.2 (Handy-Ansicht, 390 × 844), rechts der Entwurf. Alle Bücher und Zahlen sind erfunden.

- `1-Start.png`, `2-Buch.png`, `3-Lesen.png`: vorher und Entwurf
- `entwurf.cjs`: CSS und HTML des Entwurfs. Es setzt nur Attrappen in die laufende Ansicht ein, es ist kein Plugin-Code.

## Plugin im echten Obsidian ansehen

1. `obsidian-1.16.2.tar.gz` von den Releases von `obsidianmd/obsidian-releases` laden und entpacken.
2. Einen Test-Vault mit `.obsidian/plugins/lesefortschritt/` anlegen, `community-plugins.json` mit `["lesefortschritt"]`.
3. In einem eigenen Datenordner `obsidian.json` mit `{"vaults":{"abc123def4567890":{"path":"<Vault>","ts":1766000000000,"open":true}}}` anlegen.
4. `xvfb-run -a ./obsidian --no-sandbox --disable-gpu --user-data-dir=<Datenordner> --remote-debugging-port=9333`
5. Mit Playwright `chromium.connectOverCDP('http://localhost:9333')` verbinden, einmal `app.plugins.setEnable(true)` und `app.emulateMobile(true)` ausführen und die Größe über `Emulation.setDeviceMetricsOverride` setzen.

`entwurf.cjs` braucht zusätzlich ein Hilfs-Plugin `zz-hilfe`, das `window.__o = require('obsidian')` setzt, und Titelbilder unter `Anhang/Titelbild 1.jpg` bis `5.jpg`.
