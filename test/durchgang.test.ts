// Weiterlesen in beliebiger Reihenfolge, Fertig-Datum, Restzeit und erneutes Lesen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../src/kern.ts';
import * as l from '../src/lernen.ts';
import { restText, restzeit } from '../src/restzeit.ts';
import { jahr, monatsblatt } from '../src/rueckblick.ts';

const DREI = '---\nseiten: 90\n---\n- [ ] Eins (ab S. 1)\n- [ ] Zwei (ab S. 31)\n- [ ] Drei (ab S. 61)\n\n## Leseprotokoll\n';
const s = (datum: string, von: number, bis: number, abschnitt: string, minuten = 30): k.Sitzung => ({ datum, zeit: '20:00', minuten, seiten: { von, bis }, abschnitt });
const lies = (text: string, ...x: k.Sitzung[]) => x.reduce((t, y) => k.bucheSitzung(t, y, null), text);
const wo = (text: string) => { const w = k.weiterlesen(k.parseBuch(text)); return w && `${w.abschnitt.titel} ${w.seite}`; };
const status = (t: string) => k.parseBuch(t).abschnitte.map((a) => a.status).join('');

test('Weiterlesen führt immer zu etwas Offenem', () => {
  const drei = s('2026-12-01', 61, 90, 'Drei'), zwei = s('2026-12-02', 31, 60, 'Zwei'), eins = s('2026-12-03', 1, 30, 'Eins');
  assert.equal(wo(lies(DREI, drei)), 'Eins 1');
  assert.equal(wo(lies(DREI, zwei, eins)), 'Drei 61');
  assert.equal(wo(lies(DREI, drei, zwei, eins)), null);
  // Angefangenes zuerst, auch mitten im Kapitel. Schon Gelesenes wird übersprungen.
  assert.equal(wo(lies(DREI, s('2026-12-01', 41, 50, 'Zwei'))), 'Zwei 51');
  assert.equal(wo(lies(DREI, s('2026-12-01', 41, 50, 'Zwei'), s('2026-12-02', 31, 40, 'Zwei'))), 'Zwei 51');
  // Am Kapitelende geht es vorwärts, die Lücke kommt am Schluss dran.
  assert.equal(wo(lies(DREI, eins, s('2026-12-04', 41, 60, 'Zwei'))), 'Drei 61');
  assert.equal(wo(lies(DREI, eins, s('2026-12-04', 41, 60, 'Zwei'), s('2026-12-05', 61, 90, 'Drei'))), 'Zwei 31');
  // Von Hand abgehakt und „nochmal lesen“ gelten als gelesen
  assert.equal(wo(k.setzeStatus(lies(DREI, eins), 'Zwei', '>')), 'Drei 61');
  // Ohne Seitenangaben
  const ohne = '- [x] A\n- [ ] B\n- [ ] C\n';
  assert.equal(wo(ohne), 'B null');
  assert.equal(wo(k.bucheSitzung(ohne, { ...s('2026-12-01', 1, 1, 'B'), seiten: null }, null)), 'B null');
  assert.equal(wo(k.bucheSitzung(ohne, { ...s('2026-12-01', 1, 1, 'B'), seiten: null }, 'x')), 'C null');
  // Seiten zwischen den Kapiteln
  assert.equal(wo(lies('- [ ] A (S. 1–10)\n- [ ] B (S. 20–30)\n', s('2026-12-01', 1, 15, 'A'))), 'B 20');
});

test('Seite für eine Notiz bleibt dort, wo man aufgehört hat', () => {
  assert.equal(k.lesezeichen(k.parseBuch(DREI)), 1);
  assert.equal(k.lesezeichen(k.parseBuch(lies(DREI, s('2026-12-01', 61, 90, 'Drei')))), 90);
  assert.equal(k.lesezeichen(k.parseBuch(lies(DREI, s('2026-12-01', 31, 40, 'Zwei')))), 41);
});

const stand = (t: string, fertig = '') => { const b = k.parseBuch(t); return k.lesestand('', fertig, b, k.fortschritt(k.werte(b))); };

