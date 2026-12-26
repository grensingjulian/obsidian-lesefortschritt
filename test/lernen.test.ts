import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../src/kern.ts';
import { bearbeiteKapitel } from '../src/inhalt.ts';
import * as l from '../src/lernen.ts';

const s = (datum: string, von: number, bis: number, abschnitt: string, minuten = 30): k.Sitzung => ({ datum, zeit: '20:00', minuten, seiten: { von, bis }, abschnitt });
const NOTIZ = '---\nseiten: 100\n---\n- [ ] A (ab S. 1) #prüfung/Dogmatik_I #lehrstück/Taufe\n- [ ] B (ab S. 41) #prüfung/Dogmatik_I\n- [ ] C #3 (ab S. 61) #andere\n\n## Leseprotokoll\n';
const b = (t: string) => ({ buch: k.parseBuch(t) });

test('Marken lesen, setzen und beim Bearbeiten behalten', () => {
  const { abschnitte } = k.parseBuch(NOTIZ);
  assert.deepEqual(abschnitte.map((a) => [a.titel, a.marken, a.seiten?.von]), [['A', ['prüfung/Dogmatik_I', 'lehrstück/Taufe'], 1], ['B', ['prüfung/Dogmatik_I'], 41], ['C #3', [], 61]]);
  const t = k.setzeMarken(NOTIZ, 'A', ['lehrstück/Taufe']);
  assert.match(t, /- \[ \] A \(ab S\. 1\) #lehrstück\/Taufe\n/);
  assert.match(k.setzeMarken(t, 'A', []), /- \[ \] A \(ab S\. 1\)\n/);
  assert.match(bearbeiteKapitel(t, [{ id: 'A', titel: 'A neu', von: 2, weg: false }], new Map()).text, /- \[ \] A neu \(ab S\. 2\) #lehrstück\/Taufe\n/);
  assert.match(k.setzeStatus(t, 'A', 'x'), /- \[x\] A \(ab S\. 1\) #lehrstück\/Taufe\n/);
});

test('Namen von Marken', () => {
  assert.equal(l.alsMarke('termin', ' Dogmatik I (Teil 2)! '), 'termin/Dogmatik_I_Teil_2');
  assert.equal(l.markenName('lehrstück/Zwei-Naturen-Lehre_1'), 'Zwei-Naturen-Lehre 1');
  assert.equal(l.alsMarke('termin', ' ?! '), '');
  assert.equal(l.alsMarke('termin', 'Neu', 'prüfung/Alt'), 'prüfung/Neu');
  assert.deepEqual(l.alleMarken([b('- [ ] A #termin/Predigt #prüfung/Examen #sammlung/Taufe')], 'termin'), ['prüfung/Examen', 'termin/Predigt']);
  assert.deepEqual(l.alleMarken([b(NOTIZ), b(NOTIZ.replace('Taufe', 'taufe'))], 'sammlung'), ['lehrstück/Taufe']);
});

test('Wiederholen: Abstand wächst mit jedem vollständigen Lesen', () => {
  let t = k.setzeStatus(k.setzeStatus(NOTIZ, 'A', '>'), 'B', '>');
  t = k.trageEin(k.trageEin(t, s('2026-12-01', 1, 20, 'A')), s('2026-12-02', 21, 40, 'A'));
  const eins = l.wiederholungen([b(t)], '2026-12-10');
  assert.deepEqual(eins.map((x) => [x.abschnitt.titel, x.mal, x.faellig]), [['A', 1, '2026-12-03'], ['B', 0, '2026-12-10']]);
  t = k.trageEin(t, s('2026-12-30', 1, 40, 'A'));
  assert.equal(l.wiederholungen([b(t)], '2026-12-30').find((x) => x.abschnitt.titel === 'A')!.faellig, '2027-01-02');
});

test('Wiederholen: Ein angefangenes Kapitel bleibt fällig, bis es ganz gelesen ist', () => {
  let t = k.bucheSitzung(k.setzeStatus(NOTIZ, 'A', '>'), s('2026-12-01', 1, 40, 'A'), null);
  const eins = (heute: string) => l.wiederholungen([b(t)], heute).map((x) => [x.mal, x.anteil, x.faellig])[0];
  assert.deepEqual(eins('2026-12-10'), [1, 0, '2026-12-02']);
  t = k.bucheSitzung(t, s('2026-12-10', 1, 10, 'A'), null);
  assert.deepEqual(eins('2026-12-10'), [1, 0.25, '2026-12-02']);
  // Dieselben Seiten noch einmal machen es nicht fertig, eine Lesezeit ohne Seiten auch nicht
  for (const zeit of ['21:00', '21:30', '22:00', '22:30']) t = k.bucheSitzung(t, { ...s('2026-12-10', 1, 10, 'A'), zeit }, null);
  t = k.bucheSitzung(t, { ...s('2026-12-10', 1, 1, 'A'), seiten: null }, null);
  assert.deepEqual(eins('2026-12-10'), [1, 0.25, '2026-12-02']);
  t = k.bucheSitzung(t, s('2026-12-11', 11, 40, 'A'), null);
  assert.deepEqual(eins('2026-12-11'), [2, 0, '2026-12-14']);
  // Zum ersten Mal begonnen; ohne Seitenangabe beim Kapitel zählt jede Lesezeit
  t = k.bucheSitzung(k.setzeStatus(NOTIZ, 'B', '>'), s('2026-12-10', 41, 45, 'B'), null);
  assert.deepEqual(eins('2026-12-10'), [0, 0.25, '2026-12-10']);
  t = k.bucheSitzung('- [>] A\n', { ...s('2026-12-10', 1, 1, 'A'), seiten: null }, null);
  assert.deepEqual(eins('2026-12-10'), [1, 0, '2026-12-11']);
});

test('„Kapitelanfang“ aus früheren Scans zeigt den Namen des Hauptkapitels', () => {
  const namen = (t: string) => k.parseBuch(t).abschnitte.map(k.kapitelname);
  assert.deepEqual(namen('- [ ] Kapitelanfang (ab S. 1)\n## 2. Gotteslehre\n- [ ] Kapitelanfang (ab S. 5)\n- [ ] a. Trinität (ab S. 9)'), ['Kapitelanfang', '2. Gotteslehre', 'a. Trinität']);
});

test('Prüfungsplan rechnet mit dem Stand von heute früh', () => {
  const P = 'prüfung/dogmatik_i';
  let t = NOTIZ.replace(' #andere', '');
  const plan = () => l.plan([b(t)], P, '2026-12-30', '2026-12-24');
  assert.deepEqual([plan().tage, plan().seiten, plan().heuteZiel, plan().heute, plan().minuten], [6, 60, 10, 0, null]);
  t = k.bucheSitzung(t, s('2026-12-23', 1, 30, 'A', 60), null);
  assert.deepEqual([plan().offen, plan().heuteZiel, plan().minuten, plan().naechstes!.abschnitt.titel], [30, 5, 10, 'A']);
  // Kapitel A heute abgeschlossen: Status „gelesen“, das Tagesziel bleibt gleich
  t = k.bucheSitzung(t, s('2026-12-24', 31, 40, 'A', 20), null);
  assert.deepEqual([plan().offen, plan().heuteZiel, plan().heute, plan().naechstes!.abschnitt.titel], [20, 5, 10, 'B']);
  t = k.setzeStatus(t, 'B', 'x');
  assert.deepEqual([plan().offen, plan().naechstes], [0, null]);
  assert.equal(l.plan([b(NOTIZ)], P, '2026-12-24', '2026-12-24').heuteZiel, 0);
});

test('Plan zählt Randnummern, wenn alles danach geht', () => {
  const x = b('- [ ] A (Nr. 1–30) #termin/Sitzung');
  assert.deepEqual([l.plan([x], 'termin/Sitzung', '2026-12-27', '2026-12-24')].map((p) => [p.einheit, p.heuteZiel, p.ohneSeiten]), [['Nr.', 10, 0]]);
  const y = b('- [ ] A (S. 1–60) #termin/Sitzung');
  assert.deepEqual([l.plan([x, y], 'termin/Sitzung', '2026-12-27', '2026-12-24')].map((p) => [p.einheit, p.heuteZiel, p.ohneSeiten]), [['', 20, 1]]);
});
