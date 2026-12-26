# Wie gerechnet wird

## Fortschritt

- **Gewicht:** nach Seiten. Angefangene Kapitel zählen mit den protokollierten Seiten, doppelt gelesene nur einmal. Haben Kapitel Unterkapitel, zählt jede Seite einmal, beim innersten.
- **Mehrere Kapitel am Stück:** Eine Lesezeit wird nach Seiten aufgeteilt. Im Protokoll bleibt eine Zeile.
- **Status „automatisch“:** Sind alle Seiten eines Kapitels protokolliert, gilt es als gelesen, sonst als angefangen. Das gilt auch für Zeilen, die du selbst ins Leseprotokoll schreibst oder einfügst: Der Haken erscheint dann in der App, in der Notiz bleibt `[ ]` stehen. Fehlt die Seitenzahl des Buchs, gilt das letzte Kapitel nur als angefangen.
- **Weiterlesen:** zuerst das angefangene Kapitel, dann das nächste noch offene, dann von vorne das erste offene. Gelesenes und „nochmal lesen“ werden übersprungen.
- **Fertig am:** der Tag, an dem laut Protokoll die letzte fehlende Seite gelesen wurde. Späteres Nachschlagen ändert daran nichts. Ist ein Kapitel von Hand abgehakt, schreibt das Plugin das Datum beim Fertigwerden in die Eigenschaft `fertig`. Ein selbst gesetztes Datum geht immer vor.
- **Noch einmal lesen:** Fortschritt und Weiterlesen zählen ab dem neuen Durchgang, Statistik, Kalender und Lesetage zählen alles. Ab dem zweiten Durchgang steht in der Übersicht und auf der Buchseite, wie oft das Buch zu Ende gelesen ist, etwa „3× gelesen“. Abgebrochene Durchgänge zählen dabei nicht.

## Zeit

- **Uhr:** läuft weiter, wenn die App geschlossen ist. Pausen werden abgezogen. Nach drei Stunden fragt das Plugin, ob du noch liest.
- **Über Mitternacht:** zählt als Lesetag für beide Tage.
- **Reisen:** Eine Lesezeit gehört zu dem Tag und der Uhrzeit, die beim Start dort galten, wo du warst. „Zuletzt gelesen“ und „Weiterlesen“ richten sich nach dem wirklichen Zeitpunkt. Ein Tag, der beim Flug über die Datumsgrenze ausfällt, unterbricht keine Lesetage in Folge.
- **Restzeit:** offene Seiten mal dein Tempo in diesem Buch, der Tag aus der Lesezeit der letzten vier Wochen. Erst ab zwei Lesezeiten mit zusammen 30 Minuten.
- **E-Books und Hörbücher:** zählen in der Lesezeit, nicht bei den Seiten.

## Planen

- **Heute wiederholen:** Kapitel mit „nochmal lesen“ nach 1, 3, 7, 14, 30 und 60 Tagen. Der Abstand zählt ab dem Tag, an dem die letzte Seite des Kapitels gelesen war. Ein nur angefangenes Kapitel bleibt fällig.
- **Termine:** offene Seiten der zugeordneten Kapitel, geteilt durch die Tage bis zum Datum. Bibelteile werden nach Versen auf die Tage davor verteilt, jeden Tag neu. Gelesen ist, was seit dem Datum „Gelesenes zählt ab“ im Leseprotokoll der Bibel steht.

## Bibel

- **Gelesen:** Ein Kapitel zählt ab 90 % seiner Verse, auch wenn sie sich auf mehrere Einträge verteilen. Darunter ist es angelesen. Der Spielraum gleicht aus, dass Übersetzungen Verse verschieden zählen. Zweimal am selben Tag gelesen zählt zweimal.
- **Strichliste:** Zählt bei „Wie oft“ zusätzlich zum Leseprotokoll, und alle Zeilen zählen zusammen: „NT 2×“ und „Röm 5×“ sind sieben Mal Römer. Ohne Datum zählt sie nicht für Leseplan, Lesetage und „Dieses Jahr“. Bei „Wann zuletzt“ gilt sie als länger her. Einzelne Verse machen das Kapitel nur angelesen, egal wie oft.
- **Leseplan:** Die Kapitel werden so auf die Tage verteilt, dass jeder ähnlich viele Verse hat. Kapitel bleiben ganz. Gibt es weniger Kapitel als Tage, bleiben Tage ohne Lesung. Für den Plan zählt, was ab seinem ersten Tag gelesen ist, egal wo du es einträgst. Bei eigener Auswahl schlägt das Plugin ein Ende vor, mit etwa drei Kapiteln am Tag wie bei der Bibel in einem Jahr, bis du selbst eines angibst.
- **Rückstand:** offene Kapitel vergangener Tage. „Rest neu verteilen“ teilt alles Offene auf die Tage von heute bis zum Ende auf.
- **Farben:** feste Stufen, damit eine Farbe immer dasselbe heißt. „Wie oft“ 1, 2, 3 und ab 4 Mal, „Wann zuletzt“ bis 30 Tage, 3 Monate, 1 Jahr und länger her, bei Tagen und Lesenotizen 1, 2–3, 4–6 und ab 7.
- **Umfang:** 66 Bücher mit 1189 Kapiteln. Die Spätschriften kommen in den Einstellungen dazu.
- **Zeittafel:** Traditionelle Datierung mit Auszug 1446 v. Chr. Mosebücher, Geschichtsbücher, Evangelien und Apostelgeschichte stehen dort, wovon sie erzählen, alle anderen dort, wo sie entstanden sind, Propheten samt ihrem Wirken. „Nur Entstehung“ zeigt es für alle. Diese Aufteilung folgt der Zeittafel der Elberfelder Studienbibel. Die Jahre stammen aus der MacArthur Study Bible ([Bücherliste](https://www.gty.org/library/questions/QA176/when-were-the-bible-books-written)) und der ESV Global Study Bible ([Altes Testament](https://www.esv.org/resources/esv-global-study-bible/chart-06-historical-intro/), [Neues Testament](https://www.esv.org/resources/esv-global-study-bible/chart-40-00-nt-timeline/)), bei Spätschriften aus den [Einleitungen der New American Bible](https://bible.usccb.org/bible). Nennen die ersten beiden verschiedene Jahre, umfasst der Balken meist beide. Viele Jahre sind ungefähr.
- **Getrennt von den Büchern:** Bibellesen zählt nicht in Lesezeit, Leseziele und Lesetage der Bücher.

## Statistik

- **Themen:** Ein Buch mit mehreren Themen zählt bei jedem ganz. Groß- und Kleinschreibung ist egal.
- **Farbkarte je Seite:** Die Minuten verteilen sich gleichmäßig auf die eingetragenen Seiten, ohne Seitenangabe auf das ganze Kapitel. Die dunkelste Stufe richtet sich nach dem 95. Perzentil.
