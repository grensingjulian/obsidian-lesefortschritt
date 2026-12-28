import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../src/kern.ts';
import * as m from '../src/mobil.ts';
import { seitenkarte } from '../src/auswertung.ts';
import { bearbeiteKapitel, ergaenzeKapitel, liesInhalt, neueNotiz } from '../src/inhalt.ts';
import { ergaenzeSitzungen } from '../src/zwilling.ts';

// 5 Mobilseiten je Originalseite, im zweiten Kapitel 10
const EINGABE = `%%mobil%%
Kapitel | Original | Handy
--- | --- | ---
# Teil 1
Einleitung | 1 | 1
Taufe | 21 | 101
Abendmahl | 31 | 201
Ende | 50 | 300`;
const NOTIZ = neueNotiz(EINGABE, { seiten: 50 });
const buche = (t: string, zeit: string, abschnitt: string, von: number, bis: number) => {
  const mobil = { von, bis };
  return k.bucheSitzung(t, { datum: '2026-12-28', zeit, minuten: 10, seiten: m.originalseiten(k.parseBuch(t).ausgabe!, mobil)!, mobil, abschnitt }, null);
};

test('Seitenzahlen über 9999', () => {
  const x = liesInhalt('CHAPTER V: ON CELIBACY 10087\nII: CALUMNIES 10123\nAPPENDIX 11800\nEnd 11900');
  assert.deepEqual([x.zeilen.map((z) => [z.titel, z.von]), x.ende, x.hinweise], [[['CHAPTER V: ON CELIBACY', 10087], ['II: CALUMNIES', 10123], ['APPENDIX', 11800]], 11900, []]);
  const b = k.parseBuch(neueNotiz('A 1\nB 10087', { seiten: 11900 }));
  assert.equal(seitenkarte(b)!.minuten.length, 11900);
  assert.equal(liesInhalt('Die Zeit nach 1945', '', 300).zeilen[0]!.von, null);
});

