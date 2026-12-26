// Was im Alltag eines synchronisierten Vaults passiert: fremde Zeilenenden, Kopien, eigene Aufgaben.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lesezeiten } from '../src/ausgabe.ts';
import * as k from '../src/kern.ts';
import { bearbeiteKapitel, ergaenzeKapitel } from '../src/inhalt.ts';
import * as p from '../src/leseplan.ts';
import * as n from '../src/notizen.ts';
import { ergaenzeSitzungen, fehlende, zwillinge } from '../src/zwilling.ts';

const LF = `---
lesebuch: true
seiten: 100
---
## Teil 1
- [ ] A (ab S. 1)
- [ ] B (ab S. 51) #termin/Alt

## Leseprotokoll

- 2026-12-01 10:00 | 20 min | S. 1–10 | Teil 1 › A
`;
const s = (von: number, bis: number, zeit = '11:00'): k.Sitzung => ({ datum: '2026-12-02', zeit, minuten: 30, seiten: { von, bis }, abschnitt: 'Teil 1 › A' });

test('Windows-Zeilenenden: jede Änderung wirkt wie bei \\n und behält \\r\\n', () => {
  const crlf = (t: string) => t.replace(/\n/g, '\r\n');
  const alt = k.parseBuch(LF).sitzungen[0]!;
  const notiz: n.NeuerEintrag = { seite: 3, art: 'Zitat', kapitel: 'A', text: 'x\ny', datum: '2026-12-02', quelle: 'Q' };
  const tut: ((t: string) => string)[] = [
    (t) => k.setzeStatus(t, 'Teil 1 › A', 'x'), (t) => k.setzeMarken(t, 'Teil 1 › B', ['termin/Neu']), (t) => k.bucheSitzung(t, s(11, 50), null),
    (t) => k.aendereSitzung(t, alt, null), (t) => ergaenzeKapitel(t, 'C 80'),
    (t) => bearbeiteKapitel(t, [{ id: 'Teil 1 › A', titel: 'Neu', von: 1, weg: false }], new Map([['Teil 1', 'Teil I']])).text,
    (t) => n.fuegeNotizEin(t, notiz), (t) => p.setzeTermin(t, [], { marke: 'termin/X', datum: '2027-01-01' }),
  ];
  for (const f of tut) {
    assert.notEqual(f(LF), LF);
    assert.equal(k.mitZeilenenden(crlf(LF), f), crlf(f(LF)));
  }
});

test('Eigene Aufgaben sind keine Kapitel', () => {
  const titel = (t: string) => k.parseBuch(t).abschnitte.map((a) => a.titel);
  const kapitel = '## Teil\n- [x] A (S. 1–50)\n- [ ] B (S. 51–100)\n';
  assert.deepEqual(titel(`${kapitel}## Meine Aufgaben\n- [ ] Buch zurückgeben`), ['A', 'B']);
  assert.equal(k.fortschritt(k.werte(k.parseBuch(`${kapitel}## To-do\n- [ ] Buch zurückgeben`))), 0.5);
  assert.deepEqual(titel(`${kapitel}- [ ] Verlängern 📅 2026-12-30\n- [ ] Exzerpt #aufgabe\n- [ ] Nachwort`), ['A', 'B', 'Nachwort']);
  assert.deepEqual(titel(`${kapitel}## Leseprotokoll\n\n## Sonstiges\n- [ ] Buch zurückgeben\n- [ ] C (S. 101–110)`), ['A', 'B', 'C']);
  // Kapitel ohne Seiten bleiben, ebenso ein Lehrbuchteil „Aufgaben“ mit Seiten und Kapitel mit Lesezeit
  assert.deepEqual(titel('---\nformat: "E-Book"\n---\n- [ ] Eins\n- [ ] Zwei'), ['Eins', 'Zwei']);
  assert.deepEqual(titel('## Aufgaben\n- [ ] Übung 1 (S. 5–9)'), ['Übung 1']);
  assert.deepEqual(titel('- [ ] A\n## Leseprotokoll\n- 2026-12-01 10:00 | 20 min | – | Mehr › Exkurs\n## Mehr\n- [ ] Exkurs\n- [ ] Kopieren'), ['A', 'Exkurs']);
});