test('Nachschlagen verschiebt das Fertig-Datum nicht', () => {
  const t = lies(DREI, s('2026-02-01', 1, 60, 'Eins'), s('2026-03-01', 61, 90, 'Drei'));
  assert.equal(stand(t).fertig, '2026-03-01');
  const nach = lies(t, s('2027-01-05', 40, 42, 'Zwei', 5));
  assert.equal(stand(nach).fertig, '2026-03-01');
  assert.equal(stand(nach, '2026-02-28').fertig, '2026-02-28');
  assert.equal(k.fertigMerken(k.parseBuch(t), k.parseBuch(nach), '', '2027-01-05'), '');
  // Ein Kapitel von Hand abgehakt: Das Datum muss in die Notiz.
  const fast = lies(DREI, s('2026-02-01', 1, 60, 'Eins')), hand = k.setzeStatus(fast, 'Drei', 'x'), p = k.parseBuch;
  assert.equal(k.fertigMerken(p(fast), p(hand), '', '2026-03-01'), '2026-03-01');
  assert.equal(k.fertigMerken(p(fast), p(hand), '2026-02-20', '2026-03-01'), '');
  assert.equal(k.fertigMerken(p(fast), p(fast), '', '2026-03-01'), '');
  // Schon vor dieser Version fertig: beim nächsten Nachschlagen festhalten.
  assert.equal(k.fertigMerken(p(hand), p(lies(hand, s('2027-01-05', 70, 72, 'Drei', 5))), '', '2027-01-05'), '2026-02-01');
});

test('Restzeit aus Tempo und Lesezeit, sonst nichts', () => {
  const rest = (t: string, heute: string) => { const b = k.parseBuch(t); return restzeit(b, k.werte(b), heute); };
  assert.equal(rest(DREI, '2026-12-24'), null);
  assert.equal(rest(lies(DREI, s('2026-12-20', 1, 20, 'Eins', 60)), '2026-12-24'), null);
  const t = lies(DREI, s('2026-12-20', 1, 15, 'Eins', 45), s('2026-12-22', 16, 30, 'Eins', 45));
  // 60 Seiten zu 3 min, 90 Minuten in einer Woche
  assert.deepEqual(rest(t, '2026-12-24'), { minuten: 180, fertig: '2027-01-07' });
  assert.equal(restText(rest(t, '2026-12-24')!), 'Noch etwa 3 Stunden, bei deinem Tempo fertig um den 7. Jänner');
  assert.equal(restText(rest(t, '2027-06-01')!), 'Noch etwa 3 Stunden');
  assert.equal(restText({ minuten: 42, fertig: '' }), 'Noch etwa 40 Minuten');
  assert.equal(rest(lies(t, s('2026-12-23', 31, 90, 'Zwei')), '2026-12-24'), null);
  assert.equal(rest(t.replace('seiten: 90\n', ''), '2026-12-24'), null);
});

