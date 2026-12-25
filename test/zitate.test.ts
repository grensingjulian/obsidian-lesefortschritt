import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zusammenfassung } from '../src/ausgabe.ts';
import { findeNotizen, fuegeNotizEin, neueNotizdatei, parseNotizen } from '../src/notizen.ts';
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

test('Zitat mit mehreren Absätzen bleibt wortgetreu', () => {
  const t = fuegeNotizEin(neueNotizdatei('B', 'B'), { seite: 12, art: 'Zitat', kapitel: '', text: 'Erster Absatz.\n\nZweiter Absatz.', datum: '2026-12-24', quelle: 'Q' });
  const [e] = parseNotizen(t);
  assert.equal(e!.voll, 'Erster Absatz.\n\nZweiter Absatz.');
  assert.equal(zitattext(e!.voll), '„Erster Absatz. Zweiter Absatz.“');
});

test('Eigener Text unter dem Zitat ist kein Wortlaut, geht aber nicht verloren', () => {
  const kopf = '## S. 5 · Zitat · K\n\n';
  const [e] = parseNotizen(`${kopf}> Allein aus Glauben.\n\n(Q, S. 5)\n\nDas sehe ich anders, vgl. Barth und Röm 3,28.\n(auch das hier) #Kritik\n(ganz in Klammern)\n\n*2026-12-24* #Gnade\n`);
  assert.deepEqual([e!.voll, e!.eigenes, e!.datum, e!.stichworte], ['Allein aus Glauben.', 'Das sehe ich anders, vgl. Barth und Röm 3,28.\n(auch das hier) #Kritik\n(ganz in Klammern)', '2026-12-24', ['Gnade', 'Kritik']]);
  assert.equal(e!.bibel.length, 1);
  const buch = { titel: 'B', name: 'B', quelle: '', fazit: '', bewertung: 0, einheit: '' as const, notizen: [e!] };
  assert.equal(findeNotizen([buch], { suche: 'barth', art: '', stichwort: '', bibel: '' }).length, 1);
  assert.match(zusammenfassung([buch]), /> Allein aus Glauben\. \(S\. 5\)\n\nDas sehe ich anders/);
  // Von Hand ohne > geschrieben: wie bisher
  assert.deepEqual(parseNotizen(`${kopf}Ohne Zeichen\nzweite\n(Q)\n`).map((x) => [x.voll, x.eigenes]), [['Ohne Zeichen\nzweite', undefined]]);
});

test('Eine fremde Überschrift beendet den Eintrag', () => {
  const p = parseNotizen('# Lesenotizen\n\n## S. 5 · Zitat · K\n\n> Wort.\n\n## Meine Gliederung\n\nEigenes\n\n*2026-12-24* #Gnade\n\n*2026-12-26*\n\n## S. 6 · Gedanke\n\nText\n### Unterpunkt\n\\## Kein Ende\n```\n# Kommentar\n```\nnoch da\n# Schluss\nweg');
  assert.deepEqual(p.map((x) => [x.voll, x.datum]), [['Wort.', '2026-12-24'], ['Text\n### Unterpunkt\n## Kein Ende\n```\n# Kommentar\n```\nnoch da', '']]);
});

test('Zitattext: kursiv, durchgestrichen, Fußnoten, verschachtelte Anführungszeichen, Zoll', () => {
  assert.equal(zitattext('*Allein* (_aus_) ~~dem~~ ***Glauben***[^1], <b>nicht</b> [Werken](https://x.at).'), '„Allein (aus) dem Glauben, nicht Werken.“');
  assert.equal(zitattext('2*3*4, a_b_c und 5" mal 6"'), '„2*3*4, a_b_c und 5" mal 6"“');
  assert.equal(zitattext('„Ganz „innen“ aus“'), '„Ganz ‚innen‘ aus“');
  assert.equal(zitattext('»Ganz ›innen‹ aus«'), '„Ganz ›innen‹ aus“');
});

test('Literatur nach Nachnamen, Kurzangabe mit u. a.', () => {
  const nur = (autor: string) => q({ autor, titel: 'T', auflage: '', ort: '', verlag: '', jahr: '' });
  assert.equal(literatur([nur('N. T. Wright'), nur('Moltmann, Jürgen'), nur('Karl Barth')]), 'Karl Barth: T\nMoltmann, Jürgen: T\nN. T. Wright: T');
  assert.equal(fundstelle(z({ quelle: q({ autor: 'Karl Barth u. a.' }), seite: null }), 'kurz'), 'Barth u. a., Grundriss');
});
