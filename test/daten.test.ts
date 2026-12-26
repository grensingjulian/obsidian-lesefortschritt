// Von Hand und von anderen Plugins bearbeitete Notizen: Lesezeit und eigener Text dürfen nie verloren gehen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../src/kern.ts';
import { bearbeiteKapitel, ergaenzeKapitel, liesInhalt, neueNotiz, type KapitelEdit } from '../src/inhalt.ts';
import * as l from '../src/lernen.ts';
import * as p from '../src/leseplan.ts';
import * as r from '../src/rueckblick.ts';
import { ergaenzeSitzungen } from '../src/zwilling.ts';

const BUCH = '---\nlesebuch: true\nseiten: 300\n---\n- [ ] A (ab S. 1)\n- [ ] B (ab S. 101)\n- [ ] C (ab S. 201)\n\n## Leseprotokoll\n';
const am = (datum: string, minuten: number, von: number | null, bis: number | null, abschnitt: string, zeit = '20:00'): k.Sitzung =>
  ({ datum, zeit, minuten, seiten: von ? { von, bis: bis! } : null, abschnitt });
const edits = (t: string, f: (a: k.Abschnitt) => Partial<KapitelEdit> = () => ({})): KapitelEdit[] =>
  k.parseBuch(t).abschnitte.map((a) => ({ id: a.id, titel: a.titel, von: a.seiten?.von ?? null, weg: false, ...f(a) }));
/** Minuten je Kapitel */
const zeiten = (t: string) => { const b = k.parseBuch(t); return Object.fromEntries(k.werte(b).map((w) => [w.abschnitt.id, Math.round(w.minuten)])); };
const stand = (t: string) => k.parseBuch(t).abschnitte.map((a) => a.status).join('');

test('Umbenennen ordnet Lesezeit nie einem fremden Kapitel zu', () => {
  const ohne = '- [ ] A\n- [ ] B\n- [ ] C\n\n## Leseprotokoll\n- 2026-01-01 10:00 | 50 min | – | B\n- 2026-01-01 11:00 | 9 min | – | C\n';
  for (const titel of ['A 📅', 'A #todo']) assert.throws(() => bearbeiteKapitel(ohne, edits(ohne, (a) => (a.id === 'A' ? { titel } : {})), new Map()), /zählt so nicht mehr als Kapitel/);
  const teile = `## T1\n${ohne.replace('- [ ] C', '## T2\n- [ ] C')}`;
  assert.throws(() => bearbeiteKapitel(teile, edits(teile), new Map([['T1', 'Aufgaben']])), /zählt so nicht mehr/);
  // Nach dem Protokoll zählt ein Kapitel ohne Seiten nur wegen seiner Lesezeit
  const danach = '- [ ] A (S. 1–9)\n\n## Leseprotokoll\n- 2026-01-01 10:00 | 50 min | – | Anhang › Exkurs\n- 2026-01-02 10:00 | 7 min | – | Anhang › Nachwort\n\n## Anhang\n- [ ] Exkurs\n- [ ] Nachwort\n';
  const { text, ids } = bearbeiteKapitel(danach, edits(danach, (a) => (a.titel === 'Exkurs' ? { titel: 'Exkurs neu' } : {})), new Map());
  assert.deepEqual(zeiten(text), { A: 0, 'Anhang › Exkurs neu': 50, 'Anhang › Nachwort': 7 });
  assert.equal(ids.get('Anhang › Exkurs'), 'Anhang › Exkurs neu');
  // und lässt sich löschen, obwohl das Kapitel damit wegfällt
  assert.deepEqual(zeiten(k.aendereSitzung(danach, k.parseBuch(danach).sitzungen[0]!, null)), { A: 0, 'Anhang › Nachwort': 7 });
});