test('Noch einmal lesen: neuer Durchgang, der alte bleibt erhalten', () => {
  const alt = k.setzeStatus(lies(DREI, s('2026-02-01', 1, 60, 'Eins'), s('2026-03-01', 61, 90, 'Drei')), 'Zwei', '>');
  let t = k.neueRunde(alt, '2027-01-05', { fertig: '2026-03-01', bewertung: 4, fazit: 'Klar | gut:\nlesbar' });
  assert.match(t, /\| Drei\n\nDurchgang 1, fertig am 2026-03-01 \| ★★★★☆ \| Klar \| gut: lesbar\n\n### Durchgang 2, begonnen am 2027-01-05\n$/);
  let b = k.parseBuch(t);
  assert.equal(status(t), ' > ');
  assert.deepEqual([b.sitzungen.length, b.jetzt.length, b.fehlerhaft.length], [2, 0, 0]);
  const { zeile: _, ...erste } = b.runden[0]!;
  assert.deepEqual(erste, { ab: '', ganz: true, fertig: '2026-03-01', bewertung: 4, fazit: 'Klar | gut: lesbar' });
  assert.deepEqual([k.fortschritt(k.werte(b)), stand(t).stand, stand(t).fertig, wo(t)], [0, 'Lese ich', '', 'Eins 1']);
  assert.equal(l.wiederholungen([{ buch: b }], '2027-01-05').length, 1);

  t = lies(t, s('2027-01-06', 1, 30, 'Eins', 40));
  assert.match(t, /begonnen am 2027-01-05\n\n- 2027-01-06 20:00 \| 40 min \| S\. 1–30 \| Eins\n$/);
  assert.deepEqual([status(t), wo(t)], ['x> ', 'Zwei 31']);
  // Vergessenes aus dem ersten Durchgang landet dort und ändert nichts am zweiten.
  t = k.bucheSitzung(t, s('2026-02-15', 61, 62, 'Drei'), null);
  b = k.parseBuch(t);
  assert.deepEqual([b.sitzungen.length, b.jetzt.length, status(t)], [4, 1, 'x> ']);
  assert.match(t, /2026-02-15 .*\n\nDurchgang 1, fertig/);
  // Alte Lesezeit ändern oder löschen lässt den laufenden Durchgang in Ruhe.
  assert.equal(status(k.aendereSitzung(t, b.sitzungen[0]!, null)), 'x> ');
  assert.equal(status(k.aendereSitzung(t, b.jetzt[0]!, null)), ' > ');

  t = lies(t, s('2027-02-01', 31, 90, 'Zwei', 80));
  assert.deepEqual([stand(t).stand, stand(t).fertig, wo(t)], ['Fertig', '2027-02-01', null]);
  t = k.neueRunde(t, '2028-01-01', { fertig: '2027-02-01', bewertung: 0, fazit: '' });
  assert.match(t, /\nDurchgang 2, fertig am 2027-02-01\n\n### Durchgang 3, begonnen am 2028-01-01\n$/);
  b = k.parseBuch(t);
  assert.deepEqual(b.runden.map((x) => [x.ab, x.fertig]), [['', '2026-03-01'], ['2027-01-05', '2027-02-01'], ['2028-01-01', '']]);
});

test('Durchgang: Text nach dem Protokoll und eigene Überschriften bleiben stehen', () => {
  const t = k.neueRunde('- [x] A (S. 1–9)\n\n### Leseprotokoll\n\n#### Im Urlaub\n- 2026-01-01 10:00 | 9 min | S. 1–9 | A\n\n## Eigenes\nText\n', '2026-05-01', { fertig: '', bewertung: 0, fazit: '' });
  assert.match(t, /^- \[ \] A.*\n[\s\S]*\| A\n\nDurchgang 1, nicht fertig gelesen\n\n#### Durchgang 2, begonnen am 2026-05-01\n\n## Eigenes\nText\n$/);
  assert.match(k.trageEin(t, s('2026-05-02', 1, 3, 'A')), /05-01\n\n- 2026-05-02 .*\n\n## Eigenes/);
  assert.match(k.neueRunde('- [x] A', '2026-05-01', { fertig: '2026-04-01', bewertung: 5, fazit: '' }), /## Leseprotokoll\n\nDurchgang 1, fertig am 2026-04-01 \| ★★★★★\n\n### Durchgang 2/);
});

test('Jahr und Kalender zählen jeden Durchgang', () => {
  const b = { buch: k.parseBuch(DREI), themen: [], fertige: ['2026-03-01', '2027-02-01'], notizen: [] };
  assert.deepEqual([jahr([b], '2026').fertig.map((x) => x.am), jahr([b], '2027').fertig.map((x) => x.am)], [['2026-03-01'], ['2027-02-01']]);
  assert.ok(monatsblatt([b], '2026-03').has('2026-03-01'));
});

test('Ein berichtigtes Datum bringt die Lesezeit in den richtigen Durchgang', () => {
  const zwei = k.neueRunde(lies(DREI, s('2026-02-01', 1, 90, 'Eins')), '2027-01-05', { fertig: '2026-02-01', bewertung: 0, fazit: '' });
  const falsch = lies(zwei, s('2026-01-06', 1, 30, 'Eins')), alt = k.parseBuch(falsch).sitzungen.find((x) => x.datum === '2026-01-06')!;
  assert.equal(k.parseBuch(falsch).jetzt.length, 0);
  const t = k.aendereSitzung(falsch, alt, { ...alt, datum: '2027-01-06' }), b = k.parseBuch(t);
  assert.deepEqual([b.sitzungen.length, b.jetzt.length, status(t), wo(t)], [2, 1, 'x  ', 'Zwei 31']);
  // und wieder zurück
  const zurueck = k.parseBuch(k.aendereSitzung(t, b.jetzt[0]!, { ...b.jetzt[0]!, datum: '2026-01-06' }));
  assert.deepEqual([zurueck.sitzungen.length, zurueck.jetzt.length, zurueck.abschnitte[0]!.status], [2, 0, ' ']);
  // Am Tag des Wechsels und bei selbst geschriebenen Durchgängen ohne Datum bleibt die Zeile, wo sie ist
  assert.equal(k.parseBuch(k.aendereSitzung(falsch, alt, { ...alt, datum: '2027-01-05' })).jetzt.length, 0);
  const hand = falsch.replace(', begonnen am 2027-01-05', '');
  assert.equal(k.parseBuch(k.aendereSitzung(hand, alt, { ...alt, datum: '2027-01-06' })).jetzt.length, 0);
});

test('„Nicht mehr wiederholen“ macht im neuen Durchgang nichts Ungelesenes gelesen', () => {
  const eins = k.setzeStatus(lies(DREI, s('2026-02-01', 1, 90, 'Eins')), 'Zwei', '>');
  const neu = (t: string) => { const b = k.parseBuch(t); return k.ohneWiederholen(b, b.abschnitte[1]!); };
  const zwei = k.neueRunde(eins, '2027-01-05', { fertig: '', bewertung: 0, fazit: '' });
  assert.deepEqual([neu(eins), neu(zwei), neu(lies(zwei, s('2027-01-06', 31, 40, 'Zwei'))), neu(lies(zwei, s('2027-01-06', 31, 60, 'Zwei')))], ['x', ' ', '/', 'x']);
});

test('Ein neuer Durchgang und die Bewertung lassen Eigenes in den Eigenschaften stehen', () => {
  const f: Record<string, unknown> = { lesestatus: 'Fertig', fertig: '2026-03-01', bewertung: 4, fazit: 'Gut', regal: 'A3' };
  k.raeumeErgebnis(f, { bewertung: 4, fazit: 'Gut' });
  assert.deepEqual(f, { regal: 'A3' });
  // „8“ von 10 kennt das Plugin nicht (bewertung 0), im Protokoll steht es also auch nicht
  const eigen = { lesestatus: 'im Regal', fertig: 'Mai 2020', bewertung: 8 }, g: Record<string, unknown> = { ...eigen };
  k.raeumeErgebnis(g, { bewertung: 0, fazit: '' });
  assert.deepEqual(g, eigen);
  k.setzeErgebnis(g, { bewertung: 0, fazit: '' }, { bewertung: 0, fazit: ' Lohnt\nsich ' });
  assert.deepEqual(g, { ...eigen, fazit: 'Lohnt sich' });
  k.setzeErgebnis(g, { bewertung: 0, fazit: 'Lohnt sich' }, { bewertung: 3, fazit: '' });
  assert.deepEqual(g, { ...eigen, bewertung: 3 });
});

test('Wieder offen: Ein Fertig-Datum aus einer gelöschten Lesezeit gilt nicht mehr', () => {
  const hand = k.setzeStatus(k.setzeStatus(DREI, 'Eins', 'x'), 'Zwei', 'x'), voll = lies(hand, s('2026-03-01', 61, 90, 'Drei')), p = k.parseBuch;
  const weg = k.aendereSitzung(voll, p(voll).sitzungen[0]!, null);
  assert.deepEqual([k.wiederOffen(p(voll), p(weg)), k.wiederOffen(p(voll), p(voll)), k.wiederOffen(p(weg), p(hand))], [true, false, false]);
});

test('Wie oft gelesen', () => {
  let t = '---\nlesebuch: true\nseiten: 20\n---\n- [ ] A (ab S. 1)\n';
  const oft = (stand: k.Stand) => { const b = { frueher: k.parseBuch(t).runden.slice(0, -1), stand }; return [k.wieOft(b), k.oftText(b).replace('\u00a0', ' ')]; };
  assert.deepEqual([oft('Will ich lesen'), oft('Fertig')], [[0, ''], [1, '']]);
  t = k.neueRunde(t, '2026-02-01', { fertig: '2026-01-05', bewertung: 4, fazit: 'Gut' });
  assert.deepEqual([oft('Lese ich'), oft('Fertig')], [[1, '1× gelesen'], [2, '2× gelesen']]);
  // Von Hand abgehakt und ohne Datum zählt mit, ein abgebrochener Durchgang nicht
  t = k.neueRunde(t, '2026-03-01', { fertig: '', bewertung: 0, fazit: '', stand: 'Fertig' });
  assert.match(t, /\nDurchgang 2, fertig gelesen\n/);
  t = k.neueRunde(t, '2026-04-01', { fertig: '', bewertung: 2, fazit: 'nicht fertig geworden', stand: 'Abgebrochen' });
  assert.deepEqual([oft('Lese ich'), oft('Fertig')], [[2, '2× gelesen'], [3, '3× gelesen']]);
  t = k.neueRunde(t, '2026-05-01', { fertig: '2026-04-09', bewertung: 0, fazit: 'Diesmal nicht fertig geworden mit Kapitel 3', stand: 'Fertig' });
  assert.equal(oft('Lese ich')[0], 3);
});
