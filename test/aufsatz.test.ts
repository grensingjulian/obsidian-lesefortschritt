// Aufsätze und Beiträge in Sammelbänden: Angabe, BibTeX, DOI, Buchnotiz
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../src/kern.ts';
import { ergaenzeKapitel, neueNotiz, setzeSpanne } from '../src/inhalt.ts';
import { adressen, liesAntwort, liesCsl, liesDoi } from '../src/doi.ts';
import { bibtex, buchtitel, fehlendes, liesSpanne, liesWerkart, mitSeite, OHNE_ANGABEN, werkzahl, zitation, type Quelle } from '../src/quelle.ts';
import { fuegeNotizEin, neueNotizdatei, parseNotizen } from '../src/notizen.ts';
import { fundstelle, literatur } from '../src/zitate.ts';
import { zwillinge } from '../src/zwilling.ts';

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
  assert.deepEqual(crossref, { ...OHNE_ANGABEN, werkart: 'Aufsatz', titel: 'Gnade & Freiheit', untertitel: 'Eine Studie', autor: 'Muster, Eva; Arbeitskreis', isbn: '', zeitschrift: 'Zeitschrift für Theologie', jahrgang: '102', heft: '3', seitenspanne: '123–145', jahr: '2005' });
  const kapitel = liesCsl({ type: 'chapter', title: 'Taufe', author: [{ family: 'Muster', given: 'Eva' }], editor: [{ family: 'Beispiel', given: 'Max' }], 'container-title': 'Sakramente', page: '7', issued: { 'date-parts': [['2011']] }, publisher: 'de Gruyter', 'publisher-place': 'Berlin', ISBN: '978-3-16-148410-0' })!;
  assert.deepEqual([kapitel.werkart, kapitel.sammelband, kapitel.herausgeber, kapitel.verlag, kapitel.ort, kapitel.seitenspanne, kapitel.jahr, kapitel.isbn], ['Beitrag', 'Sakramente', 'Beispiel, Max', 'de Gruyter', 'Berlin', '7', '2011', '9783161484100']);
  assert.equal(liesCsl({ message: { type: 'monograph', title: ['Buch'], 'container-title': ['Reihe'], publisher: 'X' } })!.werkart, '');
  assert.deepEqual([liesCsl(null), liesCsl({ message: {} })], [null, null]);
});

test('Aufsatz ohne Kapitel: anlegen, lesen, Seiten ändern', () => {
  const daten = { autor: 'Muster, Eva', werkart: 'Aufsatz', zeitschrift: 'ZThK' };
  let t = neueNotiz('', daten, liesSpanne('123-145'));
  assert.match(t, /werkart: "Aufsatz"\nzeitschrift: "ZThK"\nseiten: 145\n---\n\n- \[ \] Ganzer Aufsatz \(S\. 123–145\)\n/);
  assert.equal(k.weiterlesen(k.parseBuch(t))!.seite, 123);
  t = k.bucheSitzung(t, { datum: '2026-12-24', zeit: '20:00', minuten: 40, seiten: { von: 123, bis: 145 }, abschnitt: 'Ganzer Aufsatz' }, null);
  const b = k.parseBuch(t);
  assert.deepEqual([k.fortschritt(k.werte(b)), k.fertigLaut(b)], [1, '2026-12-24']);
  assert.match(setzeSpanne(t, { von: 123, bis: 150 }), /- \[x\] Ganzer Aufsatz \(S\. 123–150\)\n/);
  // Ohne Seiten lässt er sich trotzdem starten
  assert.equal(k.weiterlesen(k.parseBuch(neueNotiz('', daten)))!.abschnitt.titel, 'Ganzer Aufsatz');
  // Mit Abschnitten endet der letzte dort, wo der Aufsatz endet; ein einzelner lässt sich später ersetzen
  const teile = k.parseBuch(neueNotiz('Einleitung 123\nHauptteil 130', daten, liesSpanne('123-145')));
  assert.deepEqual(teile.abschnitte.map((a) => k.seitenText(a.seiten)), ['S. 123–129', 'S. 130–145']);
  assert.deepEqual(k.parseBuch(ergaenzeKapitel(neueNotiz('', daten, liesSpanne('123-145')), 'Einleitung 123\nHauptteil 130')).abschnitte.map((a) => k.seitenText(a.seiten)), ['S. 123–129', 'S. 130–145']);
});

// ---------- Schwierige Fälle ----------

