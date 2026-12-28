// Notizen zur Bibel und die Übersetzung im Leseprotokoll
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as n from '../src/notizen.ts';
import * as b from '../src/bibellesen.ts';
import { jeKapitel } from '../src/bibel.ts';
import { karten, zusammenfassung } from '../src/ausgabe.ts';
import { mitFundstelle, zitatblatt, type Zitatstelle } from '../src/zitate.ts';
import { OHNE_ANGABEN } from '../src/quelle.ts';
import { setzeSprache } from '../src/sprache.ts';

afterEach(() => setzeSprache('de'));
const e = (stelle: string, art: n.Art, text: string, uebersetzung = ''): n.NeuerEintrag => ({ stelle, uebersetzung, art, text, seite: null, kapitel: '', datum: '2026-12-24', quelle: [stelle, uebersetzung].filter(Boolean).join(', ') });
const alle = [e('Joh 1,14', 'Gedanke', 'Fleisch'), e('', 'Gedanke', 'Allgemein'), e('Röm 3,28', 'Zitat', 'Durch Glauben', 'Luther 2017'), e('Gen 1', 'Frage', 'Warum Abend zuerst?'), e('Röm', 'Frage', 'An wen?'), e('Röm 3', 'These', 'Alle')];
const notiz = () => alle.reduce(n.fuegeNotizEin, n.BIBELNOTIZEN);

