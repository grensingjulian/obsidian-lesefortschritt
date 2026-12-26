import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as b from '../src/bibellesen.ts';
import { buchZu, kapitelzahl, kapitelText, BUCHZAHL } from '../src/bibel.ts';
import { VERSE } from '../src/bibelverse.ts';
import { letzteTage } from '../src/kern.ts';

const lies = (t: string) => b.stellenText(b.liesStellen(t).stellen);
const kap = (t: string) => b.kapitelIn(b.liesStellen(t).stellen);
const lesung = (datum: string, t: string, minuten = 0): b.Lesung => ({ datum, stellen: b.liesStellen(t).stellen, minuten });
const plan = (teil: Partial<b.Bibelplan>): b.Bibelplan => ({ name: 'P', von: '2026-12-01', bis: '2026-12-10', text: 'Mk', neuAb: '', ...teil });

test('Verstabelle passt zu den Kapiteln', () => {
  assert.equal(VERSE.length, BUCHZAHL);
  VERSE.forEach((x, i) => { assert.equal(x.length, kapitelzahl(i)); assert.ok(x.every((n) => n > 0 && n <= 176)); });
  assert.equal(b.alleKapitel().length, 1189);
  assert.equal(b.GRUPPEN.flatMap((g) => g.buecher()).length, 66);
});

test('Stellen lesen: ganze Bücher, Bereiche, Folgestellen, Verse', () => {
  assert.deepEqual(['Römer', 'Gen–Dtn', 'Röm 3-5', 'röm 3, 21–31', 'Ps 1; 5; 7–9', 'Mt 5,3–12; 6,9', '1 Sam 30 – 2 Sam 2', '1. Mose 1 und Psalm 23', 'Röm 3, 1 Kor 13', 'Jud 5', 'Phlm', 'Röm 3,21–4,25', 'Röm 3,21ff'].map(lies),
    ['Röm', 'Gen–Dtn', 'Röm 3–5', 'Röm 3,21–31', 'Ps 1; Ps 5; Ps 7–9', 'Mt 5,3–12; Mt 6,9', '1 Sam 30–31; 2 Sam 1–2', 'Gen 1; Ps 23', 'Röm 3; 1 Kor 13', 'Jud 1,5', 'Phlm', 'Röm 3,21–4,25', 'Röm 3,21–31']);
  // Was in der Notiz steht, liest sich wieder genauso
  for (const x of ['Röm', 'Gen–Dtn', 'Ps 1; Ps 5; Ps 7–9', 'Jud 1,5', 'Röm 3,21–4,25', '1 Sam 30–31; 2 Sam 1–2', 'Phlm']) assert.equal(lies(x), x);
});

test('Unklares wird genannt, nicht verschluckt', () => {
  assert.deepEqual(['Röm 17', 'Röm 14–20', 'Offb–Gen', 'Quatsch', 'Ps 0', 'Röm 3 bla', 'Phlm 40'].map((x) => b.liesStellen(x).unklar), [['Röm 17'], ['Röm 14–20'], ['Offb–Gen'], ['Quatsch'], ['Ps 0'], ['Röm 3 bla'], ['Phlm 40']]);
  assert.deepEqual(b.liesStellen('Röm 3; ; Gal 2.').unklar, []);
});

test('Spätschriften nur auf Wunsch, einzeln genannt immer', () => {
  assert.equal(kap('Gen–Offb').length, 1189);
  assert.deepEqual(['Tob', 'Dan', 'Dan 13'].map((x) => kap(x).length), [14, 12, 1]);
  assert.equal(lies('Dan'), 'Dan 1–12', 'bleibt gleich, wenn sich der Umfang ändert');
  b.setzeSpaet(true);
  try { assert.equal(kap('Gen–Offb').length, 1189 + 14 + 16 + 16 + 15 + 19 + 51 + 6 + 2); } finally { b.setzeSpaet(false); }
});

