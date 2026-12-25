# Würdiger Umbau (Vorlage, auf Basis von 0.11.0)

`umbau.patch` lässt sich mit `git apply` auf 0.11.0 (`446ecbc`) anwenden. Typprüfung und Unit-Tests laufen durch, die Oberfläche wurde im echten Obsidian 1.16.2 in der Handy-Ansicht angesehen.

- Eine Farbe: dunkles Rot für Knöpfe und Intensität, sonst Schwarz und Grau. Blau und Obsidians Akzentfarbe entfallen im Plugin und in seinen Dialogen (`Fenster` in `bausteine.ts`).
- Linien statt Kästen, Buchtitel und Zahlen in Serifenschrift, vier Reiter statt Auswahlfeld.
- Startseite: aktuelles Buch mit „Lesen“, Lesetage in Folge, Ziele als Zeilen, im Dezember und Jänner der Hinweis auf den Jahresrückblick.
- Statistik: Lesekalender mit Titelbildern, Antippen zeigt den Tag.
- „Wann ich lese“ als beschriftete Säulen statt Farbraster. „Themen im Verlauf“ entfällt.
- Termine: das nächste Kapitel hat einen beschrifteten Knopf „Lesen“.

Offen: `vorschau/pruefen.ts` ist noch nicht an die neue Oberfläche angepasst. Die Stile stehen als Block am Ende von `styles.css` und sollten mit den alten Regeln zusammengeführt werden.
