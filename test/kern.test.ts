import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../src/kern.ts';
import * as aw from '../src/auswertung.ts';
import { bearbeiteKapitel, liesInhalt, neueNotiz, type KapitelEdit } from '../src/inhalt.ts';

const NOTIZ = `---
lesebuch: true
---
## § 1 Prolegomena
- [x] Einleitung (S. 1–20)
- [/] Schrift | Tradition (S. 21-60)
## § 7 Christologie
- [ ] Einleitung (S. 400–409)
- [>] Bekenntnis (1530)

## Leseprotokoll

- 2026-12-23 23:30 | 60 min | S. 21–30 | § 1 Prolegomena › Schrift | Tradition
- 2026-12-24 08:00 | 30 min | S. 26–40 | § 1 Prolegomena › Schrift | Tradition
- kaputt

## Notizen
- [ ] Exkurs (S. 500–509)
- [ ] Buch zurückgeben
`;

test('liest Abschnitte, Seiten und Protokoll', () => {
  const b = k.parseBuch(NOTIZ);
  assert.deepEqual(b.abschnitte.map((a) => a.id), ['§ 1 Prolegomena › Einleitung', '§ 1 Prolegomena › Schrift | Tradition',
    '§ 7 Christologie › Einleitung', '§ 7 Christologie › Bekenntnis (1530)', 'Notizen › Exkurs']);
  assert.deepEqual(b.abschnitte[1]!.seiten, { von: 21, bis: 60 });
  assert.equal(b.abschnitte[3]!.seiten, null);
  assert.equal(b.sitzungen.length, 2);
  assert.deepEqual(b.fehlerhaft, ['- kaputt']);
});

test('Fortschritt zählt mehrfach gelesene Seiten einmal und gewichtet nach Seiten', () => {
  const w = k.werte(k.parseBuch(NOTIZ));
  assert.equal(w[1]!.anteil, 0.5);
  assert.equal(w[1]!.minuten, 90);
  const ersatz = 80 / 4;
  assert.ok(Math.abs(k.fortschritt(w) - (20 + 20 + ersatz) / (80 + ersatz)) < 1e-9);
  assert.equal(k.fortschritt([]), 0);
});

test('Status ändern trifft genau eine Zeile, auch bei gleichen Titeln', () => {
  const neu = k.setzeStatus(NOTIZ, '§ 7 Christologie › Einleitung', 'x');
  assert.equal(neu, NOTIZ.replace('- [ ] Einleitung', '- [x] Einleitung'));
  assert.throws(() => k.setzeStatus(NOTIZ, 'gibt es nicht', 'x'));
});

test('Sitzung landet im Protokoll und wird wieder gelesen', () => {
  const s: k.Sitzung = { datum: '2026-12-24', zeit: '20:15', minuten: 35, seiten: { von: 400, bis: 405 }, abschnitt: '§ 7 Christologie › Einleitung' };
  const neu = k.trageEin(NOTIZ, s);
  const ohneZeile = (t: string) => k.parseBuch(t).sitzungen.map(({ zeile: _, ...x }) => x);
  assert.deepEqual(ohneZeile(neu).at(-1), s);
  assert.ok(neu.includes('\n\n## Notizen\n- [ ] Exkurs (S. 500–509)'));
  assert.deepEqual(ohneZeile(k.trageEin('- [ ] A', { ...s, seiten: null, abschnitt: 'A' })), [{ ...s, seiten: null, abschnitt: 'A' }]);
});

test('Lesezeit wird an Mitternacht geteilt', () => {
  const s = k.parseBuch(NOTIZ).sitzungen;
  assert.deepEqual([...aw.minutenJeTag(s)], [['2026-12-23', 30], ['2026-12-24', 60]]);
  const r = aw.wochenraster(s);
  assert.equal(r[2]![7], 30); // Mittwoch 21–24
  assert.equal(r[3]![0], 30); // Donnerstag 0–3
  assert.equal(r[3]![2], 30);
});

test('Intensität', () => {
  const w = k.werte(k.parseBuch(NOTIZ))[1]!;
  assert.equal(aw.intensitaet(w, 'proSeite'), 90 / 40);
  assert.equal(aw.intensitaet(w, 'gesamt'), 90);
  assert.deepEqual([0, 1, 26, 100, null].map((v) => aw.stufe(v, 100)), [0, 1, 2, 4, 0]);
});