test('Herausgeber: „(Hg.)“ steht genau einmal, in BibTeX gar nicht', () => {
  for (const hg of ['Beispiel, Max; Muster, Udo', 'Beispiel, Max (Hg.); Muster, Udo (Hg.)', 'Beispiel, Max; Muster, Udo (Hrsg.)', 'hg. von Beispiel, Max; Muster, Udo']) {
    const x = { ...beitrag, herausgeber: hg };
    assert.match(zitation(x), /in: Beispiel, Max; Muster, Udo \(Hg\.\): Gott und Mensch,/, hg);
    assert.match(bibtex([x]), /\n  editor = \{Beispiel, Max and Muster, Udo\},/, hg);
  }
  const b = bibtex([{ ...beitrag, autor: 'Muster, Eva (Hg.)', herausgeber: 'Max Beispiel & Udo Muster' }, { ...beitrag, herausgeber: 'Evangelische Kirche in Deutschland' }]);
  assert.equal(b.match(/  editor = /g)!.length, 2);
  assert.match(b, /author = \{Muster, Eva\},[\s\S]*editor = \{Max Beispiel and Udo Muster\}[\s\S]*editor = \{\{Evangelische Kirche in Deutschland\}\}/);
});

test('Untertitel und Schlüssel gelten auch für Aufsätze', () => {
  const x = { ...aufsatz, titel: 'Was ist Gnade?', untertitel: 'Eine Studie' };
  assert.equal(zitation(x), 'Muster, Eva: Was ist Gnade? Eine Studie, in: ZThK 102 (2005), Heft 3, S. 123–145');
  assert.match(bibtex([{ ...aufsatz, untertitel: 'Eine Studie' }]), /title = \{Gnade: Eine Studie\}/);
  // 0.16.0 hat den Untertitel in den Titel geschrieben, eine neue Suche füllt zusätzlich das Feld
  assert.match(zitation({ ...aufsatz, titel: 'Gnade. Eine Studie', untertitel: 'Eine Studie' }), /^Muster, Eva: Gnade\. Eine Studie, in/);
  const schluessel = [...bibtex([aufsatz, beitrag, q({ jahr: '2005' }), ...Array(30).fill(aufsatz)]).matchAll(/^@\w+\{(.*),$/gm)].map((m) => m[1]);
  assert.equal(new Set(schluessel).size, 33);
  assert.equal(literatur([beitrag, { ...aufsatz, autor: 'Eva Adler' }]).split('\n')[0]!.startsWith('Eva Adler'), true);
});

test('DOI: fehlende Felder, HTML, ungewöhnliche Namen', () => {
  const lies = (x: object) => liesCsl({ message: { type: 'journal-article', title: ['T'], ...x } })!;
  assert.deepEqual(['Gnade <i>und</i> Freiheit', '&lt;i&gt;Gnade&lt;/i&gt; und Freiheit', 'Gnade&amp;lt;br/&amp;gt;und <jats:italic>Freiheit</jats:italic>', 'Gnade\n   und<br>Freiheit'].map((x) => lies({ title: [x] }).titel), Array(4).fill('Gnade und Freiheit'));
  assert.deepEqual(['H<sub>2</sub>O', '1 < 2 und 3 > 2', 'Kirche &amp;amp; Staat'].map((x) => lies({ title: x }).titel), ['H2O', '1 < 2 und 3 > 2', 'Kirche & Staat']);
  assert.equal(lies({ author: [{ family: 'Augustinus' }, { given: 'Teresa' }, { family: 'Rad', given: 'Gerhard', 'non-dropping-particle': 'von' }, { family: 'King', given: 'Martin Luther', suffix: 'Jr.' }, { name: 'EKD' }, { literal: 'Rat <b>der</b> Kirchen' }, null, 'x', {}, { family: 'Augustinus' }] }).autor,
    'Augustinus; Teresa; Rad, Gerhard von; King, Martin Luther Jr.; EKD; Rat der Kirchen');
  // Ohne alles: Es bleibt ein Aufsatz, nichts heißt „undefined“ oder „[object Object]“
  const leer = liesCsl({ message: { type: 'journal-article', title: ['T'], author: null, 'container-title': [], page: null, ISBN: null, issued: { 'date-parts': [[null]] }, volume: {} } })!;
  assert.deepEqual(leer, { ...OHNE_ANGABEN, werkart: 'Aufsatz', titel: 'T', autor: '', isbn: '' });
  assert.deepEqual([liesCsl({ type: 'book-chapter', title: 'T' })!.werkart, liesCsl({ type: 'posted-content', title: 'T' })!.werkart, liesCsl({ title: 'T', 'container-title': 'Z' })!.werkart], ['Beitrag', '', 'Aufsatz']);
  assert.deepEqual([{ raw: '2011' }, { literal: 'Herbst 2012' }, { 'date-parts': [['2013', 4]] }].map((issued) => lies({ issued }).jahr), ['2011', '2012', '2013']);
  // Untertitel nicht doppelt; Herausgeber eines Buchs als „(Hg.)“, eines Sammelbands ohne
  assert.equal(lies({ title: ['Gnade: Eine Studie'], subtitle: ['Eine Studie'] }).untertitel, '');
  const editor = [{ family: 'Beispiel', given: 'Max' }];
  assert.equal(liesCsl({ type: 'edited-book', title: 'B', editor })!.autor, 'Beispiel, Max (Hg.)');
  const k = liesCsl({ type: 'chapter', title: 'B', editor, 'container-title': 'S' })!;
  assert.deepEqual([k.autor, k.herausgeber], ['', 'Beispiel, Max']);
  // Nicht jeder Dienst antwortet mit JSON
  assert.deepEqual(['<!DOCTYPE html><title>Verlag</title>', '', 'null', '[]', '"Resource not found."', '{"message":"weg"}'].map(liesAntwort), Array(6).fill(null));
  assert.equal(liesAntwort('{"title":"T"}')!.titel, 'T');
});

test('DOI aus einem Satz kopiert', () => {
  assert.deepEqual(['(https://doi.org/10.1628/x-1).', '„10.1628/x-1“', '10.1000/ABC(1)2', '10.1016/S0(05)80', '10.1000/a(b)', 'doi.org/10.1628/'].map(liesDoi), ['10.1628/x-1', '10.1628/x-1', '10.1000/ABC(1)2', '10.1016/S0(05)80', '10.1000/a(b)', null]);
});

test('Beiträge aus einem Sammelband sind keine doppelten Bücher', () => {
  const isbn = '978-3-16-148410-0';
  const b = (werkart: '' | 'Beitrag', seitenspanne: string) => ({ isbn, quelle: { werkart, seitenspanne }, buch: k.parseBuch(neueNotiz('', { werkart }, liesSpanne(seitenspanne))) });
  assert.equal(zwillinge([b('Beitrag', '1-20'), b('Beitrag', '21-40'), b('Beitrag', ''), b('Beitrag', ''), b('', '')]).length, 0);
  assert.equal(zwillinge([b('Beitrag', '1-20'), b('Beitrag', '1-20')]).length, 1);
  assert.equal(zwillinge([b('', ''), b('', '')]).length, 1);
});

test('Was 0.16.0 geschrieben hat, bleibt lesbar', () => {
  // Titel genau so wie von 0.16.0 geschrieben, auch mit doppeltem Leerzeichen
  assert.equal(buchtitel('Gnade Was ist das', 'Gnade: Was ist das?'), 'Gnade: Was ist das?');
  assert.equal(buchtitel('Umbenannt', 'Gnade: Was ist das?'), 'Umbenannt');
  const t = fuegeNotizEin(neueNotizdatei('Bücher/Gnade', 'Gnade'), { seite: 130, art: 'Zitat', kapitel: 'Ganzer Aufsatz', text: 'Wort.', datum: '2026-12-24', quelle: mitSeite(aufsatz, 'S. 130') });
  assert.match(t, /\n\(Muster, Eva: Gnade, in: ZThK 102 \(2005\), Heft 3, S\. 123–145, hier S\. 130\)\n/);
  assert.deepEqual(parseNotizen(t).map((e) => [e.voll, e.eigenes]), [['Wort.', undefined]]);
});

test('Neue Seiten lassen fremde Zusätze stehen, Kapitel ersetzen den ganzen Aufsatz ohne Verlust', () => {
  const t = neueNotiz('', { werkart: 'Aufsatz' }, { von: 123, bis: 145 }).replace('S. 123–145)', 'S. 123–145) ✅ 2026-12-24 ^block1');
  assert.match(setzeSpanne(t, { von: 123, bis: 150 }), /- \[ \] Ganzer Aufsatz \(S\. 123–150\) ✅ 2026-12-24 \^block1\n/);
  const gelesen = k.bucheSitzung(t, { datum: '2026-12-24', zeit: '20:00', minuten: 40, seiten: { von: 123, bis: 128 }, abschnitt: 'Ganzer Aufsatz' }, null);
  const neu = k.parseBuch(ergaenzeKapitel(gelesen, 'Hauptteil 130'));
  assert.deepEqual(neu.abschnitte.map((a) => `${a.titel} ${k.seitenText(a.seiten)}`), ['Vorspann S. 123–129', 'Hauptteil S. 130–145']);
  assert.equal(neu.sitzungen[0]!.minuten, 40);
});
