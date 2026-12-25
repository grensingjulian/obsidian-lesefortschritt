import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as b from '../src/bibellesen.ts';
import { readdirSync, readFileSync } from 'node:fs';
import { BUCHZAHL, buchKurz, buchName, buchZu } from '../src/bibel.ts';
import * as z from '../src/bibelzeit.ts';
import { liesStrichliste } from '../src/strichliste.ts';

const liste = (t: string) => liesStrichliste(t).striche.map((x) => `${b.stellenText(x.stellen)} ${x.mal}`);
const stellen = (t: string) => b.liesStellen(t).stellen;
const kap = (t: string) => b.kapitelIn(stellen(t))[0]!;

test('Strichliste lesen: Zahlen, Striche, Häkchen, Listen und Tabellen', () => {
  for (const [ein, aus] of [
    ['Röm 5x', 'Röm 5'], ['Röm: 5', 'Röm 5'], ['Röm 5 mal', 'Röm 5'], ['5× Röm', 'Röm 5'], ['Röm\t5', 'Röm 5'], ['Röm;5', 'Röm 5'], ['Röm = 5', 'Röm 5'], ['Röm – 5', 'Röm 5'], ['- Röm | 5×', 'Röm 5'], ['| Röm | 5 |', 'Röm 5'],
    ['Röm |||', 'Röm 3'], ['Röm | |||', 'Röm 3'], ['Röm IIII', 'Röm 4'], ['Röm ~~||||~~ ||', 'Röm 7'], ['Röm: ✓✓', 'Röm 2'], ['Ps 23 xxx', 'Ps 23 3'], ['- [x] Röm', 'Röm 1'],
    ['Röm', 'Röm 1'], ['1. Mose: 3', 'Gen 3'], ['1 Kor 2x', '1 Kor 2'], ['1 Kor 13: 20', '1 Kor 13 20'], ['Ps 119 12x', 'Ps 119 12'], ['Röm 8,28–39: 7', 'Röm 8,28–39 7'],
    // Stellen, keine Anzahl
    ['Röm 5', 'Röm 5 1'], ['Joh 3:16', 'Joh 3,16 1'], ['Röm 3 – 5', 'Röm 3–5 1'], ['Röm 3–5: 2', 'Röm 3–5 2'], ['Gal, Eph, 1 Thess: 2', 'Gal–Eph; 1 Thess 2'],
    ['NT: 2', 'Mt–Offb 2'], ['Paulusbriefe 3x', 'Röm–Phlm 3'],
  ] as const) assert.deepEqual(liste(ein), [aus], ein);
  assert.deepEqual(liste('# Meine Liste\n\n| Buch | Anzahl |\n| --- | --- |\n| Röm | 2 |\n- [ ] Gal\nEph:\nPhil: 0\nRöm I'), ['Röm 3'], 'gleiche Stellen zusammen, Leeres übersprungen');
  assert.deepEqual(liesStrichliste('Röm 17: 3\nQuatsch\nHab: ?\nGal 2x').unklar, ['Röm 17: 3', 'Quatsch', 'Hab: ?']);
});