test('neue Notiz aus Gliederung', () => {
  const b = k.parseBuch(neueNotiz('# § 1\nA (S. 1–5)\n\n- B\n# § 2\n- [ ] A'));
  assert.deepEqual(b.abschnitte.map((a) => a.id), ['§ 1 › A', '§ 1 › B', '§ 2 › A']);
});

test('ungültige Daten werden gemeldet, Monatswechsel stimmt', () => {
  const b = k.parseBuch('## Leseprotokoll\n- 2026-02-31 10:00 | 5 min | – | A\n- 2026-02-01 25:00 | 5 min | – | A');
  assert.equal(b.fehlerhaft.length, 2);
  assert.deepEqual(aw.letzteTage('2026-03-01', 2), ['2026-02-28', '2026-03-01']);
});

test('Seitenkarte zählt je Seite, auch über Abschnittsgrenzen', () => {
  const b = k.parseBuch(`## § 1
- [ ] A (S. 1–4)
- [ ] B (S. 5–8)
- [ ] C
## Leseprotokoll
- 2026-12-01 10:00 | 40 min | S. 3–6 | § 1 › A
- 2026-12-02 10:00 | 10 min | S. 5 | § 1 › B
- 2026-12-03 10:00 | 8 min | – | § 1 › B
- 2026-12-04 10:00 | 20 min | S. 8–9 | § 1 › B
- 2026-12-05 10:00 | 7 min | – | § 1 › C`);
  const s = aw.seitenkarte(b)!;
  assert.deepEqual(s.minuten, [0, 0, 10, 10, 22, 12, 2, 12]);
  assert.deepEqual([s.bloecke[0]!.von, s.bloecke[0]!.bis, s.max, s.geschaetzt, s.ohne], [1, 8, 22, 1, 17]);
  assert.equal(s.minuten.reduce((x, y) => x + y) + s.ohne, 85);
  assert.deepEqual(aw.laeufe([0, 0, 5]), [{ ab: 0, laenge: 2, wert: 0 }, { ab: 2, laenge: 1, wert: 5 }]);
  assert.equal(k.abschnittZuSeite(b, 5)!.titel, 'B');
  assert.equal(k.abschnittZuSeite(b, 99), null);
});

test('eine Ausreißerseite lässt die Karte nicht verblassen', () => {
  const b = k.parseBuch(`- [ ] A (S. 1–100)
## Leseprotokoll
- 2026-12-01 10:00 | 200 min | S. 1–100 | A
- 2026-12-01 20:00 | 300 min | S. 7 | A`);
  assert.equal(aw.seitenkarte(b)!.max, 2);
  assert.equal(aw.seitenkarte(k.parseBuch('- [ ] A')), null);
});

const ROMAN = `## Teil 1
- [ ] Kap 1 (S. 1–20)
- [ ] Kap 2 (S. 21–60)
- [ ] Kap 3 (S. 61–90)
- [ ] Anhang
`;
const sitzung = (von: number, bis: number, minuten: number, abschnitt: string, zeit = '10:00'): k.Sitzung =>
  ({ datum: '2026-12-01', zeit, minuten, seiten: { von, bis }, abschnitt: `Teil 1 › ${abschnitt}` });
const status = (t: string) => k.parseBuch(t).abschnitte.map((a) => a.status).join('');

test('Sitzung über Kapitelgrenzen wird nach Seiten geteilt', () => {
  const b = k.parseBuch(k.trageEin(ROMAN, sitzung(51, 70, 40, 'Kap 2')));
  assert.deepEqual(k.werte(b).map((w) => w.minuten), [0, 20, 20, 0]);
  assert.deepEqual(k.werte(b).map((w) => w.anteil), [0, 0.25, 10 / 30, 0]);
  // Seiten hinter dem letzten Kapitel gehen nicht verloren, auch nicht bei Tippfehlern
  assert.deepEqual([...k.verteile(b, sitzung(89, 92, 40, 'Kap 3'))], [['Teil 1 › Kap 3', { seiten: 4, minuten: 40 }]]);
  assert.equal(k.verteile(b, sitzung(1, 999999999, 10, 'Kap 1')).size, 3);
  // Abschnitt ohne Seiten behält alles; umbenannter Abschnitt wird über die Seiten gefunden
  assert.deepEqual([...k.verteile(b, sitzung(1, 5, 10, 'Anhang')).keys()], ['Teil 1 › Anhang']);
  assert.deepEqual([...k.verteile(b, sitzung(1, 5, 10, 'weg')).keys()], ['Teil 1 › Kap 1']);
});

