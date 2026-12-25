import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bibelkapitel, bibelstellen, beruehrt } from '../src/bibel.ts';
import * as n from '../src/notizen.ts';

const finde = (t: string, suche = false) => bibelstellen(t, suche).map((x) => [x.text, x.von, x.bis]);

test('Bibelstellen erkennen', () => {
  assert.deepEqual(finde('Vgl. Röm 3,21–31 und 1 Kor 13; Joh 1,1.'), [['Röm 3,21–31', 3021, 3031], ['1 Kor 13', 13000, 13999], ['Joh 1,1', 1001, 1001]]);
  assert.deepEqual(finde('(1. Korinther 13,4) Röm 3,21-4,25, Ps 23f, Gen 1–3, 1. Mose 2,7'), [['1. Korinther 13,4', 13004, 13004], ['Röm 3,21-4,25', 3021, 4025], ['Ps 23', 23000, 23999], ['Gen 1–3', 1000, 3999], ['1. Mose 2,7', 2007, 2007]]);
  assert.equal(bibelstellen('1Joh 4,8')[0]!.buch, bibelstellen('1 Johannes 4')[0]!.buch);
  assert.equal(bibelstellen('1. Mose 1')[0]!.buch, bibelstellen('Gen 1')[0]!.buch);
  assert.equal(bibelstellen('Hiob 3')[0]!.buch, bibelstellen('Ijob 3')[0]!.buch);
});

test('Mehrere Stellen hintereinander', () => {
  assert.deepEqual(finde('Röm 3, 1 Kor 13; Röm 3, 21 und Mt 5,3a').map((x) => x[1]), [3000, 13000, 3021, 5003]);
  assert.deepEqual(finde('Röm 3,28ff.').map((x) => x[1]), [3028]);
});

test('Kein Fehlalarm im Fließtext', () => {
  assert.deepEqual(finde('Am 3. Mai und ich Hab 3 Bücher, Markus 2 Mal, Harmonie 5, im Jahr Joh 1920, S. 12'), []);
  assert.deepEqual(finde('Am 5,24'), [['Am 5,24', 5024, 5024]]);
  assert.deepEqual(finde('röm 3 am 5', true).map((x) => x[1]), [3000, 5000]);
});

test('Überschneidung und Kapitelliste', () => {
  const [a] = bibelstellen('Röm 3'), [b] = bibelstellen('Röm 3,28'), [c] = bibelstellen('Röm 4,1');
  assert.ok(beruehrt(a!, b!) && beruehrt(b!, a!) && !beruehrt(a!, c!));
  assert.deepEqual(bibelkapitel([bibelstellen('Röm 3,28; Röm 3,1'), bibelstellen('Röm 3–4'), bibelstellen('Gen 1')]),
    [{ name: 'Gen 1', anzahl: 1 }, { name: 'Röm 3', anzahl: 2 }, { name: 'Röm 4', anzahl: 1 }]);
});

test('Stichworte und Bibelstellen an Notizen', () => {
  let t = n.neueNotizdatei('B', 'B');
  const e = (seite: number | null, text: string, stichworte: string[], bibel: string): n.NeuerEintrag => ({ seite, art: 'Gedanke', kapitel: '', text, datum: '2026-12-24', quelle: '', stichworte, bibel });
  t = n.fuegeNotizEin(t, e(12, 'Vgl. Gal 2,16 #Werke', ['Freier Wille', '#Gnade'], 'röm 3,28'));
  t = n.fuegeNotizEin(t, e(-991, 'Vorwort', [], ''));
  t = n.fuegeNotizEin(t, e(3, 'ohne', ['gnade'], ''));
  assert.ok(t.includes('*2026-12-24* · röm 3,28 #Freier_Wille #Gnade\n') && t.includes('## S. IX · Gedanke\n'));
  const p = n.parseNotizen(t);
  assert.deepEqual(p.map((x) => x.seite), [-991, 3, 12]);
  assert.deepEqual([p[2]!.stichworte, p[2]!.bibel.map((x) => x.text), p[2]!.voll, p[2]!.datum], [['Freier_Wille', 'Gnade', 'Werke'], ['röm 3,28', 'Gal 2,16'], 'Vgl. Gal 2,16 #Werke', '2026-12-24']);
  assert.deepEqual(n.alleStichworte(p)[0], { name: 'gnade', anzahl: 2 });
  const suche = (f: Partial<n.Filter>) => n.findeNotizen([{ name: 'B', notizen: p }], { suche: '', art: '', stichwort: '', bibel: '', ...f }).map((x) => x.e.seite);
  assert.deepEqual(suche({ suche: 'röm 3' }), [12]);
  assert.deepEqual(suche({ suche: 'Röm 4' }), []);
  assert.deepEqual(suche({ bibel: 'Gal 2', stichwort: 'Gnade' }), [12]);
  assert.deepEqual(suche({ stichwort: 'gnade' }), [3, 12]);
  assert.deepEqual(suche({ suche: '#gnade' }), [3, 12]);
  assert.equal(n.parseNotizen('## Nr. 12 · These\n\nx\n\n*2026-12-24*')[0]!.seite, 12);
});
