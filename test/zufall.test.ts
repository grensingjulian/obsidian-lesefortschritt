// Zufällige Notizen mit gleichnamigen Kapiteln, Fremdtext, Durchgängen und Zeitzonen. Fester Startwert, damit ein Fehler wiederkommt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../src/kern.ts';
import * as aw from '../src/auswertung.ts';
import { bearbeiteKapitel, ergaenzeKapitel } from '../src/inhalt.ts';

let zustand = 7;
const wuerfel = (n: number) => {
  let t = (zustand = (zustand + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};
const eines = <T,>(x: T[]) => x[wuerfel(x.length)]!;
const TITEL = ['Taufe', 'Taufe', 'Taufe | Abendmahl', 'C# und Musik', 'Siehe [[Barth]]', 'Teil › X', '(Exkurs)', 'Exkurs #2', 'Exkurs', 'Exkurs', '1933-1945', '$& und $1', 'Brief (S. a)', '100 %'];
const NEU = ['Neu', 'Taufe', 'Exkurs', 'X | Y', 'A › B', 'Z #2'];
const FREMD = ['Mein Text', '    - Unterpunkt', '```\n- [ ] kein Kapitel\n## Leseprotokoll\n```', '> [!note] Hinweis', '- [ ] Zurückgeben 📅 2026-01-01', '\tTab', '---'];
const ANHANG = ['', '', '', ' #termin/P', ' ✅ 2026-01-01', ' #eigen ^abc'];

function notiz(): string {
  const z = ['---', 'lesebuch: true', ...(wuerfel(2) ? ['seiten: 400'] : []), '---'], seiten = wuerfel(3) > 0;
  for (let i = 0, ab = 1; i < 2 + wuerfel(8); i++, ab += 1 + wuerfel(30)) {
    if (!wuerfel(4)) z.push(`## ${eines(['T1', 'T2', 'Teil › Y', 'Anhang'])}`);
    if (!wuerfel(3)) z.push(eines(FREMD));
    z.push(`${eines(['- ', '* ', '  - '])}[${eines([' ', 'x', '/', '>'])}] ${eines(TITEL)}${seiten && wuerfel(6) ? ` (ab S. ${ab})` : ''}${eines(ANHANG)}`);
  }
  let t = `${z.join('\n')}\n`;
  const { abschnitte } = k.parseBuch(t);
  for (let i = 0; i < wuerfel(6); i++) {
    const von = 1 + wuerfel(200);
    if (!wuerfel(8)) t = k.neueRunde(t, `2026-0${1 + wuerfel(9)}-05`, { fertig: '', bewertung: 0, fazit: '' });
    t = k.trageEin(t, { datum: `2026-0${1 + wuerfel(9)}-1${wuerfel(9)}`, zeit: `${10 + wuerfel(14)}:00`, minuten: 1 + wuerfel(90), seiten: wuerfel(3) ? { von, bis: von + wuerfel(40) } : null, abschnitt: eines(abschnitte).id, zone: eines([undefined, undefined, -300, 840]) });
  }
  return wuerfel(3) ? t : `${t}\n## Danach\nEigener Schluss\n`;
}
const minuten = (b: k.Buch) => b.sitzungen.reduce((n, s) => n + s.minuten, 0);
/** Jede Zeile von `alt` steht der Reihe nach noch da, Kapitelnamen im Protokoll ausgenommen. */
const enthaelt = (neu: string, alt: string) => {
  const ohneNamen = (t: string) => t.split('\n').map((z) => z.replace(/^(- \d{4}-\d\d-\d\d \d\d:\d\d \| \d+ min \| \S.*? \| ).*$/, '$1')), n = ohneNamen(neu);
  let i = 0;
  return ohneNamen(alt).every((z) => { while (i < n.length && n[i] !== z) i++; return i++ < n.length; });
};

test('Zufällige Notizen: Nichts geht verloren und keine Lesezeit wandert', () => {
  for (let i = 0; i < 1000; i++) {
    const t = notiz(), b = k.parseBuch(t);
    assert.equal(new Set(b.abschnitte.map((a) => a.id)).size, b.abschnitte.length, t);
    const werte = k.werte(b), f = k.fortschritt(werte);
    assert.ok(f >= 0 && f <= 1, t);
    assert.equal(k.weiterlesen(b) === null, k.istGanz(werte), t);
    for (const s of b.sitzungen) {
      const auf = [...k.verteile(b, s).values()];
      if (auf.length) assert.ok(Math.abs(auf.reduce((n, x) => n + x.minuten, 0) - s.minuten) < 1e-6, t);
    }
    assert.equal([...aw.minutenJeTag(b.sitzungen).values()].reduce((n, x) => n + x, 0), minuten(b), t);

    const a = eines(b.abschnitte), anders = k.setzeStatus(t, a.id, k.naechsterStatus(a.status));
    assert.equal(k.setzeStatus(anders, a.id, a.status), t);
    assert.equal(k.setzeMarken(k.setzeMarken(t, a.id, ['termin/Q']), a.id, a.marken), t);

    const gleich = b.abschnitte.map((x) => ({ id: x.id, titel: x.titel, von: x.seiten?.von ?? null, weg: false }));
    assert.equal(bearbeiteKapitel(t, gleich, new Map()).text, t);
    const edits = gleich.map((x) => (wuerfel(4) ? x : wuerfel(3) ? { ...x, titel: eines(NEU) } : { ...x, weg: true }));
    const neu = k.parseBuch(bearbeiteKapitel(t, edits, new Map()).text), bleibt = edits.filter((x) => !x.weg).map((x) => x.id);
    assert.deepEqual(neu.sitzungen.map((s) => neu.abschnitte.findIndex((x) => x.id === s.abschnitt)), b.sitzungen.map((s) => bleibt.indexOf(s.abschnitt)), t);
    assert.deepEqual(neu.sitzungen.map((s) => [s.minuten, s.zone, s.runde]), b.sitzungen.map((s) => [s.minuten, s.zone, s.runde]), t);

    const mehr = ergaenzeKapitel(t, `${eines(NEU)} ${1 + wuerfel(150)}`);
    assert.ok(enthaelt(mehr, t), t);
    assert.equal(minuten(k.parseBuch(mehr)), minuten(b), t);
  }
});
