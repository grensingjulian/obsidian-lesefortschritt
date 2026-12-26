import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../src/kern.ts';
import { ergaenzeKapitel, liesInhalt, neueNotiz } from '../src/inhalt.ts';
import * as n from '../src/notizen.ts';

const seiten = (t: string) => k.parseBuch(t).abschnitte.map((a) => [a.titel, a.seiten?.von ?? 0, a.seiten?.bis ?? 0]);

test('Inhaltsverzeichnis: nur Hauptkapitel und Anfangsseiten', () => {
  const t = neueNotiz('Vorwort\n§ 1 Einleitung ......... 9\n2. Gotteslehre\t33\n- Kirche im 20. Jahrhundert, S. 121\nLuther 1517 200', { seiten: 320 });
  assert.deepEqual(seiten(t), [['Vorwort', 0, 0], ['§ 1 Einleitung', 9, 32], ['2. Gotteslehre', 33, 120], ['Kirche im 20. Jahrhundert', 121, 199], ['Luther 1517', 200, 320]]);
  assert.deepEqual(liesInhalt('A 50\nB 20\nC').hinweise.length, 2);
  assert.equal(liesInhalt('A 9\nEnde 300').ende, 300);
  assert.equal(liesInhalt('123').zeilen[0]!.von, null);
});

test('ohne Seitenzahl des Buchs wächst das letzte Kapitel mit', () => {
  const t = neueNotiz('A 1\nB 10');
  assert.equal(k.parseBuch(t).endeOffen, true);
  const mit = k.trageEin(t, { datum: '2026-12-01', zeit: '10:00', minuten: 30, seiten: { von: 8, bis: 25 }, abschnitt: 'A' });
  // Eine Seite mehr als gelesen, sonst wäre das Buch nach der ersten Lesezeit fertig.
  assert.deepEqual(seiten(mit), [['A', 1, 9], ['B', 10, 26]]);
});

test('Buch nur mit Titel lässt sich lesen und ist nach der ersten Lesezeit nicht fertig', () => {
  for (const format of ['Buch', 'Randnummern', 'E-Book'] as const) {
    let t = neueNotiz('', { format });
    assert.deepEqual(k.weiterlesen(k.parseBuch(t))?.seite, 1);
    const einheit = k.einheitVon(format);
    t = k.bucheSitzung(t, { datum: '2026-12-01', zeit: '10:00', minuten: 30, seiten: k.bereich(1, 25, einheit), abschnitt: 'Ganzes Buch' }, null);
    const b = k.parseBuch(t);
    assert.equal(k.weiterlesen(b)?.seite, 26);
    assert.equal(b.abschnitte[0]!.status, '/');
    assert.equal(k.lesestand('', '', b, k.fortschritt(k.werte(b))).stand, 'Lese ich');
  }
});

test('Geschützte Leerzeichen nur in der Anzeige, nie in der Notiz', () => {
  const s = { datum: '2026-12-01', zeit: '10:00', minuten: 75, seiten: { von: 1, bis: 25 }, abschnitt: 'Ganzes Buch' };
  assert.deepEqual([k.ortFest(9), k.seitenFest(s.seiten), k.dauer(75)], ['S.\u00a09', 'S.\u00a01–25', '1\u00a0h\u00a015\u00a0min']);
  assert.doesNotMatch(k.bucheSitzung(neueNotiz('A 1\nB 10', { seiten: 20 }), s, null), /\u00a0/);
});