test('gemeinsame Seite gehört dem eingetragenen Abschnitt', () => {
  const b = k.parseBuch('- [ ] A (S. 1–10)\n- [ ] B (S. 10–20)');
  const s = { ...sitzung(9, 11, 30, ''), abschnitt: 'A' };
  assert.deepEqual([...k.verteile(b, s)], [['A', { seiten: 2, minuten: 20 }], ['B', { seiten: 1, minuten: 10 }]]);
  assert.equal(k.verteile(b, { ...s, abschnitt: 'B' }).get('B')!.minuten, 20);
});

test('Buchen setzt den Status aller berührten Kapitel', () => {
  let t = k.bucheSitzung(ROMAN, sitzung(1, 30, 60, 'Kap 1'), null);
  assert.equal(status(t), 'x/  ');
  t = k.bucheSitzung(t, sitzung(31, 60, 60, 'Kap 2', '11:00'), null);
  assert.equal(status(t), 'xx  ');
  assert.equal(status(k.bucheSitzung(t, sitzung(1, 5, 5, 'Kap 1', '12:00'), '>')), '>x  ');
  assert.equal(status(k.bucheSitzung(ROMAN, { ...sitzung(1, 1, 5, 'Anhang'), seiten: null }, null)), '   /');
});

test('Weiterlesen', () => {
  assert.deepEqual([k.weiterlesen(k.parseBuch(ROMAN))!.seite, k.weiterlesen(k.parseBuch(ROMAN))!.neu], [1, true]);
  const t = k.trageEin(k.trageEin(ROMAN, sitzung(1, 20, 30, 'Kap 1', '20:00')), sitzung(61, 65, 30, 'Kap 3', '08:00'));
  const b = k.parseBuch(t); // die spätere Uhrzeit zählt, nicht die Reihenfolge im Text
  assert.deepEqual([k.weiterlesen(b)!.seite, k.weiterlesen(b)!.abschnitt.titel], [21, 'Kap 2']);
  assert.deepEqual(b.abschnitte.map((a) => k.weiterIn(b, a)), [1, 21, 66, null]);
  // Am Ende des Buchs geht es zu dem, was noch offen ist
  const ende = k.weiterlesen(k.parseBuch(k.trageEin(ROMAN, sitzung(80, 90, 30, 'Kap 3'))))!;
  assert.deepEqual([ende.seite, ende.abschnitt.titel, ende.neu], [null, 'Anhang', false]);
  assert.deepEqual([k.weiterlesen(k.parseBuch('- [ ] ohne Seiten'))!.seite, k.weiterlesen(k.parseBuch('- [x] ohne Seiten'))], [null, null]);
});

test('Kapitel bearbeiten zieht das Protokoll nach', () => {
  const alt = `---
lesebuch: true
seiten: 100
---
## Teil 1
- [x] A (ab S. 1)
- [/] B (S. 20–40)
- [ ] C (ab S. 41)
## Leseprotokoll

- 2026-12-01 10:00 | 30 min | – | Teil 1 › A
- 2026-12-02 10:00 | 20 min | S. 20–25 | Teil 1 › B
- 2026-12-03 10:00 | 10 min | S. 50 | Teil 1 › C
`;
  const e = (id: string, titel: string, von: number | null, weg = false): KapitelEdit => ({ id: `Teil 1 › ${id}`, titel, von, weg });
  const { text, ids } = bearbeiteKapitel(alt, [e('A', 'A | neu', 1), e('B', 'B', 22), e('C', 'C', 41, true), { id: null, titel: 'Kapitel 3', von: 60, weg: false }], new Map([['Teil 1', 'Part I']]));
  const b = k.parseBuch(text);
  assert.deepEqual(b.abschnitte.map((a) => [a.id, a.status, a.seiten!.von, a.seiten!.bis]),
    [['Part I › A | neu', 'x', 1, 21], ['Part I › B', '/', 22, 40], ['Part I › Kapitel 3', ' ', 60, 100]]);
  assert.deepEqual(b.sitzungen.map((s) => s.abschnitt), ['Part I › A | neu', 'Part I › B', 'Teil 1 › C']);
  assert.equal(ids.get('Teil 1 › A'), 'Part I › A | neu');
  // Ohne Änderungen bleibt die Datei Zeichen für Zeichen gleich
  assert.equal(bearbeiteKapitel(alt, [e('A', 'A', 1), e('B', 'B', 20), e('C', 'C', 41)], new Map()).text, alt);
  // Namen tauschen vermischt die Lesezeiten nicht
  const t = k.parseBuch(bearbeiteKapitel(alt, [e('A', 'B', 1), e('B', 'A', 20)], new Map()).text);
  assert.deepEqual(t.sitzungen.slice(0, 2).map((s) => s.abschnitt), ['Teil 1 › B', 'Teil 1 › A']);
});

