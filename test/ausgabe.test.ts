import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anki, karten, lesezeiten, ohneErklaerung, zusammenfassung, type Buchnotizen } from '../src/ausgabe.ts';
import { parseBuch } from '../src/kern.ts';
import * as n from '../src/notizen.ts';
import { bibtex, buchtitel, dateiname, nachname, nachSuche, OHNE_ANGABEN, personen, titelfeld, zitation, type Quelle } from '../src/quelle.ts';
import { liesAbschrift } from '../src/scan.ts';

const q = (x: Partial<Quelle>): Quelle => ({ titel: 'Logik der Forschung', autor: 'Popper, Karl R.', ...OHNE_ANGABEN, isbn: '', doi: '', werkart: '', auflage: '11. Aufl.', ort: 'Tübingen', verlag: 'Mohr Siebeck', jahr: '2005', ...x });

test('Quellenangabe, auch mit Lücken', () => {
  assert.equal(zitation(q({})), 'Popper, Karl R.: Logik der Forschung, 11. Aufl., Tübingen: Mohr Siebeck 2005');
  assert.equal(zitation(q({ auflage: '', ort: '' })), 'Popper, Karl R.: Logik der Forschung, Mohr Siebeck 2005');
  assert.equal(zitation(q({ autor: '', auflage: '', ort: '', verlag: '', jahr: '' })), 'Logik der Forschung');
});

