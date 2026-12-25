import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jeDatei } from '../src/speicher.ts';

test('Gerechnet wird je Datei nur bei neuem Text', () => {
  let mal = 0;
  const s = jeDatei((t) => { mal++; return { t }; });
  const a = s.lies('A.md', 'eins');
  assert.equal(s.lies('A.md', 'eins'), a);
  assert.equal(mal, 1);
  assert.deepEqual([s.lies('B.md', 'eins').t, s.lies('A.md', 'zwei').t, s.lies('A.md', 'eins').t, mal], ['eins', 'zwei', 'eins', 4]);
  s.behalte(new Set(['A.md']));
  s.lies('A.md', 'eins');
  assert.equal(mal, 4);
  s.lies('B.md', 'eins');
  assert.equal(mal, 5, 'Vergessenes wird neu gerechnet');
});

test('Ein Fehler beim Rechnen bleibt nicht hängen', () => {
  let kaputt = true;
  const s = jeDatei((t) => { if (kaputt) throw new Error('x'); return t; });
  assert.throws(() => s.lies('A.md', 'eins'));
  kaputt = false;
  assert.equal(s.lies('A.md', 'eins'), 'eins');
});