test('Monate', () => {
  assert.deepEqual(aw.letzteMonate('2026-02-10', 3), ['2025-12', '2026-01', '2026-02']);
  assert.deepEqual([...aw.jeMonat(new Map([['2026-01-01', 5], ['2026-01-31', 6], ['2026-02-01', 1]]))], [['2026-01', 11], ['2026-02', 1]]);
});

test('Uhr mit Pausen und Nachfrage', () => {
  const min = 60000;
  let u: k.Lauf = { start: 1000 * min };
  assert.equal(k.gelaufen(u, 1010 * min), 10 * min);
  u = k.pauseUmschalten(u, 1010 * min);
  assert.equal(k.gelaufen(u, 5000 * min), 10 * min);
  assert.equal(k.zuLang(u, 5000 * min), false);
  u = k.pauseUmschalten(u, 1040 * min);
  assert.equal(k.gelaufen(u, 1045 * min), 15 * min);
  u = k.pauseUmschalten(k.pauseUmschalten(u, 1045 * min), 1050 * min);
  assert.equal(k.gelaufen(u, 1050 * min), 15 * min);
  assert.deepEqual([k.zuLang(u, 1214 * min), k.zuLang(u, 1215 * min)], [false, true]);
  assert.equal(k.zuLang({ ...u, bestaetigt: 180 * min }, 1300 * min), false);
  assert.equal(k.gelaufen(u, 0), 0); // verstellte Geräteuhr
});

test('Themen lesen, vereinheitlichen und zuordnen', () => {
  assert.deepEqual(k.liesThemen('Theologie, #Biografie;; theologie,  Neue   Zeit '), ['Theologie', 'Biografie', 'Neue Zeit']);
  assert.deepEqual(k.liesThemen(['A, B', 7, null]), ['A', 'B', '7']);
  assert.deepEqual(k.liesThemen(undefined), []);
  assert.deepEqual(k.gleicheSchreibweise([['theologie'], ['Theologie', 'Ethik'], ['Theologie'], []]), [['Theologie'], ['Theologie', 'Ethik'], ['Theologie'], []]);
  const s = (minuten: number): k.Sitzung => ({ datum: '2026-12-24', zeit: '20:00', minuten, seiten: null, abschnitt: 'x' });
  const r = k.jeThema([{ themen: ['A', 'B'], sitzungen: [s(10)] }, { themen: ['A'], sitzungen: [s(5)] }, { themen: [], sitzungen: [s(3)] }]);
  assert.deepEqual([...r].map(([t, x]) => [t, x.reduce((n, y) => n + y.minuten, 0)]), [['A', 15], ['B', 10], [k.OHNE_THEMA, 3]]);
  assert.match(neueNotiz('', { themen: ['A', 'B: C'] }), /themen: \["A","B: C"\]/);
  assert.doesNotMatch(neueNotiz('', { themen: [] }), /themen/);
});

const korrektur = `---
seiten: 40
---
- [ ] A (ab S. 1)
- [ ] B (ab S. 21)
- [x] C (S. 41–50)

## Leseprotokoll
`;
const am = (tag: number, von: number, bis: number, abschnitt: string, minuten = 20): k.Sitzung => ({ datum: `2026-12-${String(tag).padStart(2, '0')}`, zeit: '20:00', minuten, seiten: { von, bis }, abschnitt });
const stati = (t: string) => k.parseBuch(t).abschnitte.map((a) => a.status).join('');