test('Gleichnamige Kapitel behalten ihre eigene Lesezeit', () => {
  const t = '- [ ] Fazit (ab S. 1)\n- [ ] B (ab S. 11)\n- [ ] Fazit (ab S. 90)\n\n## Leseprotokoll\n- 2026-01-01 10:00 | 50 min | – | Fazit\n- 2026-01-02 10:00 | 7 min | – | Fazit #2\n';
  const weg = bearbeiteKapitel(t, edits(t, (a) => ({ weg: a.id === 'Fazit' })), new Map()).text;
  assert.deepEqual(zeiten(weg), { B: 0, Fazit: 7 });
  assert.equal(k.parseBuch(weg).sitzungen.length, 2);
  const dazu = ergaenzeKapitel('- [x] Exkurs (S. 50–60)\n\n## Leseprotokoll\n- 2026-01-01 10:00 | 50 min | – | Exkurs\n', 'Exkurs 20');
  assert.deepEqual(zeiten(dazu), { Exkurs: 0, 'Exkurs #2': 50 });
  assert.deepEqual(k.parseBuch('- [ ] X\n- [ ] X #2\n- [ ] X').abschnitte.map((a) => a.id), ['X', 'X #2', 'X #3']);
});

test('„Ganzes Buch“ gibt Status, Termine und Fremdes an die Kapitel weiter', () => {
  const t = neueNotiz('', { seiten: 100 }).replace('- [ ] Ganzes Buch (ab S. 1)', '- [x] Ganzes Buch (ab S. 1) #termin/P ✅ 2026-01-01');
  assert.match(ergaenzeKapitel(t, 'A 1\nB 51'), /- \[x\] A \(ab S\. 1\) ✅ 2026-01-01 #termin\/P\n- \[x\] B \(ab S\. 51\) #termin\/P\n/);
  const halb = k.bucheSitzung(neueNotiz('', { seiten: 100 }), am('2026-01-01', 30, 1, 60, 'Ganzes Buch'), null);
  assert.equal(stand(ergaenzeKapitel(halb, 'A 1\nB 51\nC 80')), 'x/ ');
  assert.equal(ergaenzeKapitel(halb, '# Nur eine Überschrift'), halb);
});

test('Zusätze am Zeilenende trennen ein Kapitel nicht von Seiten und Lesezeit', () => {
  const t = k.bucheSitzung(k.bucheSitzung(BUCH, am('2026-12-24', 60, 1, 100, 'A'), null), am('2026-12-24', 20, null, null, 'B', '22:00'), null);
  for (const x of [' ✅ 2026-12-24', ' #wichtig', ' ^abc-1', ' #termin/P 🔁 every week 📅 2026-12-30 ✅ 2026-12-24', ' [completion:: 2026-12-24] ^id']) {
    const mit = t.replace(/ \(ab S\. (1|101)\)/g, `$&${x}`);
    assert.deepEqual(zeiten(mit), { A: 60, B: 20, C: 0 }, x);
    // Nichts Fremdes geht verloren, und die Block-ID bleibt am Ende
    const neu = bearbeiteKapitel(k.setzeMarken(mit, 'A', ['sammlung/S']), edits(mit, (a) => (a.id === 'A' ? { titel: 'Neu' } : {})), new Map()).text;
    const zeile = neu.split('\n').find((z) => z.includes('Neu (ab S. 1)'))!;
    for (const wort of x.trim().split(' ').filter((w) => !w.startsWith('#termin'))) assert.ok(zeile.includes(wort), zeile);
    assert.ok(zeile.includes('#sammlung/S') && (!/\^/.test(x) || /\^[\w-]+$/.test(zeile)), zeile);
    assert.deepEqual(zeiten(neu), { Neu: 60, B: 20, C: 0 });
  }
  // Auch ohne Seiten, und mit Lesezeiten, die eine frühere Version unter dem langen Namen eingetragen hat
  assert.deepEqual(zeiten('- [x] Eins ✅ 2026-12-24\n- [ ] Zwei (ab S. 5) #x\n\n## Leseprotokoll\n- 2026-01-01 10:00 | 5 min | – | Eins\n- 2026-01-01 11:00 | 6 min | – | Zwei (ab S. 5) #x\n'), { Eins: 5, Zwei: 6 });
  // Ohne Seiten bleiben andere # im Titel wie bisher
  assert.equal(k.parseBuch('- [ ] Sonate in C #dur').abschnitte[0]!.titel, 'Sonate in C #dur');
});

test('Weiterlesen für alle, die durcheinander lesen', () => {
  const wo = (t: string) => { const w = k.weiterlesen(k.parseBuch(t)); return w && [w.abschnitt.titel, w.seite]; };
  const c = k.bucheSitzung(BUCH, am('2026-12-01', 60, 201, 300, 'C'), null);
  assert.deepEqual(wo(c), ['A', 1]);
  const b = k.bucheSitzung(BUCH, am('2026-12-01', 60, 101, 200, 'B'), null);
  assert.deepEqual(wo(k.bucheSitzung(b, am('2026-12-02', 60, 1, 100, 'A'), null)), ['C', 201]);
  assert.deepEqual(wo(k.bucheSitzung(k.trageEin(BUCH, am('2026-12-01', 60, 1, 40, 'A')), am('2026-12-02', 60, 101, 300, 'B'), null)), ['A', 41]);
  assert.deepEqual(wo(k.setzeStatus(c, 'A', 'x')), ['B', 101]);
  assert.equal(wo(k.setzeStatus(k.setzeStatus(c, 'A', 'x'), 'B', '>')), null);
});

test('Tippfehler mit riesigen Seitenzahlen legen nichts lahm', () => {
  const b = k.parseBuch(k.trageEin(BUCH.replace('seiten: 300\n', ''), am('2026-12-01', 20, 201, 99999999, 'C')));
  assert.ok(k.fortschritt(k.werte(b)) < 1);
  assert.equal(k.weiterlesen(b)!.seite, 100000000);
});

test('Verschachtelte Kapitel: jede Seite zählt einmal', () => {
  const t = neueNotiz('1 A 1\n1.1 B 1\n1.2 C 21\n2 D 41\n2.1 E 41\n2.1.1 F 41\n2.2 G 61\n3 H 81', { seiten: 100 });
  const gelesen = k.bucheSitzung(t, am('2026-12-24', 40, 21, 60, '1.2 C'), null);
  assert.equal(k.fortschritt(k.werte(k.parseBuch(gelesen))), 0.4);
  // Oberkapitel ziehen mit
  assert.equal(stand(k.bucheSitzung(neueNotiz('1 A (S. 1–40)\n1.1 B 1\n1.2 C (S. 21–40)'), am('2026-12-24', 40, 21, 40, '1.2 C'), null)), '/ x');
  // Unterkapitel auch, wenn die Lesezeit beim Oberkapitel steht
  const oben = neueNotiz('1 A (S. 1–40)\n1.1 B (S. 1–20)\n1.2 C (S. 21–40)\n2 D (S. 40–50)'), voll = k.bucheSitzung(oben, am('2026-12-24', 40, 1, 40, '1 A'), null);
  assert.deepEqual([stand(voll), stand(k.bucheSitzung(oben, am('2026-12-24', 40, 1, 30, '1 A'), null)), stand(k.aendereSitzung(voll, k.parseBuch(voll).sitzungen[0]!, null))], ['xxx ', '/x/ ', '    ']);
  // Seiten, die bei einem Kapitel ohne Seitenangabe eingetragen waren, fehlen nach dem Löschen auch im Kapitel mit Seiten
  const lose = k.bucheSitzung(k.trageEin('- [ ] A (S. 1–20)\n- [ ] Exkurs\n', am('2026-12-23', 30, 1, 10, 'Exkurs')), am('2026-12-24', 30, 11, 20, 'A'), null);
  assert.deepEqual([stand(lose), stand(k.aendereSitzung(lose, k.parseBuch(lose).sitzungen[0]!, null))], ['x ', '/ ']);
  const plan = l.plan([{ buch: k.parseBuch(gelesen.replace(/(\(ab S\. \d+\))/g, '$1 #termin/P')) }], 'termin/P', '2026-12-26', '2026-12-24');
  assert.deepEqual([plan.seiten, plan.offen, plan.heute, plan.naechstes!.abschnitt.titel], [100, 60, 40, '1.1 B']);
});

test('Jahreszahlen sind keine Seitenzahlen', () => {
  const lies = (t: string, gesamt: number | null = 300) => liesInhalt(t, '', gesamt);
  const x = lies('Kirche im Krieg 200\nDie Zeit nach 1945\nAusblick 280');
  assert.deepEqual(x.zeilen.map((z) => [z.titel, z.von]), [['Kirche im Krieg', 200], ['Die Zeit nach 1945', null], ['Ausblick', 280]]);
  assert.match(x.hinweise.join(), /^„Die Zeit nach 1945“: 1945 liegt hinter der letzten Seite \(300\)/);
  assert.equal(lies('Die Zeit nach 1945\nEnde 300', null).zeilen[0]!.von, null);
  assert.equal(lies('Die Zeit nach 1945 ..... 210').zeilen[0]!.titel, 'Die Zeit nach 1945');
  assert.deepEqual(k.parseBuch(neueNotiz('Die Zeit nach 1945', { seiten: 300 })).abschnitte.map((a) => a.titel), ['Die Zeit nach 1945']);
  assert.match(ergaenzeKapitel(BUCH, 'Die Zeit nach 1945'), /- \[ \] Die Zeit nach 1945\n/);
  // Ohne Seitenzahl des Buchs nennt der Hinweis den Ausreißer, nicht das Kapitel danach
  assert.deepEqual(lies('Krieg 200\nDie Zeit nach 1945\nAusblick 280\nSchluss 290', null).hinweise.map((h) => /„(.*?)“/.exec(h)![1]), ['Die Zeit nach']);
  assert.deepEqual(lies('A 10\nB 50\nC 5\nD 60', null).hinweise.map((h) => /„(.*?)“/.exec(h)![1]), ['C']);
  assert.deepEqual(lies('Text Seite 62\nTaufe . . . . 113 f.\nAmt ..... 120ff.\nVorwort Seite IX').zeilen.map((z) => [z.titel, z.von]), [['Text', 62], ['Taufe', 113], ['Amt', 120], ['Vorwort', -991]]);
});

test('Ergänzen und Löschen lassen Eigenes in Ruhe', () => {
  const t = '- [ ] A (ab S. 1)\n    - Notiz zu A\n- [ ] C (ab S. 50)\n    - Notiz zu C\n        - genauer\n';
  assert.equal(ergaenzeKapitel(t, 'B 20'), t.replace('- [ ] C', '- [ ] B (ab S. 20)\n- [ ] C'));
  assert.equal(bearbeiteKapitel(t, edits(t, (a) => ({ weg: a.id === 'C' })), new Map()).text, '- [ ] A (ab S. 1)\n    - Notiz zu A\n- Notiz zu C\n    - genauer\n');
  const gedicht = 'Eins\n\n\n\nZwei\n\n```\na\n\n\n\nb\n```\n\n';
  assert.equal(ergaenzeKapitel(`${gedicht}## Leseprotokoll\n`, 'A 1'), `${gedicht}- [ ] A (ab S. 1)\n\n## Leseprotokoll\n`);
  // Ein neuer Teil bleibt erhalten und nimmt vorhandenen Teilen keine Kapitel weg
  const teile = neueNotiz('# T1\nA 1\nB 101\n# T3\nC 201', { seiten: 300 });
  assert.deepEqual(k.parseBuch(ergaenzeKapitel(teile, '# T2\nX 50\nY 60\n# T1\nZ 120')).abschnitte.map((a) => a.id), ['T1 › A', 'T1 › B', 'T1 › Z', 'T2 › X', 'T2 › Y', 'T3 › C']);
  // Ein Verzeichnis noch einmal einzufügen verdoppelt nichts
  assert.equal(ergaenzeKapitel(teile, '# T1\nA 1\nB 101\n# T3\nC 201'), teile);
});

test('Leseprotokoll in einem Codeblock ist nicht das Leseprotokoll', () => {
  const t = k.bucheSitzung('```\n## Leseprotokoll\n```\n- [ ] A (S. 1–9)\n', am('2026-01-01', 30, 1, 9, 'A'), null);
  assert.deepEqual(zeiten(t), { A: 30 });
});

test('Verkürzte und verdrehte Seiten im Protokoll', () => {
  const s = (x: string) => k.parseBuch(`${BUCH}- 2026-01-01 10:00 | 5 min | S. ${x} | A\n`).sitzungen[0]!.seiten;
  assert.deepEqual([s('245–50'), s('20–10'), s('9–12')], [{ von: 245, bis: 250 }, { von: 10, bis: 20 }, { von: 9, bis: 12 }]);
});

test('Leseziel gilt auch bei anderer Großschreibung', () => {
  const b = [{ themen: ['theologie'], buch: k.parseBuch(k.trageEin(BUCH, am('2026-12-24', 60, 1, 50, 'A'))) }], z: r.Ziel = { thema: 'Theologie', minuten: 30, je: 'tag' };
  assert.equal(r.zielstand(z, b, '2026-12-24').ist, 60);
  assert.equal(r.passendesZiel([z], ['theologie']), z);
});

test('Bibelteile eines Termins', () => {
  const kopf = `${p.PLANDATEI}\n## Termine\n\n`, bibel = { text: 'Röm 1–8; 1 Tim + Ps 1', ab: '2026-12-26' }, x = { marke: 'termin/X', datum: '2027-01-31' };
  const t = p.setzeTermin(`${kopf}- 2027-01-31 | #termin/X (Raum 5)\n`, ['termin/X'], { ...x, bibel });
  assert.equal(t, `${kopf}- 2027-01-31 | #termin/X (Raum 5) | Bibel ab 2026-12-26: Röm 1–8; 1 Tim + Ps 1\n`);
  assert.deepEqual(p.parsePlan(t).termine, [{ ...x, bibel }]);
  assert.equal(p.setzeTermin(t, ['termin/X'], { ...x, bibel }), t);
  assert.equal(p.setzeTermin(t, ['termin/X'], x), `${kopf}- 2027-01-31 | #termin/X (Raum 5)\n`);
  assert.equal(p.setzeTermin(t, ['termin/X'], null), kopf.slice(0, -1) + '\n');
  assert.deepEqual(p.parsePlan(p.setzeTermin(p.PLANDATEI, [], { ...x, bibel })).termine, [{ ...x, bibel }]);
  // Von Hand geschrieben: ohne Datum, mit Eigenem dahinter; leer oder „Bibelkreis“ ist kein Bibelteil
  assert.deepEqual(['| Bibel: Röm 3 | Raum 5', '| Bibel ab 2026-13-40: Röm 3', '| Bibel:', '| Bibelkreis: Röm 3'].map((y) => p.parsePlan(`- 2027-01-31 | #termin/X ${y}`).termine[0]!.bibel),
    [{ text: 'Röm 3', ab: '' }, { text: 'Röm 3', ab: '' }, undefined, undefined]);
});

test('Eigener Zusatz hinter einem Termin bleibt', () => {
  const t = `${p.PLANDATEI}\n## Termine\n\n- 2027-01-31 | #termin/X (Raum 5)\n`;
  assert.deepEqual(p.parsePlan(t).termine, [{ datum: '2027-01-31', marke: 'termin/X' }]);
  assert.equal(p.setzeTermin(t, ['termin/X'], { marke: 'termin/X', datum: '2027-02-01' }), t.replace('01-31', '02-01'));
});

test('Eine korrigierte Dauer zählt beim Zusammenführen nicht doppelt', () => {
  const t = k.trageEin(BUCH, am('2026-12-20', 60, 1, 30, 'A')), neu = k.aendereSitzung(t, k.parseBuch(t).sitzungen[0]!, am('2026-12-20', 50, 1, 30, 'A'));
  assert.deepEqual(k.parseBuch(ergaenzeSitzungen(neu, k.parseBuch(t))).sitzungen.map((s) => s.minuten), [50]);
  // Zwei in derselben Minute nachgetragene Lesezeiten bleiben zwei
  assert.equal(k.parseBuch(ergaenzeSitzungen(t, k.parseBuch(k.trageEin(t, am('2026-12-20', 25, 31, 40, 'A'))))).sitzungen.length, 2);
});

test('Ein umbenanntes Kapitel verdoppelt beim Zusammenführen keine Lesezeit', () => {
  const alt = k.trageEin(k.trageEin(BUCH, am('2026-12-20', 60, 1, 30, 'A')), am('2026-12-21', 20, null, null, 'A'));
  const neu = bearbeiteKapitel(alt, edits(alt, (a) => (a.id === 'A' ? { titel: 'Anfang' } : {})), new Map()).text;
  assert.equal(ergaenzeSitzungen(neu, k.parseBuch(alt)), neu);
  assert.equal(ergaenzeSitzungen(alt, k.parseBuch(neu)), alt);
  // Wirklich Neues kommt weiter dazu, auch zwei zur selben Minute nachgetragene Kapitel ohne Seiten
  assert.equal(k.parseBuch(ergaenzeSitzungen(neu, k.parseBuch(k.trageEin(alt, am('2026-12-22', 60, 1, 30, 'A'))))).sitzungen.length, 3);
  const b = k.trageEin(BUCH, am('2026-12-21', 20, null, null, 'B')), c = k.trageEin(BUCH, am('2026-12-21', 20, null, null, 'C'));
  assert.equal(k.parseBuch(ergaenzeSitzungen(b, k.parseBuch(c))).sitzungen.length, 2);
});