test('BibTeX: Namen, Schlüssel, Sonderzeichen', () => {
  assert.deepEqual(['Muster, Eva', 'Eva Muster, Max Beispiel', 'Muster, Eva; Beispiel, Max', 'Härle, Wilfried', ''].map(personen),
    [['Muster, Eva'], ['Eva Muster', 'Max Beispiel'], ['Muster, Eva', 'Beispiel, Max'], ['Härle, Wilfried'], []]);
  const t = bibtex([q({}), q({ titel: 'A & B {C}', auflage: '3., durchgesehene Auflage' }), q({ autor: 'Härle, Wilfried', jahr: '' }), q({ autor: '', titel: '???', jahr: '' })]);
  assert.match(t, /^@book\{popper2005,\n  author = \{Popper, Karl R\.\},\n  title = \{Logik der Forschung\},\n  edition = \{11\},\n  address = \{Tübingen\},\n  publisher = \{Mohr Siebeck\},\n  year = \{2005\}\n\}\n/);
  assert.match(t, /@book\{popper2005a,[\s\S]*title = \{A \\& B C\},\n  edition = \{3\., durchgesehene Auflage\}/);
  assert.match(t, /@book\{haerle,/);
  assert.match(t, /@book\{buch,/);
});

const notizen = (() => {
  const e = (art: n.Art, seite: number | null, text: string, mehr: Partial<n.NeuerEintrag> = {}): n.NeuerEintrag => ({ art, seite, text, kapitel: 'Kap', datum: '2026-12-24', quelle: zitation(q({})), ...mehr });
  let t = n.neueNotizdatei('B', 'B');
  for (const x of [e('Definition', 5, 'Aseität\nGott ist <aus> sich selbst.\nNicht verursacht.', { stichworte: ['Gott'], bilder: ['Schema.jpg'] }), e('Definition', 6, 'Gnade: unverdiente Zuwendung'), e('Definition', 7, 'Nur ein Begriff'),
    e('Zitat', 9, 'Erste\nZweite'), e('Frage', 10, 'Offen?\nRest'), e('Frage', 11, 'Warum?\nDarum.'), e('Gedanke', null, '', { bilder: ['Tafel.jpg', 'Tafel 1.jpg'] })]) t = n.fuegeNotizEin(t, x);
  return { t, p: n.parseNotizen(t.replace('- [ ] Warum', '- [x] Warum')) };
})();
const buch: Buchnotizen = { titel: 'Mein Buch', quelle: 'Eva: Mein Buch', fazit: 'Gut.', bewertung: 4, einheit: '', notizen: notizen.p };

test('Definitionen und Bilder in der Notiz', () => {
  assert.match(notizen.t, /## S\. 5 · Definition · Kap\n\n\*\*Aseität\*\*\nGott ist <aus> sich selbst\.\nNicht verursacht\.\n\n!\[\[Schema\.jpg\]\]\n\n\*2026-12-24\* #Gott/);
  assert.ok(notizen.t.includes('**Gnade**: unverdiente'));
  assert.deepEqual(notizen.p.map((e) => [e.text, e.bilder.length]), [['Aseität', 1], ['Gnade: unverdiente Zuwendung', 0], ['Nur ein Begriff', 0], ['Erste', 0], ['Offen?', 0], ['Warum?', 0], ['', 2]]);
  assert.deepEqual(n.findeNotizen([{ name: 'B', notizen: notizen.p }], { suche: '', art: 'Definition', stichwort: '', bibel: '' }).map((x) => x.e.text), ['Aseität', 'Gnade: unverdiente Zuwendung', 'Nur ein Begriff']);
});

test('Zusammenfassung nach Art geordnet, Bilder nur im Vault', () => {
  const t = zusammenfassung([buch]);
  assert.ok(t.startsWith('# Mein Buch\n\nEva: Mein Buch\n\n★★★★☆\n\nGut.\n\n## Definitionen\n\n- **Aseität**: Gott ist <aus> sich selbst.\n  Nicht verursacht. (S. 5)\n- **Gnade**: unverdiente Zuwendung (S. 6)\n- Nur ein Begriff (S. 7)\n\n## Zitate\n\n> Erste\n> Zweite (S. 9)\n\n## Fragen'));
  assert.ok(!t.includes('![[') && !t.includes('## Gedanken'));
  assert.match(zusammenfassung([buch], n.ARTEN, true), /!\[\[Schema\.jpg\]\][\s\S]*## Gedanken[\s\S]*!\[\[Tafel 1\.jpg\]\]/);
  assert.ok(!zusammenfassung([buch], ['Zitat']).includes('Definitionen'));
});

test('Karteikarten für Anki', () => {
  const k = karten([buch]);
  assert.deepEqual(k.map((x) => x.vorne), ['Aseität', 'Gnade', 'Warum?']);
  const zeilen = anki(k).split('\n');
  assert.equal(zeilen[3], 'Aseität\tGott ist &lt;aus&gt; sich selbst.<br>Nicht verursacht.<br>Mein Buch, S. 5\tMein_Buch Gott');
  assert.ok(zeilen.slice(3, -1).every((z) => z.split('\t').length === 3));
});

test('Seitenzahl einer Abschrift', () => {
  assert.deepEqual(liesAbschrift('Text.\nSeite 123\n'), { text: 'Text.', seite: '123' });
  assert.deepEqual(liesAbschrift('Text.\n\nSeite xii'), { text: 'Text.', seite: 'XII' });
  assert.deepEqual(liesAbschrift('Siehe Seite 12'), { text: 'Siehe Seite 12', seite: '' });
});

test('Titel mit allen Satzzeichen, aber nie ein veralteter', () => {
  assert.equal(titelfeld('Was ist der Mensch?'), 'Was ist der Mensch?');
  assert.equal(titelfeld(' Dogmatik  I '), '');
  assert.equal(buchtitel('Was ist der Mensch', 'Was ist der Mensch?'), 'Was ist der Mensch?');
  // Außerhalb umbenannt oder von Sync kopiert: Es gilt der Dateiname
  assert.equal(buchtitel('Anthropologie', 'Was ist der Mensch?'), 'Anthropologie');
  assert.equal(buchtitel('Was ist der Mensch (1)', 'Was ist der Mensch?'), 'Was ist der Mensch (1)');
  const lang = `Die Auferstehung Jesu: ${'sehr '.repeat(40)}lang`;
  assert.equal(buchtitel(dateiname(lang), titelfeld(lang)), lang);
});

test('Zweite ISBN-Suche lässt nichts vom vorigen Buch stehen', () => {
  assert.equal(nachSuche('3. Auflage', '', '3. Auflage', ''), '');
  assert.equal(nachSuche('3. Auflage', '', '3. Auflage', '1. Auflage'), '1. Auflage');
  assert.equal(nachSuche('selbst getippt', '', '3. Auflage', ''), 'selbst getippt');
  assert.equal(nachSuche('selbst getippt', '', '', ''), 'selbst getippt');
  assert.equal(nachSuche('alt', 'neu', '', ''), 'neu');
});

test('Untertitel in Quellenangabe und BibTeX', () => {
  assert.equal(zitation(q({ untertitel: 'Ein Lehrbuch', auflage: '', ort: '', verlag: '' })), 'Popper, Karl R.: Logik der Forschung. Ein Lehrbuch, 2005');
  assert.equal(zitation(q({ autor: '', titel: 'Was ist der Mensch?', untertitel: 'Ein Versuch', auflage: '', ort: '', verlag: '', jahr: '' })), 'Was ist der Mensch? Ein Versuch');
  assert.match(bibtex([q({ untertitel: 'Ein Lehrbuch' })]), /title = \{Logik der Forschung: Ein Lehrbuch\}/);
});

test('Namen, wie sie wirklich eingetragen werden', () => {
  const p = (a: string) => personen(a).map(nachname).join('/');
  assert.deepEqual(['Eva Muster (Hg.)', 'Muster, Eva; Beispiel, Max (Hrsg.)', 'Eberhard Jüngel und Karl Rahner', 'Barth, Karl & Brunner, Emil', 'Karl Barth / Emil Brunner', 'García Márquez, Gabriel José', 'Pannenberg, Wolfhart, Moltmann, Jürgen', 'Karl Barth u. a.', 'Martin Luther King Jr.'].map(p),
    ['Muster', 'Muster/Beispiel', 'Jüngel/Rahner', 'Barth/Brunner', 'Barth/Brunner', 'García Márquez', 'Pannenberg/Moltmann', 'Barth', 'King']);
  // Kein Nachname
  for (const a of ['Benedikt XVI.', 'Johannes Paul II.', 'Evangelische Kirche in Deutschland', 'Rat für Kirche und Diakonie']) assert.equal(p(a), a);
  const t = bibtex([q({ autor: 'Haustein, Jörg; Maltese, Giovanni (Hg.)' }), q({ autor: 'Benedikt XVI.' })]);
  assert.match(t, /editor = \{Haustein, Jörg and Maltese, Giovanni\}/);
  assert.match(t, /author = \{\{Benedikt XVI\.\}\}/);
});

test('BibTeX-Schlüssel sind eindeutig', () => {
  const t = bibtex(['Bartha, K', 'Barth, K', ...Array.from({ length: 60 }, () => 'Barth, L')].map((autor) => q({ autor, jahr: '' })));
  const schluessel = [...t.matchAll(/@book\{(.*),/g)].map((m) => m[1]);
  assert.equal(new Set(schluessel).size, 62);
});

test('Karten ohne Markdown, auch mit gewöhnlichem Bindestrich', () => {
  let t = n.neueNotizdatei('B', 'B');
  for (const text of ['Gnade - die [[Zuwendung|Zuwendung]] **Gottes**', 'Nur-Begriff', '#Heil\nx']) t = n.fuegeNotizEin(t, { art: 'Definition', seite: 5, text, kapitel: '', datum: '2026-12-24', quelle: '' });
  const b = [{ ...buch, notizen: n.parseNotizen(t) }];
  assert.deepEqual(karten(b).map((x) => [x.vorne, x.hinten]), [['Gnade', 'die Zuwendung Gottes\nMein Buch, S. 5'], ['#Heil', 'x\nMein Buch, S. 5']]);
  assert.equal(ohneErklaerung(b), 1);
  // Zeilen mit # am Anfang überspringt Anki
  assert.equal(anki(karten(b)).split('\n').filter((z) => z.startsWith('#')).length, 3);
});

test('CSV: Kapitel werden in Excel nicht zur Formel', () => {
  const t = lesezeiten([{ titel: 'T', autor: '@x', themen: [], buch: parseBuch('- [ ] =1+1 (ab S. 1)\n## Leseprotokoll\n- 2026-12-01 10:00 | 5 min | S. 1–3 | =1+1') }]);
  assert.match(t, /\r\n2026-12-01;10:00;5;T;'@x;;'=1\+1;1;3;Seite\r\n$/);
});