test('Lesezeit ändern und löschen zieht den Status nach', () => {
  let t = k.bucheSitzung(k.bucheSitzung(korrektur, am(1, 1, 20, 'A'), null), am(2, 21, 25, 'B'), null);
  assert.equal(stati(t), 'x/x');
  const [a, b] = k.parseBuch(t).sitzungen;
  t = k.aendereSitzung(t, a!, { ...am(1, 1, 12, 'A', 15) });
  assert.equal(stati(t), '/' + '/x');
  assert.match(t, /2026-12-01 20:00 \| 15 min \| S\. 1–12 \| A/);
  t = k.aendereSitzung(t, b!, null);
  assert.equal(stati(t), '/ x');
  assert.equal(k.parseBuch(t).sitzungen.length, 1);
  assert.throws(() => k.aendereSitzung(t, b!, null), /inzwischen geändert/);
  // In ein anderes Kapitel verschieben
  t = k.aendereSitzung(t, k.parseBuch(t).sitzungen[0]!, am(1, 21, 40, 'B'));
  assert.equal(stati(t), ' xx');
  // Von Hand auf „gelesen“ gesetzt bleibt gelesen, obwohl nur ein Teil protokolliert ist
  t = k.setzeStatus(k.trageEin(korrektur, am(3, 1, 5, 'A')), 'A', 'x');
  assert.equal(stati(k.aendereSitzung(t, k.parseBuch(t).sitzungen[0]!, null)), 'x x');
});

test('gleiche Einträge: es ändert sich genau der angetippte', () => {
  const t = k.trageEin(k.trageEin(k.trageEin(korrektur, am(1, 1, 2, 'A')), am(2, 3, 4, 'A')), am(1, 1, 2, 'A'));
  const neu = k.parseBuch(k.aendereSitzung(t, k.parseBuch(t).sitzungen[2]!, am(5, 9, 9, 'A'))).sitzungen;
  assert.deepEqual(neu.map((x) => x.datum), ['2026-12-01', '2026-12-02', '2026-12-05']);
});

test('E-Book in Prozent: anlegen, buchen, umbenennen, nicht als Seiten zählen', () => {
  let t = neueNotiz('# Teil\nEins 1\nZwei 40 %\nAnhang', { format: 'E-Book', seiten: 300 });
  assert.match(t, /format: "E-Book"\n---[\s\S]*Eins \(ab 1 %\)\n- \[ \] Zwei \(ab 40 %\)\n- \[ \] Anhang\n/);
  assert.doesNotMatch(t, /seiten/);
  t = k.bucheSitzung(t, { ...am(1, 30, 45, 'Teil › Eins'), seiten: { von: 30, bis: 45, einheit: '%' } }, null);
  assert.match(t, /\| 30–45 % \| Teil › Eins/);
  const b = k.parseBuch(t);
  assert.deepEqual(b.abschnitte.map((a) => a.seiten), [{ von: 1, bis: 39, einheit: '%' }, { von: 40, bis: 100, einheit: '%' }, null]);
  assert.equal(k.weiterlesen(b)!.seite, 46);
  assert.equal(aw.seitenJeTag(b.sitzungen).size, 0);
  const u = bearbeiteKapitel(t, [{ id: 'Teil › Zwei', titel: 'Zwei neu', von: 41, weg: false }], new Map());
  assert.match(u.text, /Zwei neu \(ab 41 %\)/);
  assert.match(neueNotiz('', { format: 'Hörbuch' }), /Ganzes Buch \(ab 1 %\)/);
  // In gedruckten Büchern bleibt ein Prozentzeichen Teil des Titels
  assert.equal(k.parseBuch('- [ ] Zinsen (5 %) (ab S. 3)').abschnitte[0]!.titel, 'Zinsen (5 %)');
});

test('Lesestatus', () => {
  const s = k.parseBuch(k.trageEin('- [x] A (S. 1–9)', am(4, 1, 2, 'A'))), leer = k.parseBuch('- [ ] A');
  assert.deepEqual(k.lesestand('', '', leer, 0), { stand: 'Will ich lesen', vonHand: false, fertig: '' });
  assert.equal(k.lesestand('Will ich lesen', '', s, 0.1).stand, 'Lese ich');
  assert.deepEqual(k.lesestand('', '', s, 1), { stand: 'Fertig', vonHand: false, fertig: '2026-12-04' });
  assert.deepEqual(k.lesestand('Fertig', '2026-12-09', s, 0.4), { stand: 'Fertig', vonHand: true, fertig: '2026-12-09' });
  assert.equal(k.lesestand('Pausiert', '2026-12-09', s, 0.4).fertig, '');
  assert.equal(k.lesestand('Unsinn', '', s, 0.4).stand, 'Lese ich');
});

