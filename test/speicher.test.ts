import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jeDatei, Speicher, zieheUm } from '../src/speicher.ts';

const VORGABE = { uhr: null as object | null, buch: '', ordnung: 'zuletzt', buchordner: 'Bücher', verschieden: [] as string[][] };

test('Uhr und Ansicht bleiben am Gerät, Einstellungen gelten für alle', () => {
  const s = new Speicher(), d = s.lade(VORGABE, { buchordner: 'B' }, null);
  d.uhr = { pfad: 'A.md', start: 1 };
  d.buch = 'A.md';
  const { datei, geraet } = s.teile(d);
  assert.deepEqual(datei, { buchordner: 'B', verschieden: [] });
  assert.deepEqual(geraet, { uhr: { pfad: 'A.md', start: 1 }, buch: 'A.md', ordnung: 'zuletzt' });
  // Das andere Gerät ändert den Ordner: Die eigene Uhr läuft weiter
  assert.deepEqual(new Speicher().lade(d, { buchordner: 'C' }, geraet), { ...d, buchordner: 'C' });
});

test('Eine laufende Uhr aus data.json übersteht das Update auf jedem Gerät', () => {
  const alt = { uhr: { pfad: 'A.md', start: 1 }, buch: 'A.md', ordnung: 'titel', buchordner: 'B' };
  const eins = new Speicher(), d = eins.lade(VORGABE, alt, null);
  assert.deepEqual(d.uhr, alt.uhr);
  // Bis hierher steht sie noch in der Datei, sonst fände sie das zweite Gerät nicht mehr
  assert.deepEqual(eins.teile(d).datei, { ...alt, verschieden: [] });
  // Beendet: Danach darf sie nirgends wieder auftauchen
  d.uhr = null;
  const { datei, geraet } = eins.teile(d);
  assert.equal('uhr' in datei, false);
  assert.equal(new Speicher().lade(VORGABE, datei, geraet).uhr, null);
  assert.equal(new Speicher().lade(VORGABE, alt, geraet).uhr, null);
  // Ein Gerät mit eigener Uhr räumt die fremde nicht weg
  const zwei = new Speicher(), e = zwei.lade(VORGABE, alt, { uhr: null, buch: '' });
  e.uhr = { pfad: 'X.md', start: 5 };
  assert.deepEqual(zwei.teile(e).datei['uhr'], alt.uhr);
});

test('Umbenennen zieht jeden Pfad mit, auch als Schlüssel', () => {
  assert.deepEqual(zieheUm({ uhr: { pfad: 'A.md', start: 1 }, entwuerfe: { 'A.md': 'x', 'B.md': 'A.md?' }, verschieden: [['A.md', 'AA.md']], n: null }, 'A.md', 'C.md'),
    { uhr: { pfad: 'C.md', start: 1 }, entwuerfe: { 'C.md': 'x', 'B.md': 'A.md?' }, verschieden: [['C.md', 'AA.md']], n: null });
});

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
