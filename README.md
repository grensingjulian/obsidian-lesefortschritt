# Lesefortschritt für Obsidian

**Deutsch** · [English](README.en.md)

Für alle, die Sachbücher, Lehrbücher und Aufsätze lesen, und zwar nicht immer von vorne nach hinten. Das Plugin zeigt, welche Kapitel gelesen sind, wie viel Zeit darin steckt und was als Nächstes kommt. Alles steht in gewöhnlichen Notizen in deinem Vault, auf iPhone, iPad und Computer.

![Startseite, Buch, Bibellesen und Statistik auf dem iPhone](docs/uebersicht.png)

## In zwei Minuten

1. **Installieren.** Unter Einstellungen → Community-Plugins das Plugin **BRAT** installieren und einschalten, dort „Add beta plugin“ wählen und `grensingjulian/obsidian-lesefortschritt` eintragen. Danach „Lesefortschritt“ einschalten.
2. **Öffnen.** Auf das Buchsymbol in der Seitenleiste tippen, oder in der Befehlspalette „Lesefortschritt“ suchen.
3. **Buch anlegen.** Der Titel genügt. Mit der ISBN kommen Autor, Seitenzahl und Titelbild dazu, das Inhaltsverzeichnis lässt sich abtippen oder fotografieren.
4. **Lesen.** „Ab S. 1 lesen“ startet die Uhr, später „Weiterlesen“. Am Ende „Beenden“ und die letzte Seite eintragen.

Nur zum Ausprobieren: [Beispiel-Dogmatik.md](Beispiel-Dogmatik.md) in den Vault legen (erfundene Lesedaten).