test('Römische Seiten: lesen, zählen, Karte ohne Lücke', () => {
  assert.deepEqual(['IX', 'xviii', '12', 'mild', 'IIII', 'Civil', '', '0'].map(k.liesZahl), [-991, -982, 12, NaN, NaN, NaN, NaN, NaN]);
  assert.equal(k.zahlText(-991), 'IX');
  const t = neueNotiz('Vorwort IX\nEinleitung XIII–XVIII\n# Teil II\nAnfang 1\nJohannes Paul II\nSchluss 21', { seiten: 40 });
  assert.match(t, /- \[ \] Vorwort \(ab S\. IX\)\n- \[ \] Einleitung \(S\. XIII–XVIII\)[\s\S]*- \[ \] Johannes Paul II\n/);
  let b = k.parseBuch(t);
  assert.deepEqual(b.abschnitte.map((a) => k.seitenText(a.seiten)), ['S. IX–XII', 'S. XIII–XVIII', 'S. 1–20', '–', 'S. 21–40']);
  assert.ok(b.roemisch && !b.endeOffen);
  const s: k.Sitzung = { datum: '2026-12-24', zeit: '20:00', minuten: 40, seiten: k.bereich(-990, -983, ''), abschnitt: 'Vorwort' };
  const u = k.bucheSitzung(t, s, null);
  assert.match(u, /\| 40 min \| S\. X–XVII \| Vorwort/);
  b = k.parseBuch(u);
  assert.deepEqual([...k.verteile(b, b.sitzungen[0]!)].map(([id, x]) => [id, x.seiten]), [['Vorwort', 3], ['Einleitung', 5]]);
  assert.equal(k.weiterlesen(b)!.seite, -982);
  assert.equal(k.weiterlesen(k.parseBuch(k.trageEin(u, { ...s, datum: '2026-12-25', seiten: k.bereich(-982, -982, '') })))!.seite, 1);
  const karte = aw.seitenkarte(b)!;
  assert.equal(karte.minuten.length, 50);
  assert.deepEqual([aw.kartenplatz(karte, -982), aw.kartenplatz(karte, 1), aw.kartenplatz(karte, 41), aw.kartenseite(karte, 9), aw.kartenseite(karte, 10)], [9, 10, -1, -982, 1]);
  assert.equal(k.bereich(-990, 5, ''), null);
  // Offenes Ende des Vorspanns: Hinweis, und es wächst mit dem Gelesenen
  assert.match(liesInhalt('Vorwort IX\nAnfang 1').hinweise[0]!, /Das Ende von „Vorwort“ fehlt/);
  assert.equal(k.parseBuch('- [ ] Vorwort (S. IX)').abschnitte[0]!.seiten!.bis, -991);
  assert.deepEqual(liesInhalt('Teil I\nAnfang 5\nPius XII\nAnhang S. IV').zeilen.map((z) => z.von), [null, 5, null, -996]);
});

test('Randnummern', () => {
  const t = neueNotiz('Das Mysterium der Kirche 1–8\nDas Volk Gottes 9\nMaria Nr. 52', { seiten: 69, format: 'Randnummern' });
  assert.match(t, /nummern: 69\nformat: "Randnummern"\n---[\s\S]*Kirche \(Nr\. 1–8\)\n- \[ \] Das Volk Gottes \(ab Nr\. 9\)/);
  const b = k.parseBuch(k.bucheSitzung(t, { datum: '2026-12-24', zeit: '20:00', minuten: 40, seiten: k.bereich(1, 10, 'Nr.'), abschnitt: 'Das Mysterium der Kirche' }, null));
  assert.deepEqual(b.abschnitte.map((a) => [k.seitenText(a.seiten), a.status]), [['Nr. 1–8', 'x'], ['Nr. 9–51', '/'], ['Nr. 52–69', ' ']]);
  assert.equal(b.abschnitte[2]!.titel, 'Maria');
  assert.equal(k.seitenText(b.sitzungen[0]!.seiten), 'Nr. 1–10');
  assert.equal(aw.seitenJeTag(b.sitzungen).size, 0);
  // Ohne Angabe des Formats erkannt, aber nicht in gemischten Büchern
  assert.equal(k.parseBuch('- [ ] Lumen Gentium (Nr. 1-17)').einheit, 'Nr.');
  assert.equal(k.parseBuch('- [ ] Lied (Nr. 5)\n- [ ] A (S. 3)').einheit, '');
  assert.equal(liesInhalt('Die Jahre 1933-1945').zeilen[0]!.von, null);
});