test('Strichliste in der Notiz: anlegen, zählen, löschen, Bemerkungen bleiben', () => {
  const ja = () => true, setze = (n: number) => () => n;
  let t = b.setzeStriche(b.BIBELDATEI, [{ stellen: stellen('Röm'), neu: setze(5) }, { stellen: stellen('Ps 23'), neu: setze(12) }, { stellen: stellen('Gal'), neu: setze(0) }], ja);
  assert.match(t, /## Strichliste\n\n- Röm \| 5×\n- Ps 23 \| 12×\n$/);
  t = b.setzeStriche(t.replace('5×', '5× seit 2010'), [{ stellen: stellen('Röm'), neu: (x) => x + 1 }], ja);
  assert.match(t, /- Röm \| 6× seit 2010\n/);
  // Von Hand gemachte Striche und doppelte Zeilen zählen zusammen
  t = b.setzeStriche(`${t}- Röm | |||\n`, [{ stellen: stellen('Röm'), neu: (x) => x + 1 }], ja);
  assert.deepEqual(b.parseBibel(t).striche.map((x) => [b.stellenText(x.stellen), x.mal]), [['Röm', 10], ['Ps 23', 12]]);
  assert.equal(t.split('Röm').length, 2);
  t = b.setzeStriche(t, [{ stellen: stellen('Röm'), neu: setze(0) }], ja);
  assert.ok(!t.includes('Röm') && t.includes('Ps 23'));
  assert.equal(b.setzeStriche(b.BIBELDATEI, [{ stellen: stellen('Röm'), neu: setze(1) }], () => false), b.BIBELDATEI);
  assert.deepEqual(b.parseBibel('- Quatsch | 3×').fehlerhaft, ['- Quatsch | 3×']);
  assert.deepEqual(b.parseBibel('- 2026-12-24 | Röm 3 | 20 min\n- Plan | 2026-12-01 bis 2026-12-10 | Mk').striche, []);
  // Zwei Notizen nach einer Sync-Kopie: Es gilt die höhere Zahl, nicht die Summe
  const zwei = b.vereineBibeln(['- Röm | 3×', '- Röm | 5×\n- Gen | 1×'].map(b.parseBibel));
  assert.deepEqual(zwei.striche.map((x) => [b.stellenText(x.stellen), x.mal]), [['Gen', 1], ['Röm', 5]]);
});

test('Striche zählen bei „wie oft“, haben aber kein Datum', () => {
  const striche = [{ stellen: stellen('Röm'), mal: 3 }, { stellen: stellen('Röm 8,28–39'), mal: 7 }, { stellen: stellen('Joh 3,16'), mal: 9 }];
  const s = b.staende([{ datum: '2026-12-24', stellen: stellen('Röm 8'), minuten: 0 }], striche);
  assert.deepEqual([s.get(kap('Röm 8'))!.ganz.length, s.get(kap('Röm 8'))!.zuletzt, s.get(kap('Röm 1'))!.ganz.length, s.get(kap('Röm 1'))!.zuletzt], [4, '2026-12-24', 3, '']);
  assert.deepEqual([s.get(kap('Joh 3'))!.ganz.length, b.kapitelstufe('oft', s.get(kap('Joh 3')), '2026-12-24')], [0, 0.5]);
  assert.deepEqual(['Röm 1', 'Röm 8'].map((x) => b.kapitelstufe('frisch', s.get(kap(x)), '2026-12-24')), [1, 4]);
});

test('Zeittafel: jedes Buch hat eine Zeit, nichts überschneidet sich', () => {
  for (let i = 0; i < BUCHZAHL; i++) {
    const x = z.buchzeit(i);
    assert.ok(x, buchKurz(i));
    assert.ok(buchName(i).length >= buchKurz(i).length, buchName(i));
    for (const [a, e] of [x.schrift, ...(x.inhalt ? [x.inhalt] : [])]) assert.ok(a <= e && a !== 0, buchKurz(i));
  }
  b.setzeSpaet(true);
  try {
    for (const [teil, gruppen] of [[z.AT_LANG, b.GRUPPEN.slice(0, 4)], [z.NT, b.GRUPPEN.slice(4)]] as const) for (const g of gruppen) for (const erzaehlt of [true, false]) {
      const buecher = g.buecher(), { balken, zeilen } = z.ordne(buecher.map((x) => z.spanne(x, erzaehlt)), buecher.map(buchName), teil);
      for (let n = 0; n < zeilen; n++) {
        const reihe = balken.filter((x) => x.zeile === n).sort((x, y) => x.links - y.links);
        reihe.forEach((x, i) => assert.ok(!i || reihe[i - 1]!.links + reihe[i - 1]!.breite < x.links, g.name));
      }
      assert.ok(balken.every((x) => x.links >= 0 && x.links + x.breite <= teil.achse.at(-1)![1] + 8), g.name);
    }
  } finally { b.setzeSpaet(false); }
  assert.deepEqual([z.stelle(z.AT, -2200), z.stelle(z.AT, -1460), z.stelle(z.AT, -400), z.stelle(z.NT, 45)], [0, 190, 1300, 470]);
  assert.deepEqual([[-1010, -970], [57, 57], [-5, 30], [30, 62]].map((x) => z.spanneText(x as z.Spanne).replace(/\u00a0/g, ' ')), ['1010–970 v. Chr.', 'um 57 n. Chr.', '5 v. Chr. – 30 n. Chr.', '30–62 n. Chr.']);
});

test('Buchnamen wie in der Elberfelder, alle Schreibweisen werden gelesen', () => {
  assert.deepEqual(['Koh', 'Ez', 'Hld', 'Rut', 'Esra', 'Jona', '1 Sam', 'Gen', 'Ps'].map((x) => buchName(buchZu(x)!)), ['Prediger', 'Hesekiel', 'Lied der Lieder', 'Rut', 'Esra', 'Jona', '1. Samuel', '1. Mose', 'Psalmen']);
  for (let i = 0; i < BUCHZAHL; i++) assert.deepEqual(liesStrichliste(`${buchName(i)}: 3x`), liesStrichliste(`${buchKurz(i)} 3×`), buchName(i));
  for (const x of ['Hoheslied', 'Hohelied', 'Lied der Lieder']) assert.equal(liesStrichliste(`${x}: 2`).striche[0]!.stellen[0]!.buch, buchZu('Hld'), x);
});

test('Kein Lookbehind: iOS vor 16.4 lädt das Plugin sonst nicht', () => {
  for (const x of readdirSync('src').filter((y) => y.endsWith('.ts'))) assert.ok(!/\(\?<[!=]/.test(readFileSync(`src/${x}`, 'utf8')), x);
});