test('Sync-Kopien erkennen und zusammenführen', () => {
  const b = (name: string, text: string, isbn = '') => ({ name, isbn, buch: k.parseBuch(text) });
  const paare = (...x: ReturnType<typeof b>[]) => zwillinge(x).map((y) => y.map((z) => z.name).join());
  const ganz = '- [ ] Ganzes Buch (ab S. 1)\n';
  assert.deepEqual(paare(b('1', LF), b('2', k.bucheSitzung(LF, s(11, 20), null)), b('3', ganz), b('4', ganz)), ['1,2']);
  assert.deepEqual(paare(b('1', ganz, '3-16-148410-X'), b('2', 'x', '9783161484100'), b('3', '', '')), ['1,2']);
  const mit = k.trageEin(ganz, { ...s(1, 9), abschnitt: 'Ganzes Buch' });
  assert.deepEqual(paare(b('1', mit), b('2', mit)), ['1,2']);
  // Gleich benannte Kapitel auf anderen Seiten sind kein Verdacht
  assert.deepEqual(paare(b('1', '- [ ] Kapitel 1 (ab S. 9)\n- [ ] Kapitel 2 (ab S. 30)'), b('2', '- [ ] Kapitel 1 (ab S. 11)\n- [ ] Kapitel 2 (ab S. 40)')), []);
  // Bände einer Reihe: Kapitel ohne Seiten oder verschiedene ISBN sind kein Verdacht
  assert.deepEqual(paare(b('1', '- [ ] Kapitel 1\n- [ ] Kapitel 2'), b('2', '- [ ] Kapitel 1\n- [ ] Kapitel 2')), []);
  assert.deepEqual(paare(b('1', LF, '9783161484100'), b('2', LF.replace(/^- \d{4}.*$/gm, ''), '9783406749070')), []);
  const hier = k.bucheSitzung(LF, s(11, 20), null), dort = k.parseBuch(k.bucheSitzung(LF, s(21, 50, '12:00'), null));
  const neu = k.parseBuch(ergaenzeSitzungen(hier, dort));
  assert.deepEqual([neu.sitzungen.length, neu.abschnitte[0]!.status, fehlende(neu, dort).length], [3, 'x', 0]);
  assert.equal(ergaenzeSitzungen(hier, k.parseBuch(LF)), hier);
});

test('Leseplan als Notiz', () => {
  const alt: p.Planung = { termine: [{ marke: 'prüfung/Dogmatik_I', datum: '2027-01-31' }, { marke: 'termin/Leer', datum: '' }], ziele: [{ thema: '', minuten: 30, je: 'tag' }, { thema: 'Theologie', minuten: 300, je: 'woche' }] };
  let t = p.uebernimm(p.PLANDATEI, alt);
  assert.match(t, /\n## Termine\n\n- 2027-01-31 \| #prüfung\/Dogmatik_I\n\n## Leseziele\n\n- Alle Bücher \| 30 min \| Tag\n- Theologie \| 300 min \| Woche\n$/);
  assert.deepEqual(p.parsePlan(t), { ...alt, termine: [alt.termine[0]] });
  assert.equal(p.uebernimm(t, alt), t);
  // Die Notiz geht vor, eigener Text bleibt stehen
  t = t.replace('2027-01-31', '2027-02-15').replace('## Leseziele', 'Raum 5\n\n## Leseziele');
  assert.equal(p.uebernimm(t, alt), t);
  t = p.setzeTermin(t, ['prüfung/dogmatik_i', 'prüfung/Neu'], { marke: 'prüfung/Neu', datum: '2027-03-01' });
  t = p.setzeZiel(t, [alt.ziele[0]!], null);
  assert.ok(t.includes('- 2027-03-01 | #prüfung/Neu\n\nRaum 5') && !t.includes('Alle Bücher'), t);
  assert.deepEqual(p.vereinePlaene([p.parsePlan(t), alt]).termine.map((x) => x.marke), ['prüfung/Neu', 'prüfung/Dogmatik_I', 'termin/Leer']);
});

test('Lesezeiten als CSV', () => {
  const t = lesezeiten([{ titel: 'A; "B"', autor: 'Muster, Eva', themen: ['X', 'Y'], buch: k.parseBuch(k.trageEin(k.trageEin(LF, s(-991, -982)), { ...s(1, 1), zeit: '09:00', seiten: null })) }]);
  assert.deepEqual(t.split('\r\n'), ['\ufeffDatum;Beginn;Minuten;Buch;Autor;Themen;Kapitel;Von;Bis;Einheit',
    '2026-12-01;10:00;20;"A; ""B""";Muster, Eva;X, Y;Teil 1 › A;1;10;Seite', '2026-12-02;09:00;30;"A; ""B""";Muster, Eva;X, Y;Teil 1 › A;;;',
    '2026-12-02;11:00;30;"A; ""B""";Muster, Eva;X, Y;Teil 1 › A;IX;XVIII;Seite', '']);
});