test('Selbst eingefügte Lesezeiten haken Kapitel ab', () => {
  const zeile = (stelle: string, abschnitt = 'Kapitel', tag = '2026-10-26') => `- ${tag} 12:00 | 38 min | ${stelle} | ${abschnitt}`;
  const stati = (seiten: string, kapitel: string, ...zeilen: string[]) =>
    k.werte(k.parseBuch(`---\nlesebuch: true\n${seiten}---\n${kapitel}\n\n## Leseprotokoll\n\n${zeilen.join('\n')}`)).map((w) => w.stand).join('');
  const drei = '- [ ] A (ab S. 9)\n- [ ] B (ab S. 12)\n- [ ] C (ab S. 17)';
  assert.equal(stati('seiten: 30\n', drei), '   ');
  assert.equal(stati('seiten: 30\n', drei, zeile('S. 1–13')), 'x/ ');
  assert.equal(stati('seiten: 30\n', drei, zeile('S. 1–13'), zeile('S. 14–30')), 'xxx');
  // Was in der Notiz abgehakt ist, geht vor
  assert.equal(stati('seiten: 30\n', '- [>] A (ab S. 9)\n- [x] B (ab S. 12)\n- [/] C (ab S. 17)', zeile('S. 1–13')), '>x/');
  // Ohne Seitenzahl des Buchs ist unklar, ob das letzte Kapitel zu Ende ist
  assert.equal(stati('', drei, zeile('S. 9–25')), 'xx/');
  // Ohne Seitenangabe zählt der Name des Kapitels
  assert.equal(stati('', '- [ ] A\n- [ ] B', zeile('–', 'B')), ' /');
  // Ober- und Unterkapitel
  assert.equal(stati('', '- [ ] Teil (S. 1–20)\n- [ ] Eins (S. 1–10)\n- [ ] Zwei (S. 11–20)', zeile('S. 1–10', 'Eins')), '/x ');
  // Ein neuer Durchgang beginnt wieder offen
  assert.equal(stati('seiten: 30\n', drei, zeile('S. 1–30'), '### Durchgang 2, begonnen am 2026-11-01', zeile('S. 9–12', 'A', '2026-11-02')), 'x/ ');
  assert.equal(stati('seiten: 30\n', drei, zeile('S. 1–30'), '### Durchgang 2, begonnen am 2026-11-01'), '   ');
});

test('Eingefügt und mit dem Plugin gebucht ergibt denselben Status', () => {
  const kopf = '---\nlesebuch: true\nseiten: 60\n---\n- [ ] Eins (ab S. 1)\n- [ ] Zwei (ab S. 20)\n- [ ] Drei (ab S. 41)\n';
  for (const [von, bis] of [[1, 19], [5, 45], [20, 60], [1, 60], [41, 41]] as const) {
    const gebucht = k.parseBuch(k.bucheSitzung(kopf, { datum: '2026-12-24', zeit: '20:00', minuten: 30, seiten: { von, bis }, abschnitt: 'Eins' }, null));
    const eingefuegt = { ...gebucht, abschnitte: gebucht.abschnitte.map((a) => ({ ...a, status: ' ' as const })) };
    assert.deepEqual(k.werte(eingefuegt).map((w) => w.stand), gebucht.abschnitte.map((a) => a.status), `S. ${von}–${bis}`);
  }
});

test('Zwei Kapitel auf derselben Seite: beide bekommen Farbe, die Zeit zählt einmal', () => {
  const b = k.parseBuch('---\nseiten: 40\n---\n- [ ] 6 (S. 20–22)\n- [ ] 7 (S. 23)\n- [ ] 8 (S. 23–25)\n- [ ] 9 (S. 26–40)\n\n## Leseprotokoll\n\n- 2026-12-01 20:00 | 9 min | S. 20–22 | 6\n- 2026-12-02 20:00 | 27 min | S. 23–25 | 8\n');
  const w = k.werte(b);
  assert.deepEqual(w.map((x) => x.minuten), [9, 0, 27, 0]);
  assert.deepEqual(w.map((x) => x.stand), ['x', 'x', 'x', ' ']);
  assert.deepEqual(w.map((x) => aw.intensitaet(x, 'proSeite')), [3, 9, 9, 0]);
  assert.deepEqual(w.map((x) => aw.intensitaet(x, 'gesamt')), [9, 9, 27, 0]);
});
