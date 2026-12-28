# Wie die Notizen aufgebaut sind

Alles, was das Plugin weiß, steht lesbar in deinen Notizen. Du darfst sie von Hand ändern.

## Buch

    ---
    lesebuch: true
    autor: "Muster, Eva"
    isbn: "9783000000003"
    seiten: 710
    themen: ["Theologie", "Dogmatik"]
    titelbild: "Titelbild 9783000000003.jpg"
    ---
    ## Teil 1
    - [ ] Einleitung (ab S. 9)
    - [ ] Gotteslehre (ab S. 33)

    ## Leseprotokoll
    - 2026-12-24 20:15 | 35 min | S. 9–20 | Teil 1 › Einleitung

### Kapitel

- `[ ]` offen, `[/]` angefangen, `[x]` gelesen, `[>]` nochmal lesen.
- „(ab S. 9)“ reicht bis zum nächsten Kapitel, „(S. 9–32)“ ist ein fester Bereich, „(S. IX–XVIII)“ sind römische Seiten.
- Am besten über „Bearbeiten“ umbenennen, dann bleibt das Leseprotokoll stimmig. Wer es in der Notiz tut, ändert den Namen auch dort.
- Eigene Aufgaben zählen nicht als Kapitel, wenn sie nach dem Leseprotokoll oder unter einer Überschrift wie „Aufgaben“ oder „To-do“ stehen, eine Frist (📅) haben oder mit `#aufgabe` markiert sind. Zeilen mit Seitenangabe sind immer Kapitel, außer mit `#aufgabe`.
- Termine und Sammlungen stehen als Schlagwort am Ende der Zeile: `- [ ] Taufe (ab S. 571) #sammlung/Taufe #termin/Dogmatik_I`. `#lehrstück/…` und `#prüfung/…` aus früheren Versionen gelten weiter. Anderes hinter der Seitenangabe (`✅ 2026-12-24`, `#eigenes`, `[feld:: wert]`, `^block`) bleibt stehen.

### Eigenschaften

| Eigenschaft | Bedeutung |
| --- | --- |
| `titel`, `untertitel` | Nur nötig, wenn der Titel Zeichen enthält, die im Dateinamen nicht erlaubt sind (: oder ?) |
| `autor` | „Muster, Eva“, mehrere mit Strichpunkt: „Muster, Eva; Beispiel, Max“. Herausgeber mit „(Hg.)“ dahinter |
| `auflage`, `ort`, `verlag`, `jahr`, `isbn` | Quellenangabe |
| `seiten` | Letzte Seite, die zählt |
| `format` | `E-Book` oder `Hörbuch`: Stellen in Prozent, „(ab 40 %)“. `Randnummern` mit `nummern: 69`: „(Nr. 1–8)“ oder „(ab Nr. 9)“ |
| `themen` | Beliebig viele |
| `lesestatus`, `fertig`, `bewertung`, `fazit` | Von Hand gesetzter Stand |

Aufsätze und Beiträge haben außerdem `werkart` (Aufsatz oder Beitrag), `zeitschrift`, `jahrgang`, `heft`, `sammelband`, `herausgeber`, `seitenspanne` und `doi`.

### Leseprotokoll

Eine Zeile je Lesezeit: Beginn, Dauer, Seiten, Kapitel. Außerhalb der Zeitzone von daheim steht der Abstand zur Weltzeit am Ende:

    - 2026-12-25 20:30 | 20 min | S. 21–40 | Taufe | UTC-05:00

Wer ein Buch noch einmal liest, bekommt einen neuen Durchgang:

    Durchgang 1, fertig am 2026-03-01 | ★★★★☆ | Fazit

    ### Durchgang 2, begonnen am 2027-01-05

## Lesenotizen

Zu jedem Buch gehört eine Notiz im Ordner der Lesenotizen. Unter jedem Eintrag stehen Datum, Bibelstelle und Stichworte: `*2026-12-24* · Röm 3,28 #Gnade`. Bibelstellen und `#Stichworte` im Text zählen auch, die Suche nach „Röm 3“ findet „Röm 3,21–31“.

Bei einer Definition steht der Begriff in der ersten Zeile, die Erklärung darunter. Karteikarten entstehen aus Definitionen und aus abgehakten Fragen mit einer Antwort darunter.

„Die Taufe 190?“ nach einem Scan heißt: Die Seitenzahl war schlecht lesbar.

## Leseplan

Termine und Leseziele stehen in der Notiz „Leseplan“ im Ordner der Lesenotizen (Eigenschaft `leseplan: true`):

    ## Termine
    - 2027-01-31 | #termin/Dogmatik_I
    - 2027-02-15 | #termin/Hauskreis | Bibel ab 2027-01-02: Röm 1–8; 1 Tim

    ## Leseziele
    - Theologie | 300 min | Woche

Hinter „Bibel“ stehen Bibelteile, die zum Termin gehören. Es zählt, was ab dem Datum gelesen ist, ohne Datum alles.

## Bibellesen

Gelesenes und Lesepläne stehen in der Notiz „Bibellesen“ im Ordner der Lesenotizen (Eigenschaft `bibellesen: true`). Sie entsteht mit dem ersten Eintrag:

    ## Lesepläne
    - Bibel in einem Jahr | 2027-01-01 bis 2027-12-31 | Gen–Offb
    - Beide Testamente | 2027-01-01 bis 2027-12-31 | Gen–Mal + Mt–Offb | neu verteilt ab 2027-03-01

    ## Leseprotokoll
    - 2026-12-24 | Röm 3–5; Ps 23 | 20 min
    - 2026-12-25 | Joh 1,1–18
    - 2026-12-26 | Röm 6 | 10 min | Elberfelder

    ## Strichliste
    - Röm | 5×
    - Ps 23 | ||||
    - Mt–Offb | 2× in der alten Bibel

- Minuten und Übersetzung sind freiwillig. Ein Buchname allein („Röm“) meint das ganze Buch.
- Die Strichliste ist für früher Gelesenes ohne Datum, als Zahl oder mit Strichen. Was hinter der Zahl steht, bleibt.
- Im Plan heißt Strichpunkt nacheinander und Plus nebeneinander: „Gen–Mal + Mt–Offb“ gibt jeden Tag etwas aus beiden Testamenten.
- Zeilen, die das Plugin nicht lesen kann, bleiben stehen und werden im Bereich „Bibel“ genannt.

### Bibelnotizen

Notizen zur Bibel stehen in einer eigenen Notiz „Bibelnotizen“ im selben Ordner (Eigenschaft `bibelnotizen: true`), geordnet nach Stelle:

    ## Röm · Frage

    - [ ] Warum schreibt Paulus an eine Gemeinde, die er nicht kennt?

    *2026-12-24*

    ## Röm 3,28 · Zitat · Elberfelder

    > Denn wir urteilen, dass der Mensch durch Glauben gerechtfertigt wird

    (Röm 3,28, Elberfelder)

    *2026-12-24* #Gnade

- Die Stelle darf ein Vers, ein Kapitel oder ein ganzes Buch sein. „Ohne Stelle“ geht auch.
- Dahinter stehen die Art (wie bei Büchern) und, wenn angegeben, die Übersetzung.

## Dateien

Titelbilder und Fotos liegen dort, wo Obsidian auch sonst Anhänge ablegt. Ausgaben wie Zusammenfassungen und Karteikarten landen im Ordner der Lesenotizen und überschreiben nie eine vorhandene Datei.
