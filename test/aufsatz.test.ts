// Aufsätze und Beiträge in Sammelbänden: Angabe, BibTeX, DOI, Buchnotiz
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../src/kern.ts';
import { adressen, liesCsl, liesDoi } from '../src/doi.ts';
import { bibtex, fehlendes, liesSpanne, liesWerkart, mitSeite, OHNE_ANGABEN, werkzahl, zitation, type Quelle } from '../src/quelle.ts';
import { fundstelle } from '../src/zitate.ts';

const q = (x: Partial<Quelle>): Quelle => ({ ...OHNE_ANGABEN, titel: 'Gnade', autor: 'Muster, Eva', isbn: '', doi: '', werkart: '', ...x });
const aufsatz = q({ werkart: 'Aufsatz', zeitschrift: 'ZThK', jahrgang: '102', heft: '3', jahr: '2005', seitenspanne: '123-145', doi: '10.1628/a_b' });
const beitrag = q({ werkart: 'Beitrag', sammelband: 'Gott und Mensch', herausgeber: 'Beispiel, Max; Muster, Udo', auflage: '2. Aufl.', ort: 'Tübingen', verlag: 'Mohr Siebeck', jahr: '2005', seitenspanne: '123–145' });

test('Angabe für Aufsatz und Beitrag, auch mit Lücken', () => {
  assert.equal(zitation(aufsatz), 'Muster, Eva: Gnade, in: ZThK 102 (2005), Heft 3, S. 123–145');
  assert.equal(zitation(beitrag), 'Muster, Eva: Gnade, in: Beispiel, Max; Muster, Udo (Hg.): Gott und Mensch, 2. Aufl., Tübingen: Mohr Siebeck 2005, S. 123–145');
  assert.equal(zitation(q({ werkart: 'Aufsatz' })), 'Muster, Eva: Gnade');
  assert.equal(zitation({ ...aufsatz, seitenspanne: 'e17', heft: '' }), 'Muster, Eva: Gnade, in: ZThK 102 (2005), S. e17');
  assert.equal(mitSeite(aufsatz, 'S. 130'), 'Muster, Eva: Gnade, in: ZThK 102 (2005), Heft 3, S. 123–145, hier S. 130');
  assert.equal(mitSeite(q({ jahr: '2001' }), 'S. 130'), 'Muster, Eva: Gnade, 2001, S. 130');
  assert.equal(fundstelle({ text: 'x', seite: 130, einheit: '', quelle: aufsatz }, 'kurz'), 'Muster, Gnade, S. 130');
  assert.deepEqual([aufsatz, q({}), q({ werkart: 'Aufsatz' })].map(fehlendes), ['', 'Verlag und Jahr fehlen', 'Zeitschrift und Jahr fehlen']);
  assert.deepEqual([[beitrag, q({}), q({})], [aufsatz], []].map((x) => werkzahl(x.map((quelle) => ({ quelle })))), ['2 Bücher, 1 Aufsatz', '1 Aufsatz', '0 Bücher']);
});

