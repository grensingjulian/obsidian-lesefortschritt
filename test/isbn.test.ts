import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as i from '../src/isbn.ts';
import { parseBuch } from '../src/kern.ts';
import { neueNotiz } from '../src/inhalt.ts';

const satz = (felder: string) => `<record xmlns="http://www.loc.gov/MARC21/slim" type="Bibliographic">${felder}</record>`;
const feld = (tag: string, sub: Record<string, string>) =>
  `<datafield tag="${tag}" ind1="1" ind2="0">${Object.entries(sub).map(([c, t]) => `<subfield code="${c}">${t}</subfield>`).join('\n')}</datafield>`;

test('ISBN prüfen und umrechnen', () => {
  assert.equal(i.isbn13('978-3-16-148410-0'), '9783161484100');
  assert.equal(i.isbn13('ISBN 3-16-148410-X'), '9783161484100');
  assert.equal(i.isbn13('978–3–16–148410–0'), '9783161484100');
  for (const s of ['978-3-16-148410-1', '3-16-148410-1', '', '123']) assert.equal(i.isbn13(s), null);
});

test('Umfang', () => {
  assert.deepEqual(['XVIII, 710 S.', '320 Seiten', '1 Online-Ressource (245 S.)', 'XII S., S. 14 - 300', '2 Bände', '24 cm'].map(i.seitenAusUmfang),
    [710, 320, 245, null, null, null]);
});

test('DNB: Band mit Seitenzahl geht vor Gesamtwerk', () => {
  const xml = `<searchRetrieveResponse><records><record><recordData>${satz(feld('245', { a: 'Dogmatik' }))}</recordData></record>
    <record><recordData>${satz(feld('100', { a: 'Muster, Eva' }) + feld('245', { a: '\u0098Die\u009c Dogmatik &amp; Ethik', b: 'Untertitel', n: 'Band 2' }) + feld('250', { a: '6. Aufl.' }) + feld('264', { a: 'Tübingen :', b: 'Mohr Siebeck,', c: '[2022]' }) + feld('300', { a: 'XVIII, 710 S.', c: '24 cm' }))}</recordData></record></records></searchRetrieveResponse>`;
  assert.deepEqual(i.liesDnb(xml), { titel: 'Die Dogmatik & Ethik, Band 2', untertitel: 'Untertitel', autor: 'Muster, Eva', seiten: 710, auflage: '6. Aufl.', ort: 'Tübingen', verlag: 'Mohr Siebeck', jahr: '2022' });
  assert.equal(i.liesDnb('<searchRetrieveResponse><numberOfRecords>0</numberOfRecords></searchRetrieveResponse>'), null);
});

test('Open Library und Zusammenführen', () => {
  const ol = i.liesOpenLibrary({ 'ISBN:1': { title: 'Book', authors: [{ name: 'A' }, { name: 'B' }], number_of_pages: 300, publishers: [{ name: 'Eerdmans' }], publish_places: [{ name: 'Grand Rapids' }], publish_date: 'March 1998' } }, '1');
  assert.deepEqual(ol, { titel: 'Book', autor: 'A; B', seiten: 300, auflage: '', ort: 'Grand Rapids', verlag: 'Eerdmans', jahr: '1998' });
  assert.equal(i.liesOpenLibrary({}, '1'), null);
  const v = i.vereine('9783161484100', { titel: 'Buch', autor: '', seiten: null }, ol)!;
  assert.deepEqual([v.titel, v.autor, v.seiten], ['Buch', 'A; B', 300]);
  // Verlagsangaben nie aus zwei Diensten mischen
  assert.deepEqual([v.ort, v.verlag, v.jahr], ['Grand Rapids', 'Eerdmans', '1998']);
  assert.match(v.cover[0]!, /dnb/);
  assert.equal(i.vereine('9783161484100', null, null), null);
});

test('Bildprüfung', () => {
  const b = (n: number, ...a: number[]) => { const u = new Uint8Array(n); u.set(a); return u.buffer; };
  assert.deepEqual([b(900, 0xff, 0xd8), b(900, 0x89, 0x50), b(43, 0x47, 0x49), b(900, 0x3c, 0x68)].map(i.bildart), ['jpg', 'png', null, null]);
});

test('Notiz mit Buchdaten, ohne Gliederung ein Abschnitt fürs ganze Buch', () => {
  const t = neueNotiz('', { autor: 'Muster: "Eva"', isbn: '9783161484100', seiten: 710 });
  assert.ok(t.startsWith('---\nlesebuch: true\nautor: "Muster: \\"Eva\\""\nisbn: "9783161484100"\nseiten: 710\n---\n'));
  assert.deepEqual(parseBuch(t).abschnitte.map((a) => [a.titel, a.seiten]), [['Ganzes Buch', { von: 1, bis: 710 }]]);
  assert.equal(parseBuch(neueNotiz('A', { seiten: 5 })).abschnitte[0]!.titel, 'A');
});