Ohne BRAT: `main.js`, `manifest.json` und `styles.css` vom [neuesten Release](https://github.com/grensingjulian/obsidian-lesefortschritt/releases/latest) nach `DeinVault/.obsidian/plugins/lesefortschritt/` kopieren.

## Was es kann

- **Bücher:** Fortschritt je Kapitel, nach Seiten gewichtet. Auch E-Books und Hörbücher in Prozent, Randnummern, römische Seiten, Aufsätze und Beiträge in Sammelbänden. Ein Buch noch einmal lesen beginnt einen neuen Durchgang.
- **Lesezeit:** Die Uhr läuft weiter, auch wenn Obsidian geschlossen ist. Vergessenes trägst du nach, Falsches änderst du im Leseprotokoll.
- **Notizen:** Gedanken, Zitate, Fragen, Thesen und Definitionen mit Seite, Bibelstelle und Stichworten. Buchseiten lassen sich fotografieren statt abtippen.
- **Weitergeben:** Zitate mit Fundstelle, Quellenangaben, BibTeX, Karteikarten für Anki, Lesezeiten als CSV.
- **Planen:** Bis zur Prüfung, Predigt oder Sitzung rechnet das Plugin aus, wie viele Seiten pro Tag nötig sind. Zu einem Termin gehören Kapitel aus deinen Büchern, Teile der Bibel oder beides. Unter dem Titelbild jedes Buchs stehen die Kapitel, die zu lesen sind. Kapitel zum Wiederholen erscheinen in wachsenden Abständen.
- **Bibel:** „Bibel lesen“ startet die Uhr, am Ende gibst du an, was du gelesen hast und in welcher Übersetzung. Gedanken, Zitate und Fragen zu Vers, Kapitel oder Buch hältst du dabei fest wie bei jedem anderen Buch, sie stehen in einer eigenen Notiz. Leseplan für ein Jahr, ein Buch oder eine eigene Auswahl, jeden Tag ähnlich lang. Eine Karte aller 66 Bücher zeigt Kapitel für Kapitel, was wie oft und wann zuletzt gelesen ist und wo deine Lesenotizen stehen. Früher Gelesenes kommt als Strichliste dazu, eingetippt, eingefügt oder vom Foto. Eine Zeittafel zeigt, wovon die Bücher erzählen und wann sie nach der Überlieferung entstanden sind. Ein Jahresblatt zeigt jeden Lesetag. Wer das nicht braucht, schaltet den Bereich in den Einstellungen aus.
- **Statistik:** Lesekalender, Leseziele, Lesezeit nach Thema und Buch, Jahresrückblick.

## Gut zu wissen

- **Andere Notizen bleiben unberührt.** Ein Buch ist jede Notiz mit der Eigenschaft `lesebuch: true`, egal in welchem Ordner. Neue kommen nach `Bücher` und `Lesenotizen`, beides ist einstellbar, und verschieben darf man sie auch. Dabei unter „Dateien und Links“ das automatische Aktualisieren interner Links eingeschaltet lassen.
- **Englisch:** Der Schalter ganz oben in den Einstellungen stellt das Plugin auf Englisch um. Bibelstellen erscheinen dann wie „John 3:16“ und lassen sich auch so eingeben. In deinen Notizen bleibt alles, wie es ist, du kannst also jederzeit zurück.
- **Auf Reisen:** Jede Lesezeit behält Tag und Uhrzeit des Orts, an dem du gelesen hast. Zeitzonenwechsel bringen weder die Reihenfolge noch die Lesetage in Folge durcheinander. Als daheim gilt die Zeitzone beim ersten Start, sie lässt sich in den Einstellungen ändern.
- **Mehrere Geräte:** Bücher, Notizen und Einstellungen wandern mit deinem Vault. Die laufende Uhr und angefangene Entwürfe bleiben auf dem Gerät, auf dem du sie begonnen hast. Beende das Lesen also dort.
- **Doppelte Bücher:** Liegt eines vermutlich zweimal im Vault, etwa durch eine Sync-Kopie, fragt das Plugin nach. „Diese behalten“ holt fehlende Lesezeiten aus der anderen Notiz. Gelöscht wird nichts.
- **Aufgabenlisten:** Kapitel und offene Fragen sind Aufgaben (`- [ ]`). Wer Aufgaben im ganzen Vault sammelt (Tasks, Dataview), schließt dort die beiden Ordner aus.

### Vom Home-Bildschirm lesen (iPhone)

In den Einstellungen des Plugins den Link kopieren und in der App „Kurzbefehle“ mit der Aktion „URL öffnen“ verwenden: `obsidian://lesefortschritt?vault=NAME&aktion=weiterlesen`. `aktion=notiz` öffnet eine neue Lesenotiz, `aktion=bibel` das Bibellesen, `aktion=bibelnotiz` eine neue Bibelnotiz, ohne `aktion` erscheint die Übersicht. Ein Link startet oder öffnet nur, er ändert nichts Vorhandenes.

Ans Lesen erinnern kann das Plugin bei geschlossener App nicht, „Kurzbefehle“ schon: Automation → neue Automation → Tageszeit → „Sofort ausführen“ → Aktion „Mitteilung anzeigen“.

## Was ins Internet geht

Von selbst nichts. Drei Dinge fragen im Netz nach, und nur, wenn du darauf tippst:

- **ISBN suchen:** Die ISBN geht an die Deutsche Nationalbibliothek und Open Library, von dort kommen auch die Titelbilder.
- **DOI suchen:** Die DOI geht an Crossref, sonst an doi.org. Bei Büchern und Beiträgen aus Sammelbänden folgt mit der gefundenen ISBN das Titelbild wie oben.
- **Fotos scannen (Inhaltsverzeichnis, Zitat, Strichliste):** Entweder über die Claude-App: Auftrag kopieren, dort mit den Fotos senden, Antwort einfügen. Oder direkt mit eigenem Claude-API-Schlüssel, dann gehen die ausgewählten Fotos an Anthropic und kosten dort Guthaben. Der Schlüssel liegt unverschlüsselt im Speicher des Geräts, nicht im Vault.

## Mehr

- [Wie die Notizen aufgebaut sind](docs/notizen.md), für alle, die sie von Hand bearbeiten
- [Wie gerechnet wird](docs/rechnen.md)
- [Roadmap](docs/roadmap.md): was noch kommen soll

## Entwickeln

    npm ci
    npm test
    npm run build
    npm run vorschau

`npm run vorschau` prüft die Oberfläche im Browser gegen eine Nachbildung von Obsidian und legt Bilder in `vorschau/` ab, dafür muss Playwright vorhanden sein. Einen neuen Stand von `styles.css` und `main.js` immer auch in Obsidian selbst ansehen, die Nachbildung kann nicht alles.

Neue Version: `npm version 1.2.3 --no-git-tag-version` und dieselbe Nummer in `manifest.json`. Sobald das auf `main` liegt, entsteht das Release von selbst.

## Lizenz

[MIT](LICENSE), © 2026 Julian Grensing