test('Tabelle für zwei Ausgaben anlegen und lesen', () => {
  const b = k.parseBuch(NOTIZ);
  assert.deepEqual(b.abschnitte.map((a) => [a.id, k.seitenText(a.seiten)]), [['Teil 1 › Einleitung', 'S. 1–20'], ['Teil 1 › Taufe', 'S. 21–30'], ['Teil 1 › Abendmahl', 'S. 31–50']]);
  assert.match(NOTIZ, /\n%%mobil%%\n\n\| Kapitel \| Original \| Handy \|\n\| --- \| --- \| --- \|\n\| Einleitung \| 1 \| 1 \|\n(.*\n)*\| Ende \| 50 \| 300 \|\n\n## Leseprotokoll\n$/);
  assert.deepEqual([b.ausgabe!.name, b.ausgabe!.letzte], ['Handy', 300]);
  assert.deepEqual(b.abschnitte.map((a) => m.mobilseiten(b.ausgabe!, a)), [{ von: 1, bis: 100 }, { von: 101, bis: 200 }, { von: 201, bis: 300 }]);
  // Ohne Tabelle, ohne Marke und im Codeblock ändert sich nichts
  assert.equal(k.parseBuch(NOTIZ.replace('%%mobil%%', '')).ausgabe, null);
  assert.equal(k.parseBuch(NOTIZ.replace('%%mobil%%', '```\n%%mobil%%').replace('## Lese', '```\n## Lese')).ausgabe, null);
  // Von Hand: die Seitenzahl steht nur bei „Ende“
  assert.equal(k.parseBuch('- [ ] A (ab S. 1)\n\n%% Mobil %%\n| | Original | Mobil |\n|:--|--:|--:|\n| A | 1 | 1 |\n| Ende | 50 | 300 |').abschnitte[0]!.seiten!.bis, 50);
});

test('Umrechnen in beide Richtungen', () => {
  const a = k.parseBuch(NOTIZ).ausgabe!;
  const o = (von: number, bis: number) => m.originalseiten(a, { von, bis });
  assert.deepEqual([o(1, 100), o(1, 5), o(101, 200), o(96, 110), o(201, 300)], [{ von: 1, bis: 20 }, { von: 1, bis: 1 }, { von: 21, bis: 30 }, { von: 20, bis: 21 }, { von: 31, bis: 50 }]);
  // Angefangene Originalseiten zählen erst, wenn sie fertig sind, dann aber ganz
  assert.deepEqual([o(1, 4), o(1, 9), o(10, 10), o(5, 5)], [null, { von: 1, bis: 1 }, { von: 2, bis: 2 }, { von: 1, bis: 1 }]);
  for (let s = 1; s <= 50; s++) assert.equal(m.nachOriginal(a, m.mobilseite(a, s)), s);
  // Beliebig gestückelt gelesen ergibt lückenlos dasselbe wie am Stück
  for (const schritt of [1, 3, 7, 40]) {
    const da = new Set<number>();
    for (let v = 1; v <= 300; v += schritt) { const x = o(v, Math.min(300, v + schritt - 1)); if (x) for (let s = x.von; s <= x.bis; s++) da.add(s); }
    assert.equal(da.size, 50, String(schritt));
  }
  // Ohne „Ende“ gilt der Durchschnitt
  const ohne = m.ausgabe('', [{ titel: 'A', von: 11, bis: null, mobil: 51 }, { titel: 'B', von: 21, bis: null, mobil: 101 }])!;
  assert.deepEqual([m.nachOriginal(ohne, 151), m.nachOriginal(ohne, 1), m.mobilseite(ohne, 31), m.mobilseite(ohne, 1), ohne.letzte], [31, 1, 151, 1, null]);
  assert.equal(m.ausgabe('', [{ titel: 'A', von: 11, bis: null, mobil: 51 }]), null);
});

test('Mehrere Kapitel auf derselben Originalseite', () => {
  const b = k.parseBuch(neueNotiz('%%mobil%%\nAPPENDIX | 520 | 10112\nI: COMPLAINTS | 520 | 10112\nII: CALUMNIES | 520 | 10123\nSPECIAL ONES | 521 | 10127\nEnd | 530 | 10200'));
  assert.deepEqual(b.abschnitte.map((a) => m.mobilseiten(b.ausgabe!, a)!), [{ von: 10112, bis: 10122 }, { von: 10112, bis: 10122 }, { von: 10123, bis: 10126 }, { von: 10127, bis: 10200 }]);
  assert.equal(k.mobilStelle(b, 520, b.abschnitte[2]), 10123);
});

test('Mobil gelesen zählt in Originalseiten, und weiter geht es genau dort', () => {
  let t = buche(NOTIZ, '10:00', 'Teil 1 › Einleitung', 1, 47);
  assert.match(t, /\| S\. 1–9 \| Teil 1 › Einleitung \| Mobil 1–47\n/);
  let b = k.parseBuch(t), w = k.weiterlesen(b)!;
  assert.equal(k.fortschritt(k.werte(b)), 9 / 50);
  assert.deepEqual([w.seite, k.mobilStelle(b, w.seite, w.abschnitt)], [10, 48]);
  // Zu wenig für eine Originalseite: Die Zeit zählt, der Fortschritt nicht
  t = buche(t, '11:00', 'Teil 1 › Einleitung', 48, 48);
  assert.match(t, /\| – \| Teil 1 › Einleitung \| Mobil 48\n/);
  b = k.parseBuch(t); w = k.weiterlesen(b)!;
  assert.deepEqual([b.sitzungen.length, b.fehlerhaft, w.seite, k.mobilStelle(b, w.seite, w.abschnitt)], [2, [], 10, 49]);
  t = buche(t, '12:00', 'Teil 1 › Einleitung', 49, 110);
  b = k.parseBuch(t); w = k.weiterlesen(b)!;
  assert.deepEqual([b.abschnitte.map((a) => a.status), w.seite, k.mobilStelle(b, w.seite, w.abschnitt)], [['x', '/', ' '], 22, 111]);
  // Danach auf Papier weiter: Es wird umgerechnet
  t = k.bucheSitzung(t, { datum: '2026-12-28', zeit: '13:00', minuten: 5, seiten: { von: 22, bis: 24 }, abschnitt: 'Teil 1 › Taufe' }, null);
  b = k.parseBuch(t);
  assert.equal(k.mobilStelle(b, k.weiterlesen(b)!.seite), 141);
});

test('Ein Stück am Kapitelanfang bleibt beim Kapitel', () => {
  const b = k.parseBuch(buche(buche(NOTIZ, '10:00', 'Teil 1 › Einleitung', 1, 100), '11:00', 'Teil 1 › Taufe', 101, 104)), w = k.weiterlesen(b)!;
  assert.deepEqual([w.abschnitt.titel, w.seite, k.mobilStelle(b, w.seite, w.abschnitt), b.abschnitte[1]!.status], ['Taufe', 21, 105, '/']);
});

test('Mobilseiten überstehen Umbenennen, Zeitzone, Ändern und Zusammenführen', () => {
  const s: k.Sitzung = { datum: '2026-12-28', zeit: '10:00', minuten: 10, seiten: { von: 1, bis: 9 }, mobil: { von: 1, bis: 47 }, zone: -300, abschnitt: 'Teil 1 › Einleitung' };
  let t = k.bucheSitzung(NOTIZ, s, null);
  assert.match(t, /Einleitung \| Mobil 1–47 \| UTC-05:00\n/);
  assert.deepEqual(k.parseBuch(ergaenzeSitzungen(NOTIZ, k.parseBuch(t))).sitzungen[0]!.mobil, s.mobil);
  t = t.replace('UTC-05:00', 'UTC-05:00 ^abc');
  t = bearbeiteKapitel(t, k.parseBuch(t).abschnitte.map((a) => ({ id: a.id, titel: a.titel === 'Einleitung' ? 'Anfang | Neu' : a.titel, von: a.seiten!.von + (a.titel === 'Taufe' ? 1 : 0), weg: false })), new Map()).text;
  assert.match(t, /Teil 1 › Anfang \| Neu \| Mobil 1–47 \| UTC-05:00 \^abc\n/);
  assert.match(t, /\n\| Anfang \\\| Neu \| 1 \| 1 \|\n\| Taufe \| 22 \| 101 \|\n/);
  const b = k.parseBuch(t);
  assert.deepEqual([b.sitzungen[0]!.mobil, b.sitzungen[0]!.zone, m.mobilseiten(b.ausgabe!, b.abschnitte[0]!)], [s.mobil, -300, { von: 1, bis: 100 }]);
  t = k.aendereSitzung(t, b.sitzungen[0]!, { ...b.sitzungen[0]!, seiten: { von: 1, bis: 3 }, mobil: { von: 1, bis: 15 } });
  assert.match(t, /\| S\. 1–3 \| .* \| Mobil 1–15 \| UTC-05:00 \^abc\n/);
});

test('Tabelle nachtragen und berichtigen', () => {
  const alt = '---\nseiten: 50\n---\n- [x] A (ab S. 1)\n- [ ] C (ab S. 31)\n\n## Leseprotokoll\n\n- 2026-12-24 20:15 | 35 min | S. 1–30 | A\n';
  let t = ergaenzeKapitel(alt, '%%mobil%%\nA | 1 | 1\nB | 21 | 101\nC | 31 | 201');
  let b = k.parseBuch(t);
  assert.deepEqual([b.abschnitte.map((a) => a.titel), b.sitzungen.length, b.ausgabe!.punkte.length], [['A', 'B', 'C'], 1, 3]);
  t = ergaenzeKapitel(t, '%%mobil%%\nD | 41 | 260\nB | 21 | 111\nEnde | 50 | 300');
  b = k.parseBuch(t);
  assert.deepEqual(m.liesTabelle(t.split('\n'))!.paare.map((p) => [p.titel, p.mobil]), [['A', 1], ['B', 111], ['C', 201], ['D', 260], ['Ende', 300]]);
  assert.equal(t.match(/%%mobil%%/g)!.length, 1);
  assert.equal(b.abschnitte.length, 4);
});

test('Hinweise bei falschen Zeilen', () => {
  const namen = (t: string, e: k.Einheit = '') => liesInhalt(t, e).hinweise;
  assert.deepEqual(namen(EINGABE), []);
  assert.match(namen('%%mobil%%\nA 1 1\nON CELIBACY 10087\nEnde 50 300').join(), /^„ON CELIBACY 10087“ braucht zwei Seitenzahlen/);
  const x = liesInhalt('%%mobil%%\nA | 1 | 1\nB | 21 | 9999\nC | 31 | 201\nEnde | 50 | 300');
  assert.match(x.hinweise.join('\n'), /^„B“ passt nicht in die Reihe \(S\. 21 und 9999\).*$/);
  assert.equal(m.mobilseite(m.ausgabe('', x.tabelle!.paare)!, 16), 101);
  assert.match(namen('%%mobil%%\nA | 1 | 1', '%').join(), /Gedrucktes Buch/);
  assert.doesNotMatch(neueNotiz('%%mobil%%\nA | 1 | 1', { format: 'E-Book' }), /mobil/);
});

test('Römische Seiten mit festem Ende', () => {
  const t = neueNotiz('%%mobil%%\nVorwort | IX–XVIII | 3\nA | 1 | 23\nEnde | 50 | 272'), b = k.parseBuch(t), a = b.ausgabe!;
  assert.deepEqual(b.abschnitte.map((x) => [k.seitenText(x.seiten), m.mobilseiten(a, x)]), [['S. IX–XVIII', { von: 3, bis: 22 }], ['S. 1–50', { von: 23, bis: 272 }]]);
  assert.deepEqual([m.originalseiten(a, { von: 3, bis: 22 }), m.originalseiten(a, { von: 3, bis: 30 })], [{ von: -991, bis: -982 }, undefined]);
});
