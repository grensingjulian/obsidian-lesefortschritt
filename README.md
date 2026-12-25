# Lesefortschritt für Obsidian

Bücher in beliebiger Reihenfolge lesen und sehen, wann, wie viel und welche Teile wie intensiv.

> Früher Prototyp. Vor dem ersten Einsatz den Vault sichern.

## Installieren mit BRAT (iPhone, iPad, Computer)

1. In Obsidian unter Einstellungen > Community-Plugins das Plugin **BRAT** installieren und einschalten.
2. In den Einstellungen von BRAT „Add beta plugin“ wählen und `grensingjulian/obsidian-lesefortschritt` eintragen.
3. Unter Community-Plugins „Lesefortschritt“ einschalten.

Zum Ausprobieren [Beispiel-Dogmatik.md](Beispiel-Dogmatik.md) in den Vault legen (erfundene Lesedaten).

Ohne BRAT: `main.js`, `manifest.json` und `styles.css` vom [neuesten Release](https://github.com/grensingjulian/obsidian-lesefortschritt/releases/latest) nach `DeinVault/.obsidian/plugins/lesefortschritt/` kopieren.

## Bedienen

- **Start:** ganz oben die vier Bereiche Bücher, Planen, Notizen und Statistik, darunter das zuletzt gelesene Buch mit „Weiterlesen“, dann Lesetage in Folge, nächster Termin und Leseziele, dann die Bücher. Das Plus neben „Meine Bücher“ legt ein neues an. Ab acht Büchern gibt es ein Suchfeld. Thema, Lesestatus und Reihenfolge stehen hinter „Filter“.
- **Buch:** Kapitel, Notizen, Verlauf (große Intensitätskarte, Diagramme, Leseprotokoll) und Buch (Bearbeiten, Lesestatus, Weitergeben). Der Kreis vor einem Kapitel ändert den Status, ein Tipp auf den Titel zeigt Einzelheiten und „Lesezeit nachtragen“.
- **Kalender (Statistik):** Jeder Lesetag zeigt das Titelbild des meistgelesenen Buchs, „+2“ heißt zwei weitere, ein Haken: Buch fertig. Antippen klappt den Tag auf. Wer über Mitternacht liest, hat an beiden Tagen gelesen.
- **Lesen:** Solange die Uhr läuft, gibt es einen eigenen Bildschirm. Der Pfeil links oben führt hinaus, die Zeile mit der Uhr wieder zurück. Bei „Beenden“ genügt die letzte Seite. Aus Versehen gestartet: „Verwerfen“.
- **Entwürfe:** Wer „Neues Buch“, „Kapitel ergänzen“ oder eine Lesenotiz vor dem Speichern schließt, findet das Getippte beim nächsten Öffnen wieder. „Bearbeiten“ fragt nach, bevor Änderungen verloren gehen.
- **Vom Home-Bildschirm (iPhone):** In den Einstellungen des Plugins den Link kopieren und in der App „Kurzbefehle“ mit der Aktion „URL öffnen“ verwenden: `obsidian://lesefortschritt?vault=NAME&aktion=weiterlesen`. `aktion=notiz` öffnet eine neue Lesenotiz, ohne `aktion` öffnet sich die Übersicht. Ein Link startet oder öffnet nur, er ändert nichts Vorhandenes.
- **Tägliche Erinnerung (iPhone):** Das Plugin läuft bei geschlossener App nicht und kann darum nicht erinnern, „Kurzbefehle“ schon: Automation → neue Automation → Tageszeit → „Sofort ausführen“ → Aktion „Mitteilung anzeigen“, zum Beispiel „Zeit zum Lesen“.

## Neben dem übrigen Vault

- Ein Buch ist jede Notiz mit der Eigenschaft `lesebuch: true`, egal in welchem Ordner. Andere Notizen werden nicht verändert.
- Neue Bücher kommen nach `Bücher`, Lesenotizen nach `Lesenotizen` (beides einstellbar). Danach darf man sie verschieben.
  Dabei in Obsidian unter „Dateien und Links“ das automatische Aktualisieren interner Links eingeschaltet lassen.
- Liegt ein Buch vermutlich zweimal im Vault, etwa durch eine Sync-Kopie, fragt das Plugin nach. „Diese behalten“ holt fehlende Lesezeiten aus der anderen Notiz und setzt dort `lesebuch: false`. Gelöscht wird nichts.
- Titelbilder liegen dort, wo Obsidian auch sonst Anhänge ablegt.
- Kapitel und offene Fragen sind Aufgaben (`- [ ]`). Wer Aufgaben vaultweit sammelt (Tasks, Dataview), schließt dort diese beiden Ordner aus.

## Buchnotiz

    ---
    lesebuch: true
    autor: "Muster, Eva"
    isbn: "9783161484100"
    seiten: 710
    themen: ["Theologie", "Dogmatik"]
    titelbild: "Titelbild 9783161484100.jpg"
    ---
    ## Teil 1
    - [ ] Einleitung (ab S. 9)
    - [ ] Gotteslehre (ab S. 33)

    ## Leseprotokoll
    - 2026-12-24 20:15 | 35 min | S. 9–20 | Teil 1 › Einleitung

`[ ]` offen, `[/]` angefangen, `[x]` gelesen, `[>]` nochmal lesen.
„(ab S. 9)“ reicht bis zum nächsten Kapitel, „(S. 9–32)“ ist ein fester Bereich.
Eigene Aufgaben zählen nicht als Kapitel, wenn sie nach dem Leseprotokoll oder unter einer Überschrift wie „Aufgaben“ oder „To-do“ stehen, eine Frist (📅) haben oder mit `#aufgabe` markiert sind. Zeilen mit Seitenangabe sind immer Kapitel, außer mit `#aufgabe`.
Kapitel am besten über „Bearbeiten“ umbenennen, dann bleibt das Leseprotokoll stimmig. Wer es in der Notiz tut, ändert den Namen auch dort.

## Aufsätze und Sammelbände

„Neues Buch“ → „Art“: Aufsatz in einer Zeitschrift oder Beitrag in einem Sammelband. Später änderbar unter „Bearbeiten“ → „Quellenangabe“. Mit den Seiten (etwa 123–145) legt das Plugin ein einziges Kapitel „Ganzer Aufsatz“ an, Abschnitte sind freiwillig. Quellenangabe, Zitate („S. 123–145, hier S. 130“) und BibTeX (`@article`, `@incollection`) richten sich danach.

In den Eigenschaften: `untertitel`, `werkart` (Aufsatz oder Beitrag), `zeitschrift`, `jahrgang`, `heft`, `sammelband`, `herausgeber`, `seitenspanne`, `doi`. Enthält ein Titel Zeichen, die im Dateinamen nicht erlaubt sind (: oder ?), steht er vollständig unter `titel`.

**DOI-Suche:** Fragt nur nach Tippen auf „Suchen“ zuerst Crossref, dann doi.org. Übertragen wird die DOI, sonst nichts aus dem Vault. Kein Konto nötig.

## ISBN-Suche

Fragt nur nach Tippen auf „Suchen“ die Deutsche Nationalbibliothek und Open Library, Titelbilder kommen beim Anlegen von dort. Übertragen wird die ISBN, sonst nichts aus dem Vault. Kein Konto nötig.

Übernommen werden Titel, Autor, Seitenzahl, Auflage, Ort, Verlag und Jahr. Sie stehen als `auflage`, `ort`, `verlag` und `jahr` in den Eigenschaften und lassen sich unter „Bearbeiten“ → „Quellenangabe“ ändern.

## Lesenotizen und Weitergeben

- Arten: Gedanke, Zitat, Frage, These, Definition. Bei einer Definition steht der Begriff in der ersten Zeile, die Erklärung darunter.
- „Bild anhängen“ speichert Bilder als JPEG dort, wo Obsidian Anhänge ablegt.
- „Weitergeben“ (im Buch und in der Notizansicht, dort für die gefilterten Notizen): Zusammenfassung als Markdown, Quellenangabe, BibTeX und Karteikarten für Anki. Karten entstehen aus Definitionen und aus abgehakten Fragen mit einer Antwort darunter. Dateien landen im Ordner der Lesenotizen und überschreiben nie eine vorhandene.
- Zitate mit Fundstelle: in „Weitergeben“ einzelne Zitate anhaken und kopieren, teilen oder als Notiz speichern. Die Fundstelle gibt es voll (Autor, Titel, Auflage, Ort, Verlag, Jahr, Seite) oder kurz (Nachname, Titel, Seite), auf Wunsch mit Literatur darunter. Das Kopiersymbol neben einem Zitat nimmt nur dieses. Anführungszeichen im Zitat werden zu halben (‚…‘), Hervorhebungen fallen weg, sonst bleibt der Wortlaut.
- „Zitate, Quellen, Lesezeiten“ unter den Büchern gibt Zitate und Quellenangaben oder BibTeX für die angehakten Bücher aus, etwa die zitierten einer Arbeit, und die Lesezeiten aller gezeigten Bücher (CSV).

## Fotos scannen

In der Lesenotiz schreibt „Zitat aus Foto“ eine Buchseite ab, oder nur die markierten Stellen. Beim Anlegen und Ergänzen gibt es „Inhaltsverzeichnis scannen“. Das Ergebnis landet im Kapitelfeld und wird erst nach dem Prüfen gespeichert.

- **Über die Claude-App:** Auftrag kopieren, dort mit den Fotos senden, Antwort einfügen. Kein Schlüssel nötig.
- **Direkt:** Mit eigenem Claude-API-Schlüssel (Einstellungen des Plugins). Die ausgewählten Fotos gehen an Anthropic, sonst nichts aus dem Vault. Die Nutzung kostet API-Guthaben. Der Schlüssel liegt unverschlüsselt im Speicher des Geräts, nicht im Vault.

„Die Taufe 190?“ heißt: Die Seitenzahl war schlecht lesbar.

## Rechenweise

- Fortschritt: nach Seiten gewichtet. Angefangene Kapitel zählen mit den protokollierten Seiten, doppelt gelesene nur einmal. Haben Kapitel Unterkapitel, zählt jede Seite einmal, beim innersten.
- Mehrere Kapitel am Stück: Eine Sitzung wird nach Seiten aufgeteilt. Im Protokoll bleibt eine Zeile.
- Status „automatisch“: Sind alle Seiten eines Kapitels protokolliert, gilt es als gelesen, sonst als angefangen.
- Lesezeit: läuft weiter, wenn die App geschlossen ist. Pausen werden abgezogen. Nach drei Stunden fragt das Plugin nach, ob noch gelesen wird. Die laufende Uhr, angefangene Notizen und die Ansicht bleiben am Gerät, Einstellungen gelten für alle.
- Reisen: Eine Lesezeit gehört zu dem Tag und der Uhrzeit, die beim Start dort galten, wo du warst. Außerhalb der Zeitzone von daheim (die beim ersten Start dieser Version) steht der Versatz am Zeilenende: `- 2026-12-25 20:30 | 20 min | S. 21–40 | Taufe | UTC-05:00`. „Zuletzt gelesen“ und „Weiterlesen“ richten sich nach dem wirklichen Zeitpunkt. Ein Tag, der beim Flug über die Datumsgrenze ausfällt, unterbricht keine Lesetage in Folge.
- Themen: frei wählbar. Ein Buch mit mehreren Themen zählt in der Statistik bei jedem ganz. Groß- und Kleinschreibung ist egal.
- Lesestatus: ergibt sich aus dem Protokoll oder wird von Hand gesetzt (`lesestatus`, `fertig`, `bewertung`, `fazit` in den Eigenschaften).
- E-Books und Hörbücher (`format: E-Book` oder `Hörbuch`): Stellen in Prozent, „(ab 40 %)“ statt „(ab S. 40)“. Sie zählen in der Lesezeit, nicht bei den Seiten.
- Planen: „Heute wiederholen“ zeigt Kapitel mit `[>]` nach 1, 3, 7, 14, 30 und 60 Tagen. Termine (Prüfung, Predigt, Sitzung, Lesekreis) rechnen aus Datum und Kapiteln das Pensum pro Tag aus. Sammlungen stellen Kapitel mehrerer Bücher zu einem Thema zusammen.
- Notizen: alle Lesenotizen durchsuchen, nach Thema, Art und offenen Fragen filtern.
- Leseziele pro Tag oder Woche, für alle Bücher oder ein Thema (in der Statistik setzen und ändern, der Stand steht auch auf der Startseite).
- Zitat des Tages: jeden Tag eines aus den eigenen Lesenotizen, in den Einstellungen abschaltbar.
- Jahresrückblick (in der Statistik): fertige Bücher, Lesezeit je Monat, Themen, intensivste Kapitel.
- Termine und Sammlungen stehen als Schlagwort am Ende der Kapitelzeile, z. B. `- [ ] Taufe (ab S. 571) #sammlung/Taufe #termin/Dogmatik_I`. Datum und Leseziele stehen in der Notiz „Leseplan“ im Ordner der Lesenotizen (Eigenschaft `leseplan: true`), etwa `- 2027-01-31 | #termin/Dogmatik_I` und `- Theologie | 300 min | Woche`. `#lehrstück/…` und `#prüfung/…` aus früheren Versionen gelten weiter. Anderes hinter der Seitenangabe (`✅ 2026-12-24`, `#eigenes`, `[feld:: wert]`, `^block`) bleibt stehen.
- Römische Seiten: „(S. IX–XVIII)“. Randnummern: `format: Randnummern` und `nummern: 69` in den Eigenschaften, Kapitel mit „(Nr. 1–8)“ oder „(ab Nr. 9)“.
- Unter einer Lesenotiz stehen Datum, Bibelstelle und Stichworte: `*2026-12-24* · Röm 3,28 #Gnade`. Bibelstellen und `#Stichworte` im Text zählen auch. Die Suche nach „Röm 3“ findet „Röm 3,21–31“.
- Weiterlesen: zuerst das angefangene Kapitel, dann das nächste noch offene, dann von vorne das erste offene. Gelesenes und „nochmal lesen“ werden übersprungen.
- Fertig am: der Tag, an dem laut Protokoll die letzte fehlende Seite gelesen wurde. Späteres Nachschlagen ändert daran nichts. Ist ein Kapitel von Hand abgehakt, schreibt das Plugin das Datum beim Fertigwerden in die Eigenschaft `fertig`. Ein selbst gesetztes Datum geht immer vor.
- Restzeit (auf der Buchseite): offene Seiten mal eigenes Tempo in diesem Buch, der Tag aus der Lesezeit der letzten vier Wochen. Erst ab zwei Lesezeiten mit zusammen 30 Minuten.
- Noch einmal lesen: beginnt einen neuen Durchgang. Im Leseprotokoll steht dann `Durchgang 1, fertig am 2026-03-01 | ★★★★☆ | Fazit` und darunter die Überschrift `### Durchgang 2, begonnen am 2027-01-05`. Fortschritt und Weiterlesen zählen ab dort neu, Statistik, Kalender und Lesetage zählen alles.
- Karte je Seite: Die Minuten verteilen sich gleichmäßig auf die eingetragenen Seiten, ohne Seitenangabe auf das ganze Kapitel. Die dunkelste Stufe richtet sich nach dem 95. Perzentil.

## Entwickeln

    npm ci
    npm test
    npm run build

Für eine neue Version die Nummer in `manifest.json` erhöhen und auf `main` pushen, das Release entsteht von selbst.

`vorschau/` testet die Oberfläche im Browser gegen eine Nachbildung der Obsidian-Schnittstelle. Dafür muss Playwright vorhanden sein: `npm run vorschau`. Die Abschnitte laufen gleichzeitig und beginnen mit den Notizen aus `vorschau/staende.json`. Ändert sich absichtlich, was das Plugin schreibt: `node vorschau/pruefen.ts neu`.
