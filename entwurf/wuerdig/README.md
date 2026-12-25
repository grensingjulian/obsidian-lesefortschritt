# Würdiger Umbau (Vorlage, auf Basis von 0.11.0)

`umbau.patch` lässt sich mit `git apply` auf 0.11.0 (`446ecbc`) anwenden. Typprüfung und Unit-Tests laufen durch, die Oberfläche wurde im echten Obsidian 1.16.2 in der Handy-Ansicht angesehen.

- Eine Farbe: dunkles Rot für Knöpfe und Intensität, sonst Schwarz und Grau. Blau und Obsidians Akzentfarbe entfallen im Plugin und in seinen Dialogen (`Fenster` in `bausteine.ts`).
- Linien statt Kästen, Buchtitel und Zahlen in Serifenschrift, vier Reiter statt Auswahlfeld.
- Startseite: aktuelles Buch mit „Lesen“, Lesetage in Folge, Ziele als Zeilen, im Dezember und Jänner der Hinweis auf den Jahresrückblick.
- Statistik: Lesekalender mit Titelbildern, Antippen zeigt den Tag.
- „Wann ich lese“ als beschriftete Säulen statt Farbraster. „Themen im Verlauf“ entfällt.
- Termine: das nächste Kapitel hat einen beschrifteten Knopf „Lesen“.

Nach einer kritischen Durchsicht geändert:

- Lesen über Mitternacht zählt in Reihe und Kalender für beide Tage (`minutenJeTag`), wie schon bei den Zielen.
- Ein Kalendertag klappt unter seiner Woche auf. Das meistgelesene Buch steht groß, weitere als „+2“.
- Termine zeigen alle ihre Kapitel mit Status, auch nach dem Datum. Der nächste Termin steht auf der Startseite.
- Ein neues Leseziel überschreibt kein vorhandenes mehr.
- Suchfeld über den Büchern ab acht Büchern.
- Schriftgrößen folgen der Texteinstellung von Obsidian.
- Beim Neuzeichnen bleibt der Tastaturfokus auf demselben Knopf.
- „Lesezeit beenden“: Buchtitel und „Bis Seite“ oben, Knöpfe immer sichtbar.

Achtung: `main` ist inzwischen bei 0.12.0 mit eigenem Aufbau (Startseite, Reiter je Buch, Lesebildschirm). Der Patch passt dort nicht mehr direkt und dient nur als Vorlage für einzelne Teile.

Offen: `vorschau/pruefen.ts` ist noch nicht an die neue Oberfläche angepasst. Die Stile stehen als Block am Ende von `styles.css` und sollten mit den alten Regeln zusammengeführt werden.
