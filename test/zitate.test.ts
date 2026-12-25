import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OHNE_ANGABEN, type Quelle } from '../src/quelle.ts';
import { fundstelle, literatur, zitatblatt, zitattext, type Zitatstelle } from '../src/zitate.ts';

const q = (x: Partial<Quelle> = {}): Quelle => ({ titel: 'Grundriss', autor: 'Muster, Eva', ...OHNE_ANGABEN, isbn: '', doi: '', werkart: '', auflage: '2. Aufl.', ort: 'Tübingen', verlag: 'Mohr Siebeck', jahr: '2005', ...x });
const z = (x: Partial<Zitatstelle> = {}): Zitatstelle => ({ text: 'Wahrer Gott.', seite: 357, einheit: '', quelle: q(), ...x });

test('Fundstelle, voll und kurz', () => {
  assert.equal(fundstelle(z(), 'voll'), 'Muster, Eva: Grundriss, 2. Aufl., Tübingen: Mohr Siebeck 2005, S. 357');
  assert.equal(fundstelle(z(), 'kurz'), 'Muster, Grundriss, S. 357');
  assert.equal(fundstelle(z({ seite: null }), 'kurz'), 'Muster, Grundriss');
  assert.equal(fundstelle(z({ seite: -991 }), 'kurz'), 'Muster, Grundriss, S. IX');
  assert.equal(fundstelle(z({ einheit: '%', seite: 20 }), 'kurz'), 'Muster, Grundriss, 20 %');
  const kurz = (autor: string) => fundstelle(z({ quelle: q({ autor }), seite: null }), 'kurz');
  assert.deepEqual([kurz('Eva Muster, Max Beispiel'), kurz('A, a; B, b; C, c; D, d'), kurz('')], ['Muster/Beispiel, Grundriss', 'A u. a., Grundriss', 'Grundriss']);
});

test('Zitattext: Anführungszeichen, Zeilen, Markdown', () => {
  assert.equal(zitattext('Allein\naus  ==Glauben==, **nicht** aus [[Werke|Werken]].'), '„Allein aus Glauben, nicht aus Werken.“');
  assert.equal(zitattext('Er sagt: „Kommt!“, und "geht" sowie “go” und »da«.'), '„Er sagt: ‚Kommt!‘, und ‚geht‘ sowie ‚go‘ und ›da‹.“');
  for (const x of ['„Schon da.“', '"Schon da."', '“Schon da.”', '»Schon da.«']) assert.equal(zitattext(x), '„Schon da.“');
  assert.equal(zitattext('„Ja“ und „Nein“'), '„‚Ja‘ und ‚Nein‘“');
});

test('Zitate mit Literatur, jedes Buch einmal', () => {
  const b = q({ titel: 'Anfang', autor: 'Beispiel, Max', auflage: '', ort: '', verlag: '', jahr: '' });
  assert.equal(literatur([q(), b, q()]), 'Beispiel, Max: Anfang\nMuster, Eva: Grundriss, 2. Aufl., Tübingen: Mohr Siebeck 2005');
  assert.equal(zitatblatt([z(), z({ text: 'B', seite: 3, quelle: b }), z({ text: 'C', seite: 4 })], 'kurz', true),
    '„Wahrer Gott.“ (Muster, Grundriss, S. 357)\n\n„B“ (Beispiel, Anfang, S. 3)\n\n„C“ (Muster, Grundriss, S. 4)\n\nLiteratur\n\nBeispiel, Max: Anfang\nMuster, Eva: Grundriss, 2. Aufl., Tübingen: Mohr Siebeck 2005');
  assert.equal(zitatblatt([], 'voll', true), '');
});
