import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../src/kern.ts';
import * as n from '../src/notizen.ts';
import * as r from '../src/rueckblick.ts';

const s = (datum: string, minuten: number, zeit = '10:00', seiten = '–', abschnitt = 'A') => `- ${datum} ${zeit} | ${minuten} min | ${seiten} | ${abschnitt}`;
const buch = (zeilen: string[], themen: string[] = [], fertig = '') => ({
  buch: k.parseBuch(`- [ ] A (ab S. 1)\n- [ ] B (S. 11–20)\n\n## Leseprotokoll\n${zeilen.join('\n')}`), themen, fertig, notizen: [] as { datum: string }[],
});

test('Tagesziel mit Serie', () => {
  // 2026-12-24 ist ein Donnerstag
  const b = [buch([s('2026-12-22', 30), s('2026-12-23', 20), s('2026-12-23', 10, '20:00'), s('2026-12-24', 12)])];
  const ziel: r.Ziel = { thema: '', minuten: 30, je: 'tag' };
  assert.deepEqual(r.zielstand(ziel, b, '2026-12-24'), { ist: 12, fehlt: 18, tage: 1, folge: 2 });
  assert.equal(r.zielstand(ziel, b, '2026-12-23').folge, 2);
  assert.equal(r.zielstand(ziel, b, '2026-12-26').folge, 0);
});

test('Wochenziel zählt Montag bis Sonntag und nur das Thema', () => {
  const b = [buch([s('2026-12-20', 300), s('2026-12-21', 100), s('2026-12-24', 50)], ['Theologie']), buch([s('2026-12-22', 500)], ['Biografie'])];
  const ziel: r.Ziel = { thema: 'Theologie', minuten: 300, je: 'woche' };
  assert.deepEqual(r.zielstand(ziel, b, '2026-12-24'), { ist: 150, fehlt: 150, tage: 4, folge: 1 });
  assert.equal(r.zielstand(ziel, b, '2026-12-27').tage, 1);
});

test('Jahresrückblick', () => {
  const a = buch([s('2025-12-31', 60), s('2026-01-01', 30, '10:00', 'S. 1–10'), s('2026-01-02', 40, '10:00', 'S. 6–15'), s('2026-03-05', 10, '10:00', '–', 'B')], ['Theologie'], '2026-03-05');
  a.notizen.push({ datum: '2026-01-02' }, { datum: '2025-12-31' }, { datum: '' });
  const b = buch([s('2026-01-02', 200)], ['Theologie', 'Ethik'], '2025-12-31');
  const x = r.jahr([a, b], '2026');
  assert.deepEqual([x.minuten, x.seiten, x.tage, x.serie, x.notizen], [280, 20, 3, 2, 1]);
  assert.deepEqual([x.monate[0], x.monate[2]], [270, 10]);
  assert.deepEqual(x.fertig, [a]);
  assert.deepEqual(x.themen, [{ name: 'Theologie', minuten: 280 }, { name: 'Ethik', minuten: 200 }]);
  assert.deepEqual(x.kapitel.map((y) => [y.titel, y.minuten]), [['A', 200], ['A', 50], ['B', 30]]);
  assert.deepEqual(r.jahre([a, b], '2027-01-01'), ['2027', '2026', '2025']);
});

test('Notizen durchsuchen', () => {
  const e = (art: n.Art, text: string, datum: string, kapitel = ''): n.NeuerEintrag => ({ seite: 5, art, text, kapitel, datum, quelle: 'Härle' });
  let t = n.neueNotizdatei('Dogmatik', 'Dogmatik');
  for (const x of [e('Zitat', 'Allein\naus Glauben', '2026-12-01', 'Rechtfertigung'), e('Frage', 'Und die Werke?', '2026-12-02'), e('Gedanke', 'Vgl. Taufe (Luther)', '2026-12-03')]) t = n.fuegeNotizEin(t, x);
  const b = [{ name: 'Dogmatik', notizen: n.parseNotizen(t) }];
  assert.deepEqual(b[0]!.notizen[0], { seite: 5, art: 'Zitat', kapitel: 'Rechtfertigung', text: 'Allein', voll: 'Allein\naus Glauben', datum: '2026-12-01', offen: false, zeile: 5, stichworte: [], bibel: [], bilder: [] });
  const finde = (x: string, a: n.Auswahl = '') => n.findeNotizen(b, { suche: x, art: a, stichwort: '', bibel: '' }).map((y) => y.e.art);
  assert.deepEqual(finde(''), ['Gedanke', 'Frage', 'Zitat']);
  assert.deepEqual(finde('GLAUBEN dogmatik'), ['Zitat']);
  assert.deepEqual(finde('rechtf'), ['Zitat']);
  assert.deepEqual(finde('luther'), ['Gedanke']);
  assert.deepEqual(finde('', 'offen'), ['Frage']);
  assert.deepEqual(finde('taufe', 'Zitat'), []);
});