test('Notiz: eintragen, zusammenfassen, ändern, herausnehmen', () => {
  let t = b.trageLesungEin(b.BIBELDATEI, lesung('2026-12-24', 'Gen 2'), true);
  t = b.trageLesungEin(t, lesung('2026-12-24', 'Gen 1'), true);
  t = b.trageLesungEin(t, lesung('2026-12-24', 'Gen 3'), true);
  assert.match(t, /## Leseprotokoll\n\n- 2026-12-24 \| Gen 1–3\n$/);
  // Noch einmal dasselbe Kapitel und Einträge mit Minuten bleiben für sich
  t = b.trageLesungEin(t, lesung('2026-12-24', 'Gen 2'), true);
  t = b.trageLesungEin(t, lesung('2026-12-24', 'Ps 23', 12), true);
  assert.deepEqual(b.parseBibel(t).lesungen.map((x) => [b.stellenText(x.stellen), x.minuten]), [['Gen 1–3', 0], ['Gen 2', 0], ['Ps 23', 12]]);
  t = b.nimmHeraus(t, '2026-12-24', kap('Gen 2')[0]!);
  t = b.nimmHeraus(t, '2026-12-24', kap('Gen 2')[0]!);
  assert.deepEqual(b.parseBibel(t).lesungen.map((x) => b.stellenText(x.stellen)), ['Gen 1; Gen 3', 'Ps 23']);
  assert.equal(b.nimmHeraus(t, '2026-12-24', kap('Ps 23')[0]!), t, 'mit Minuten eingetragen');
  const alt = b.parseBibel(t).lesungen[1]!, mitId = t.replace('| 12 min', '| 12 min ^abc');
  assert.match(b.aendereLesung(mitId, alt, { ...alt, minuten: 15 }), /- 2026-12-24 \| Ps 23 \| 15 min \^abc\n/);
  assert.ok(!b.aendereLesung(t, alt, null).includes('Ps 23'));
  assert.equal(b.aendereLesung(b.BIBELDATEI, alt, null), b.BIBELDATEI);
});

test('Notiz: Pläne, Unlesbares und zweite Notiz', () => {
  const p = plan({ name: 'Markus', neuAb: '2026-12-05' });
  let t = b.setzeBibelplan(b.BIBELDATEI, ['Markus'], p);
  assert.match(t, /## Lesepläne\n\n- Markus \| 2026-12-01 bis 2026-12-10 \| Mk \| neu verteilt ab 2026-12-05\n/);
  assert.deepEqual(b.parseBibel(t).plaene, [p]);
  t = b.setzeBibelplan(t, ['markus'], { ...p, name: 'Mk', neuAb: '' });
  assert.deepEqual(b.parseBibel(t).plaene.map((x) => x.name), ['Mk']);
  assert.deepEqual(b.parseBibel(b.setzeBibelplan(t, ['Mk'], null)).plaene, []);
  const x = b.parseBibel('- 2026-02-31 | Röm 3\n- 2026-12-24 | Quatsch\n- 2026-12-24 | Röm 3; Quatsch\n- [ ] Aufgabe\n- X | 2026-12-10 bis 2026-12-01 | Mk\n- 2026-12-24 | Röm 4');
  assert.deepEqual([x.lesungen.length, x.plaene.length, x.fehlerhaft.length], [2, 0, 4]);
  const kopie = b.parseBibel('- 2026-12-24 | Röm 4\n- 2026-12-23 | Röm 5\n- 2026-12-23 | Röm 5');
  assert.deepEqual(b.vereineBibeln([x, kopie]).lesungen.map((l) => l.datum.slice(8)), ['23', '23', '24', '24']);
});

test('Wie oft gelesen: Verse über mehrere Tage ergeben ein Kapitel', () => {
  const s = b.staende([lesung('2026-12-20', 'Röm 3,1–20'), lesung('2026-12-22', 'Röm 3,21–31'), lesung('2026-12-24', 'Röm 3,21–4,25'), lesung('2026-12-23', 'Ps 51,1–19')]);
  assert.deepEqual(s.get(kap('Röm 3')[0]!)!.ganz, ['2026-12-22']);
  assert.ok(Math.abs(s.get(kap('Röm 3')[0]!)!.anteil - 11 / 31) < 1e-9);
  assert.equal(s.get(kap('Röm 3')[0]!)!.zuletzt, '2026-12-24');
  assert.deepEqual(s.get(kap('Röm 4')[0]!)!.ganz, ['2026-12-24']);
  assert.deepEqual(s.get(kap('Ps 51')[0]!)!.ganz, ['2026-12-23'], 'andere Verszählung');
});

test('Farbstufen', () => {
  const s = (ganz: string[], zuletzt: string) => ({ ganz, zuletzt, anteil: 0 }), heute = '2026-12-24';
  assert.deepEqual([undefined, s([], heute), s([heute], heute), s(Array(9).fill(heute), heute)].map((x) => b.kapitelstufe('oft', x, heute)), [0, 0.5, 1, 4]);
  assert.deepEqual(['2026-12-24', '2026-11-01', '2026-02-01', '2024-01-01'].map((d) => b.kapitelstufe('frisch', s([], d), heute)), [4, 3, 2, 1]);
});

test('Plan: jedes Kapitel genau einmal, Tage etwa gleich lang', () => {
  const laenge = (x: number[]) => x.reduce((n, y) => n + VERSE[Math.floor(y / 1000)]![y % 1000 - 1]!, 0);
  for (const v of b.VORLAGEN) for (const r of b.reihen(v.text)) {
    const t = b.verteileTage(r, v.tage);
    assert.equal(t.length, v.tage);
    assert.deepEqual(t.flat(), r, v.name);
    if (r.length >= v.tage) assert.ok(t.every((x) => x.length), `${v.name}: leerer Tag`);
  }
  const jahr = b.verteileTage(kap('Gen–Offb'), 365).map(laenge), mittel = jahr.reduce((a, x) => a + x, 0) / 365;
  assert.ok(Math.max(...jahr) <= 2.2 * mittel, `längster Tag ${Math.max(...jahr)}, Mittel ${mittel}`);
  const psalmen = b.verteileTage(kap('Ps'), 30);
  assert.deepEqual(psalmen.find((x) => x.some((y) => kapitelText(y) === 'Ps 119')), kap('Ps 119'), 'Ps 119 steht allein');
  // Weniger Kapitel als Tage: gleichmäßig verteilt, nie zwei an einem Tag
  assert.deepEqual(b.verteileTage(kap('Gal'), 12).map((x) => x.length), [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0]);
  assert.deepEqual(b.reihen('Gen–Offb + Ps').map((x) => x.length), [1189]);
  // Reihen laufen nebeneinander
  const s = b.planstand(plan({ text: 'Gen 1–10 + Mt 1–10' }), [], '2026-12-01');
  assert.equal(b.kapitelFest(s.heute), 'Gen\u00a01; Mt\u00a01');
});

test('Planstand: pünktlich, nachgeholt, Rückstand, voraus', () => {
  const p = plan({ text: 'Joh 1–10' }), tage = letzteTage(p.bis, 10);
  const s = b.planstand(p, [lesung('2026-11-30', 'Joh 4'), lesung(tage[0]!, 'Joh 1'), lesung(tage[3]!, 'Joh 2'), lesung(tage[4]!, 'Joh 5–7')], tage[4]!);
  assert.deepEqual(s.tage.map((t) => t.stand), ['puenktlich', 'spaet', 'offen', 'offen', 'puenktlich', 'puenktlich', 'puenktlich', 'kommt', 'kommt', 'kommt']);
  assert.deepEqual([b.kapitelFest(s.rueckstand), s.rueckstandTage, s.voraus, s.gelesen, s.gesamt], ['Joh\u00a03–4', 2, 2, 5, 10]);
  assert.equal(b.planstand(p, [], '2026-11-01').rueckstandTage, 0);
});

test('Rest neu verteilen: kein Rückstand, nichts geht verloren', () => {
  const p = plan({ text: 'Joh 1–10', neuAb: '2026-12-06' });
  const l = [lesung('2026-12-01', 'Joh 1'), lesung('2026-12-02', 'Joh 2'), lesung('2026-12-06', 'Joh 3')];
  const s = b.planstand(p, l, '2026-12-06');
  assert.equal(s.rueckstandTage, 0);
  assert.deepEqual(s.tage.flatMap((t) => t.kapitel).sort((a, c) => a - c), kap('Joh 1–10'));
  assert.deepEqual(s.tage.map((t) => t.kapitel.length).slice(0, 5), [1, 1, 0, 0, 0]);
  assert.equal(b.kapitelFest(s.heute), 'Joh\u00a03–4');
  assert.equal(buchZu('Joh'), Math.floor(s.heute[0]! / 1000));
});

test('Teile auswählen: Gruppen, Bücher und Kapitel', () => {
  const nr = (...x: string[]) => x.map((y) => buchZu(y)!), teil = (name: string) => b.TEILE.find((x) => x.name === name)!.buecher();
  assert.equal(b.setzeBuecher('', teil('Altes Testament'), true), 'Gen–Mal', 'überspringt Spätschriften');
  assert.equal(b.setzeBuecher('Gen–Mal', teil('Neues Testament'), true), 'Gen–Offb');
  assert.equal(b.setzeBuecher('Mt–Offb', nr('Röm'), false), 'Mt–Apg; 1 Kor–Offb');
  assert.equal(b.setzeBuecher('Mt–Apg; 1 Kor–Offb', nr('Röm'), true), 'Mt–Offb');
  assert.equal(b.setzeBuecher('Mt–Offb', nr('Röm'), [1, 8]), 'Mt–Apg; Röm 1–8; 1 Kor–Offb');
  assert.equal(b.setzeBuecher('Röm 1–8', nr('Röm'), true), 'Röm');
  assert.equal(b.setzeBuecher('Dan; Mk', nr('Jud', 'Dan'), true), 'Dan; Mk; Jud');
  assert.equal(b.setzeBuecher('Röm', nr('Röm'), false), '');
  // Eigene Ordnung und Reihen bleiben, Neues kommt zu seinem Testament
  assert.equal(b.setzeBuecher('Röm; Mk', nr('Lk'), true), 'Röm; Mk–Lk');
  assert.equal(b.setzeBuecher('Röm; Mk; Ps', nr('Mk'), [2, 3]), 'Röm; Mk 2–3; Ps');
  assert.equal(b.setzeBuecher('Gen–Mal + Mk–Offb', nr('Mt'), true), 'Gen–Mal + Mt–Offb');
  assert.equal(b.setzeBuecher('Ps 1; Röm; Ps 5 + Ps 7', nr('Ps'), true), 'Ps; Röm');
  b.setzeSpaet(true);
  try { assert.equal(b.setzeBuecher('', teil('Altes Testament'), true), 'Gen–Mal'); assert.equal(kap('Gen–Mal').length, teil('Altes Testament').flatMap(b.kapitelVon).length); } finally { b.setzeSpaet(false); }
  // Jeder Umfang liest sich wieder genauso, auch ohne ein beliebiges Buch
  for (const x of teil('Altes Testament')) {
    const t = b.setzeBuecher('Gen–Mal', [x], false);
    assert.deepEqual(kap(t), kap('Gen–Mal').filter((y) => Math.floor(y / 1000) !== x), t);
    assert.equal(b.setzeBuecher(t, [x], true), 'Gen–Mal');
  }
  const wahl = b.buchwahl('Mk; Röm 1–8 + Ps 1; 5');
  assert.deepEqual(nr('Mk', 'Röm', 'Ps', 'Mt').map((x) => [wahl(x).stand, wahl(x).text]), [['ganz', 'Mk'], ['teils', 'Röm 1–8'], ['teils', 'Ps …'], ['nicht', 'Mt']]);
});

test('Name und Dauer zur Auswahl', () => {
  assert.deepEqual(['Gen–Offb', 'Mt–Offb + Ps', 'Röm–Phlm', 'Mk; Röm 1–8', 'Röm', '', 'Quatsch', 'Mt–Lk; Röm–2 Thess'].map(b.planName),
    ['Ganze Bibel', 'Neues Testament, Psalmen', 'Paulusbriefe', 'Markus, Röm 1–8', 'Römer', '', '', 'Matthäus, Markus, Lukas, Römer, 1. Korinther …']);
  assert.deepEqual(['Mk', 'Phlm', 'Ps'].map(b.vorschlagTage), [5, 1, 50]);
});

test('Bibelteile eines Termins: heute dran, offen, ab wann es zählt', () => {
  const heute = '2026-12-24', stand = (l: b.Lesung[], datum = '2026-12-28', ab = '2026-12-20') => b.terminstand({ text: 'Gal; Joh 1', ab }, l, datum, heute);
  let s = stand([]);
  assert.deepEqual([s.gesamt, s.offen, b.kapitelFest(s.heute), s.heute.length + s.rest.length], [7, 7, 'Gal\u00a01–2', 7]);
  // Heute Gelesenes verkleinert das Ziel von heute nicht, gestern Gelesenes ist erledigt
  s = stand([lesung(heute, 'Gal 1')]);
  assert.deepEqual([s.offen, b.kapitelFest(s.heute)], [6, 'Gal\u00a01–2']);
  s = stand([lesung('2026-12-23', 'Gal 1–2')]);
  assert.deepEqual([s.offen, s.heute[0], s.rest.length + s.heute.length], [5, kap('Gal 3')[0], 5]);
  // Früher Gelesenes zählt nur ohne Datum
  assert.deepEqual([stand([lesung('2020-01-01', 'Gal')]).offen, stand([lesung('2020-01-01', 'Gal')], undefined, '').offen], [7, 1]);
  // Am Tag des Termins und danach ist nichts mehr verteilt
  for (const d of [heute, '2026-12-01']) assert.deepEqual([stand([], d).heute, stand([], d).rest.length], [[], 7]);
});