test('BibTeX: @article und @incollection', () => {
  const t = bibtex([aufsatz, beitrag]);
  assert.match(t, /^@article\{muster2005,\n  author = \{Muster, Eva\},\n  title = \{Gnade\},\n  journal = \{ZThK\},\n  volume = \{102\},\n  number = \{3\},\n  pages = \{123--145\},\n  year = \{2005\},\n  doi = \{10\.1628\/a\\_b\}\n\}/);
  assert.match(t, /@incollection\{muster2005a,\n  author = .*\n  title = .*\n  editor = \{Beispiel, Max and Muster, Udo\},\n  booktitle = \{Gott und Mensch\},\n  pages = \{123--145\},\n  edition = \{2\},/);
});

test('Seitenspanne und Werkart lesen', () => {
  assert.deepEqual(['123-145', 'S. 123 – 145', '7', 'ix–xii', 'e17', '145-123', ''].map(liesSpanne), [{ von: 123, bis: 145 }, { von: 123, bis: 145 }, { von: 7, bis: 7 }, { von: -991, bis: -988 }, null, null, null]);
  assert.deepEqual([liesWerkart('Beitrag', OHNE_ANGABEN), liesWerkart('', aufsatz), liesWerkart('', beitrag), liesWerkart('x', OHNE_ANGABEN)], ['Beitrag', 'Aufsatz', 'Beitrag', '']);
});

test('DOI erkennen und Antworten lesen', () => {
  assert.deepEqual(['https://doi.org/10.1628/zthk-2005-0012.', 'doi: 10.1000/ABC(1)2', 'https://doi.org/10.1000%2Fabc', '9783161484100', ''].map(liesDoi), ['10.1628/zthk-2005-0012', '10.1000/ABC(1)2', '10.1000/abc', null, null]);
  assert.deepEqual(adressen('10.1000/a<b'.replace('<', '#')), { crossref: 'https://api.crossref.org/works/10.1000%2Fa%23b', doi: 'https://doi.org/10.1000/a%23b' });
  const crossref = liesCsl({ status: 'ok', message: { type: 'journal-article', title: ['Gnade &amp; <i>Freiheit</i>'], subtitle: ['Eine Studie'], author: [{ given: 'Eva', family: 'Muster' }, { name: 'Arbeitskreis' }],
    'container-title': ['Zeitschrift für Theologie'], volume: '102', issue: '3', page: '123-145', issued: { 'date-parts': [[2005, 9]] }, publisher: 'Mohr Siebeck' } })!;
  assert.deepEqual(crossref, { ...OHNE_ANGABEN, werkart: 'Aufsatz', titel: 'Gnade & Freiheit. Eine Studie', autor: 'Muster, Eva; Arbeitskreis', isbn: '', zeitschrift: 'Zeitschrift für Theologie', jahrgang: '102', heft: '3', seitenspanne: '123–145', jahr: '2005' });
  const kapitel = liesCsl({ type: 'chapter', title: 'Taufe', author: [{ family: 'Muster', given: 'Eva' }], editor: [{ family: 'Beispiel', given: 'Max' }], 'container-title': 'Sakramente', page: '7', issued: { 'date-parts': [['2011']] }, publisher: 'de Gruyter', 'publisher-place': 'Berlin', ISBN: '978-3-16-148410-0' })!;
  assert.deepEqual([kapitel.werkart, kapitel.sammelband, kapitel.herausgeber, kapitel.verlag, kapitel.ort, kapitel.seitenspanne, kapitel.jahr, kapitel.isbn], ['Beitrag', 'Sakramente', 'Beispiel, Max', 'de Gruyter', 'Berlin', '7', '2011', '9783161484100']);
  assert.equal(liesCsl({ message: { type: 'monograph', title: ['Buch'], 'container-title': ['Reihe'], publisher: 'X' } })!.werkart, '');
  assert.deepEqual([liesCsl(null), liesCsl({ message: {} })], [null, null]);
});

test('Aufsatz ohne Kapitel: anlegen, lesen, Seiten ändern', () => {
  const daten = { autor: 'Muster, Eva', werkart: 'Aufsatz', zeitschrift: 'ZThK' };
  let t = k.neueNotiz('', daten, liesSpanne('123-145'));
  assert.match(t, /werkart: "Aufsatz"\nzeitschrift: "ZThK"\nseiten: 145\n---\n\n- \[ \] Ganzer Aufsatz \(S\. 123–145\)\n/);
  assert.equal(k.weiterlesen(k.parseBuch(t))!.seite, 123);
  t = k.bucheSitzung(t, { datum: '2026-12-24', zeit: '20:00', minuten: 40, seiten: { von: 123, bis: 145 }, abschnitt: 'Ganzer Aufsatz' }, null);
  const b = k.parseBuch(t);
  assert.deepEqual([k.fortschritt(k.werte(b)), k.fertigLaut(b)], [1, '2026-12-24']);
  assert.match(k.setzeSpanne(t, { von: 123, bis: 150 }), /- \[x\] Ganzer Aufsatz \(S\. 123–150\)\n/);
  // Ohne Seiten lässt er sich trotzdem starten
  assert.equal(k.weiterlesen(k.parseBuch(k.neueNotiz('', daten)))!.abschnitt.titel, 'Ganzer Aufsatz');
  // Mit Abschnitten endet der letzte dort, wo der Aufsatz endet; ein einzelner lässt sich später ersetzen
  const teile = k.parseBuch(k.neueNotiz('Einleitung 123\nHauptteil 130', daten, liesSpanne('123-145')));
  assert.deepEqual(teile.abschnitte.map((a) => k.seitenText(a.seiten)), ['S. 123–129', 'S. 130–145']);
  assert.deepEqual(k.parseBuch(k.ergaenzeKapitel(k.neueNotiz('', daten, liesSpanne('123-145')), 'Einleitung 123\nHauptteil 130')).abschnitte.map((a) => k.seitenText(a.seiten)), ['S. 123–129', 'S. 130–145']);
});