test('Bibelnotizen in der Reihenfolge der Bibel, ohne Stelle am Ende', () => {
  const p = n.parseBibelnotizen(notiz());
  assert.deepEqual(p.map((x) => [x.stelle, x.art, x.uebersetzung, x.text, x.offen]), [['Gen 1', 'Frage', '', 'Warum Abend zuerst?', true], ['Joh 1,14', 'Gedanke', '', 'Fleisch', false], ['Röm', 'Frage', '', 'An wen?', true],
    ['Röm 3', 'These', '', 'Alle', false], ['Röm 3,28', 'Zitat', 'Luther 2017', 'Durch Glauben', false], ['', 'Gedanke', '', 'Allgemein', false]]);
  assert.match(notiz(), /## Röm 3,28 · Zitat · Luther 2017\n\n> Durch Glauben\n\n\(Röm 3,28, Luther 2017\)\n\n\*2026-12-24\*\n/);
  assert.match(notiz(), /## Ohne Stelle · Gedanke\n/);
  assert.deepEqual(n.parseNotizen(notiz()), [], 'eine Buchnotiz sieht anders aus');
});

test('Buchfragen und Bibelfragen lassen sich trennen, die Suche findet Stelle und Übersetzung', () => {
  const buch = n.parseNotizen(n.fuegeNotizEin('', { seite: 5, art: 'Frage', kapitel: '', text: 'Was meint Röm 3,28?', datum: '2026-12-24', quelle: '' }));
  const quellen = [{ name: 'Dogmatik', notizen: buch }, { name: 'Bibel', notizen: n.parseBibelnotizen(notiz()) }];
  const finde = (f: Partial<n.Filter>) => n.findeNotizen(quellen, { suche: '', art: '', stichwort: '', bibel: '', ...f }).map((x) => x.e.text);
  assert.deepEqual(finde({ art: 'offen', quelle: 'buch' }), ['Was meint Röm 3,28?']);
  assert.deepEqual(finde({ art: 'offen', quelle: 'bibel' }), ['Warum Abend zuerst?', 'An wen?']);
  assert.equal(finde({ art: 'offen' }).length, 3);
  assert.deepEqual(finde({ suche: 'Röm 3,28' }), ['Was meint Röm 3,28?', 'An wen?', 'Alle', 'Durch Glauben']);
  assert.deepEqual(finde({ suche: 'luther' }), ['Durch Glauben']);
});

test('Eine Frage zum ganzen Buch zählt nicht bei jedem Kapitel', () => {
  const je = jeKapitel(n.parseBibelnotizen(notiz()).map((x) => x.bibel)), kap = (t: string) => b.kapitelIn(b.liesStellen(t).stellen)[0]!;
  assert.deepEqual([je.size, je.get(kap('Röm 3')), je.get(kap('Röm 1'))], [3, 2, undefined]);
  assert.equal(jeKapitel([b.liesStellen('Phlm').stellen]).size, 1);
});

test('Eine Sync-Kopie zählt nicht doppelt', () => {
  const p = n.parseBibelnotizen(notiz()), mehr = n.parseBibelnotizen(n.fuegeNotizEin(notiz(), e('Gen 1', 'Gedanke', 'Neu')));
  assert.deepEqual(n.ohneKopien([p, mehr]).map((x) => x.length), [p.length, 1]);
});

test('Weitergeben: Stelle und Übersetzung statt Seite, keine Bibel in der Literatur', () => {
  const p = n.parseBibelnotizen(notiz()), quelle = { ...OHNE_ANGABEN, titel: 'Bibel', autor: '', isbn: '', doi: '', werkart: '' as const };
  const z: Zitatstelle = { text: 'Durch Glauben', seite: null, einheit: '', quelle, bibel: n.fundort(p[4]!, '') };
  assert.equal(mitFundstelle(z, 'voll'), '„Durch Glauben“ (Röm 3,28, Luther 2017)');
  assert.equal(zitatblatt([z], 'kurz', true), '„Durch Glauben“ (Röm 3,28, Luther 2017)');
  assert.match(zusammenfassung([{ titel: 'Bibel', quelle: 'Bibel', fazit: '', bewertung: 0, einheit: '', notizen: p }]), /^# Bibel\n\n## Thesen\n\n- Alle \(Röm 3\)/);
  const antwort = n.parseBibelnotizen(notiz().replace('- [ ] An wen?', '- [x] An wen?\n  Rom'));
  assert.equal(karten([{ titel: 'Bibel', quelle: '', fazit: '', bewertung: 0, einheit: '', notizen: antwort }])[0]!.hinten, 'Rom\nBibel, Röm');
  setzeSprache('en');
  assert.equal(n.fundort(p[4]!, ''), 'Rom 3:28, Luther 2017');
  assert.equal(notiz(), alle.reduce(n.fuegeNotizEin, n.BIBELNOTIZEN), 'die Notiz bleibt deutsch');
  assert.match(n.fuegeNotizEin('', e('John 3:16', 'Gedanke', 'x')), /^\n\n## Joh 3,16 · Gedanke\n/);
});

test('Übersetzung im Leseprotokoll: lesen, schreiben, ändern', () => {
  const l = (was: string, uebersetzung?: string, minuten = 0): b.Lesung => ({ datum: '2026-12-24', stellen: b.liesStellen(was).stellen, minuten, ...(uebersetzung ? { uebersetzung } : {}) });
  let t = b.BIBELDATEI;
  for (const x of [l('Gen 1', 'Elberfelder'), l('Gen 2', 'Elberfelder'), l('Gen 3', 'Menge'), l('Gen 4')]) t = b.trageLesungEin(t, x, true);
  t = b.trageLesungEin(t, l('Ps 23', 'Luther 2017', 12));
  assert.ok(t.endsWith('- 2026-12-24 | Gen 1–2 | Elberfelder\n- 2026-12-24 | Gen 3 | Menge\n- 2026-12-24 | Gen 4\n- 2026-12-24 | Ps 23 | 12 min | Luther 2017\n'), t);
  const da = b.parseBibel(t);
  assert.deepEqual([da.lesungen.map((x) => x.uebersetzung), da.fehlerhaft], [['Elberfelder', 'Menge', undefined, 'Luther 2017'], []]);
  // Eine andere Übersetzung ist ein anderer Eintrag, die Block-ID bleibt
  const mitId = t.replace('Luther 2017\n', 'Luther 2017 ^abc\n'), psalm = b.parseBibel(mitId).lesungen[3]!;
  assert.match(b.aendereLesung(mitId, psalm, { ...psalm, uebersetzung: 'ESV' }), /\| Ps 23 \| 12 min \| ESV \^abc\n/);
  assert.match(b.nimmHeraus(t, '2026-12-24', b.kapitelIn(b.liesStellen('Gen 1').stellen)[0]!), /\| Gen 2 \| Elberfelder\n/);
  assert.deepEqual(b.jeUebersetzung([...da.lesungen, l('Gen 5–6', 'elberfelder')]).map((x) => [x.name, x.kapitel, x.minuten]), [['Elberfelder', 4, 0], ['Luther 2017', 1, 12], ['Menge', 1, 0], ['', 1, 0]]);
});

test('Vertippte Angaben gelten nicht als Übersetzung', () => {
  const fehler = (z: string) => b.parseBibel(`- 2026-12-24 | ${z}`).fehlerhaft.length;
  assert.deepEqual(['Röm 3 | 20 Min', 'Röm 3 | Ps 23', 'Röm 3 | 5', 'Röm 3 | 20 min', 'Röm 3 | NeÜ'].map(fehler), [1, 1, 1, 0, 0]);
  for (const x of Object.values(b.UEBERSETZUNGEN).flat()) assert.equal(b.alsUebersetzung(x), x);
  assert.equal(b.alsUebersetzung(' Luther | 1545 '), 'Luther 1545');
});
