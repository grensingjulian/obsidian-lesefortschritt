import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liesInhalt } from '../src/inhalt.ts';
import { auftrag, groesse } from '../src/scan.ts';

test('Fotos passen in die Grenzen des Modells und werden nie vergrößert', () => {
  for (const [b, h] of [[4032, 3024], [3024, 4032], [8000, 600], [2576, 2119]] as const) {
    const g = groesse(b, h);
    assert.ok(Math.max(g.breite, g.hoehe) <= 2576 && (g.breite * g.hoehe) / 784 <= 4784);
    assert.ok(Math.abs(g.breite / g.hoehe / (b / h) - 1) < 0.01);
  }
  assert.deepEqual(groesse(800, 600), { breite: 800, hoehe: 600 });
});

test('Gescannter Text: Codeblock, unsichere Seiten, Fragezeichen im Titel', () => {
  const r = liesInhalt('```\n# 9. Kirche\nc. Christus als Ende des Gesetzes? 171\nDie Taufe 190?\nEnde 243\n```');
  assert.deepEqual(r.zeilen.map((z) => [z.teil, z.titel, z.von]), [[true, '9. Kirche', null], [false, 'c. Christus als Ende des Gesetzes?', 171], [false, 'Die Taufe', 190]]);
  assert.equal(r.ende, 243);
  assert.equal(r.hinweise.length, 1);
  assert.match(r.hinweise[0]!, /Seite 190/);
});

test('Die Beispiele im Auftrag versteht auch der Leser', () => {
  assert.notEqual(auftrag('alles'), auftrag('haupt'));
  assert.doesNotMatch(auftrag('alles'), /Kapitelanfang/);
  for (const z of ['a. Die Taufe 190', '2. Gotteslehre 55']) assert.ok(auftrag('alles').includes(z) && liesInhalt(z).zeilen[0]!.von);
});