test('ISBN aus kopiertem Text', () => {
  for (const s of ['ISBN 978-3-16-148410-0 (Ln)', 'ISBN: 9783161484100.', '978−3−16−148410−0', '978\u00ad3161484100', 'ISBN-10 3-16-148410-X, 2005']) assert.equal(i.isbn13(s), '9783161484100', s);
  for (const s of ['9783161484101', '97831614841001', 'ISBN 3-16-148410-1']) assert.equal(i.isbn13(s), null, s);
});

test('Umfang mit mehreren Zählungen', () => {
  assert.deepEqual(['8, 1626, 118 S.', 'VIII, 1033, [16] S.', '[24] Bl., 340 S.', 'XXII S., S. 623 - 1072'].map(i.seitenAusUmfang), [1626, 1033, 340, null]);
});

// Personen und Titel nach echten Sätzen der DNB
const person = (tag: string, a: string, rolle: string, mehr: Record<string, string> = {}) => feld(tag, { a, ...mehr, 4: rolle });
test('DNB: Verfasser, Herausgeber, Übersetzer, Untertitel', () => {
  const autor = (...x: string[]) => i.liesDnb(satz(feld('245', { a: 'T' }) + x.join('')))!.autor;
  assert.equal(autor(person('700', 'Haustein, Jörg', 'edt'), person('700', 'Maltese, Giovanni', 'edt')), 'Haustein, Jörg; Maltese, Giovanni (Hg.)');
  assert.equal(autor(person('100', 'Oertner, Monika', 'aut'), person('700', 'St. John, Ilona', 'aut'), person('700', 'Keuth, Herbert', 'edt')), 'Oertner, Monika; St. John, Ilona');
  assert.equal(autor(person('700', 'Luther, Martin', 'trl'), person('700', 'Böhlke, Dorothée', 'ill')), '');
  // Verwandte Werke stehen auch in 700
  assert.equal(autor(person('100', 'Adorno, Theodor W.', 'aut'), feld('700', { a: 'Eisler, Hanns', t: 'Anderes Werk' })), 'Adorno, Theodor W.');
  assert.equal(autor(person('100', 'Benedikt', 'aut', { b: 'XVI.' })), 'Benedikt XVI.');
  const titel = (b: string) => i.liesDnb(satz(feld('245', { a: 'T', b })))!.untertitel;
  assert.equal(titel('ein Praxisbuch für Schreibtrainer'), 'Ein Praxisbuch für Schreibtrainer');
  assert.equal(titel('die Heilige Schrift ; mit Einführungen ; [Bibeltext von 1984]'), 'Die Heilige Schrift');
});

test('Eine ISBN, zwei Bücher: beide anbieten', () => {
  const xml = satz(feld('245', { a: 'Mein Bio-Kochtagebuch' }) + feld('300', { a: '219 Seiten' })) + satz(feld('100', { a: 'Popper, Karl R.' }) + feld('245', { a: 'Logik der Forschung' }) + feld('300', { a: 'XXXIX, 601 S.' }));
  const ol = { titel: 'Logik der Forschung', autor: 'Popper, Karl R.', auflage: '', ort: '', verlag: 'Mohr', jahr: '2005', seiten: 600 };
  assert.deepEqual(i.treffer('9783161484100', i.alleDnb(xml), ol).map((x) => [x.titel, x.seiten, x.verlag]), [['Mein Bio-Kochtagebuch', 219, ''], ['Logik der Forschung', 601, 'Mohr']]);
  // Gesamtwerk ohne Seiten und doppelte Sätze sind keine Wahl
  const band = satz(feld('245', { a: 'Dogmatik', n: 'Band 2' }) + feld('300', { a: '300 S.' }));
  assert.equal(i.treffer('9783161484100', i.alleDnb(satz(feld('245', { a: 'Dogmatik' })) + band + band), null).length, 1);
  assert.deepEqual(i.treffer('9783161484100', [], null), []);
  assert.equal(i.treffer('9783161484100', [], ol).length, 1);
});

test('Open Library: Nachname zuerst wie bei der DNB', () => {
  assert.equal(i.liesOpenLibrary({ 'ISBN:1': { title: 'T', subtitle: 'S', authors: [{ name: 'K. A. Kitchen' }, { name: 'Gerhard von Rad' }] } }, '1')!.autor, 'Kitchen, K. A.; Rad, Gerhard von');
});