test('Kapitel nachträglich ergänzen', () => {
  const t = neueNotiz('# Teil 1\nA 1\n# Teil 2\nB 100', { seiten: 200 });
  const neu = ergaenzeKapitel(t, 'A.2 50\nB 100\nC 150');
  assert.deepEqual(seiten(neu), [['A', 1, 49], ['A.2', 50, 99], ['B', 100, 149], ['C', 150, 200]]);
  assert.deepEqual(k.parseBuch(neu).abschnitte.map((a) => a.teil), ['Teil 1', 'Teil 1', 'Teil 2', 'Teil 2']);
  // Aus „Ganzes Buch“ werden Kapitel, die gelesene Zeit bleibt über die Seiten zugeordnet
  const ganz = k.trageEin(neueNotiz('', { seiten: 200 }), { datum: '2026-12-01', zeit: '10:00', minuten: 40, seiten: { von: 1, bis: 20 }, abschnitt: 'Ganzes Buch' });
  const b = k.parseBuch(ergaenzeKapitel(ganz, 'A 11\nB 100'));
  assert.deepEqual(k.werte(b).map((w) => [w.abschnitt.titel, w.minuten]), [['Vorspann', 20], ['A', 20], ['B', 0]]);
  assert.deepEqual(seiten(ergaenzeKapitel('Text\n', 'A 1\nEnde 5')).length, 1);
});

test('Lesenotizen nach Seite geordnet', () => {
  const e = (seite: number | null, art: n.Art, text: string): n.NeuerEintrag => ({ seite, art, text, kapitel: 'Kap', datum: '2026-12-24', quelle: `Härle, Dogmatik${seite ? `, S. ${seite}` : ''}` });
  let t = n.neueNotizdatei('Bücher/Dogmatik', 'Dogmatik');
  for (const x of [e(357, 'Zitat', 'Zeile 1\nZeile 2'), e(null, 'Gedanke', 'frei'), e(12, 'Frage', 'Warum?\n## Überschrift'), e(400, 'These', '# keine Überschrift'), e(12, 'Gedanke', 'zweite')]) t = n.fuegeNotizEin(t, x);
  const p = n.parseNotizen(t);
  assert.deepEqual(p.map((x) => [x.seite, x.art, x.text, x.offen]), [[12, 'Frage', 'Warum?', true], [12, 'Gedanke', 'zweite', false],
    [357, 'Zitat', 'Zeile 1', false], [400, 'These', '# keine Überschrift', false], [null, 'Gedanke', 'frei', false]]);
  assert.ok(t.includes('> Zeile 1\n> Zeile 2\n\n(Härle, Dogmatik, S. 357)'));
  assert.equal(t.split('\n')[p[2]!.zeile], '## S. 357 · Zitat · Kap');
  assert.equal(n.parseNotizen(t.replace('- [ ] Warum', '- [x] Warum'))[0]!.offen, false);
});

test('Entwurf je Buch, auch aus früheren Versionen', () => {
  const d: n.Entwuerfe = { entwuerfe: {}, entwurf: { pfad: 'A.md', text: 'alt' } };
  assert.deepEqual([n.entwurfVon(d, 'A.md'), n.entwurfVon(d, 'B.md')], [{ text: 'alt' }, null]);
  const e = (text: string): n.Entwurf => ({ text, art: 'Zitat', seite: '55', bibel: '', stichworte: ['Gnade'] });
  n.merkeEntwurf(d, 'B.md', e('b'));
  assert.equal(n.entwurfVon(d, 'A.md')!.text, 'alt');
  n.merkeEntwurf(d, 'A.md', e('neu'));
  assert.deepEqual([n.entwurfVon(d, 'A.md'), n.entwurfVon(d, 'B.md')!.text, d.entwurf], [e('neu'), 'b', null]);
  n.merkeEntwurf(d, 'A.md', e(' '));
  n.merkeEntwurf(d, 'B.md', null);
  assert.deepEqual(d.entwuerfe, {});
});

test('Maskierte Überschrift in einer mehrzeiligen Frage', () => {
  const t = n.fuegeNotizEin('', { seite: 1, art: 'Frage', kapitel: '', text: 'Was heißt das?\n# Gnade', datum: '2026-12-24', quelle: 'Q' });
  assert.equal(n.parseNotizen(t)[0]!.voll, 'Was heißt das?\n# Gnade');
});
