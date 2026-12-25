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
- **Termine:** offene Seiten der zugeordneten Kapitel, geteilt durch die Tage bis zum Datum.

## Statistik

- **Themen:** Ein Buch mit mehreren Themen zählt bei jedem ganz. Groß- und Kleinschreibung ist egal.
- **Farbkarte je Seite:** Die Minuten verteilen sich gleichmäßig auf die eingetragenen Seiten, ohne Seitenangabe auf das ganze Kapitel. Die dunkelste Stufe richtet sich nach dem 95. Perzentil.
