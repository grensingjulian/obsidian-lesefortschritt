// Erkennt Buchnotizen, die vermutlich dasselbe Buch meinen, reine Logik.
import { bucheSitzung, parseBuch, seitenText, type Buch, type Sitzung } from './kern.ts';
import { isbn13 } from './isbn.ts';
import type { Quelle } from './quelle.ts';
import { wann } from './zeit.ts';

const schluessel = (s: Sitzung) => [wann(s), s.minuten, seitenText(s.seiten), s.abschnitt].join('|');
export const gleicheIsbn = (a: string, b: string) => !!a && !!b && (isbn13(a) ?? a) === (isbn13(b) ?? b);

/** Paare mit gleicher ISBN, gleicher Kapitelliste samt Seiten oder mindestens zwei gemeinsamen Lesezeiten. */
export function zwillinge<B extends { isbn: string; buch: Buch; quelle?: Pick<Quelle, 'werkart' | 'seitenspanne'> }>(buecher: B[]): [B, B][] {
  const punkte = new Map<string, number>();
  const zaehle = (werte: (b: B) => Iterable<string>, gewicht: number) => {
    const je = new Map<string, number[]>();
    buecher.forEach((b, i) => { for (const w of new Set(werte(b))) je.set(w, [...(je.get(w) ?? []), i]); });
    for (const x of je.values()) x.forEach((a, i) => { for (const b of x.slice(i + 1)) punkte.set(`${a},${b}`, (punkte.get(`${a},${b}`) ?? 0) + gewicht); });
  };
  // Beiträge aus demselben Sammelband teilen sich die ISBN, aber nicht die Seiten.
  const stelle = ({ quelle: q }: B) => (q?.werkart ? q.seitenspanne : 'Buch');
  zaehle((b) => (b.isbn && stelle(b) ? [`${isbn13(b.isbn) ?? b.isbn} ${stelle(b)}`] : []), 2);
  // „Ganzes Buch“ oder „Kapitel 1, Kapitel 2“ ohne Seiten allein sagt nichts, zusammen mit einer gemeinsamen Lesezeit schon.
  const kapitel = (b: B) => b.buch.abschnitte.map((a) => `${a.id} ${a.seiten?.von ?? ''}`).join('\n');
  const eindeutig = (b: B) => b.buch.abschnitte.length > 1 && b.buch.abschnitte.some((a) => a.seiten);
  zaehle((b) => (eindeutig(b) ? [kapitel(b)] : []), 1.5);
  zaehle((b) => (b.buch.abschnitte.length && !eindeutig(b) ? [kapitel(b)] : []), 0.5);
  zaehle((b) => b.buch.sitzungen.map(schluessel), 1);
  // Zwei verschiedene ISBN sind zwei Bücher, etwa Bände einer Reihe, außer die Lesezeiten stimmen überein.
  const andere = ([a, b]: [B, B]) => !!a.isbn && !!b.isbn && !gleicheIsbn(a.isbn, b.isbn);
  return [...punkte].map(([paar, p]) => ({ p, paar: paar.split(',').map((i) => buecher[Number(i)]!) as [B, B] }))
    .filter(({ p, paar }) => p >= (andere(paar) ? 2 : 1.5)).map(({ paar }) => paar);
}

/** Lesezeiten, die in `quelle` stehen und in `ziel` fehlen. */
export function fehlende(ziel: Buch, quelle: Buch): Sitzung[] {
  const da = new Set(ziel.sitzungen.map(schluessel)), dort = new Set(quelle.sitzungen.map(schluessel));
  // Gleicher Beginn und gleiches Kapitel, aber andere Dauer oder Seiten: Das ist dieselbe Lesezeit, in einer Notiz korrigiert.
  const beginn = (s: Sitzung) => [wann(s), s.abschnitt].join('|');
  const korrigiert = new Set(ziel.sitzungen.filter((s) => !dort.has(schluessel(s))).map(beginn));
  // Bis auf das Kapitel gleich: In einer Notiz wurde das Kapitel umbenannt oder berichtigt. Ohne Seiten könnten es zwei nachgetragene sein, wenn es beide Kapitel gibt.
  const ohneKapitel = (s: Sitzung) => [wann(s), s.minuten, seitenText(s.seiten)].join('|');
  const umbenannt = new Set(ziel.sitzungen.filter((s) => !dort.has(schluessel(s))).map(ohneKapitel)), kapitel = new Set(ziel.abschnitte.map((a) => a.id));
  return quelle.sitzungen.filter((s) => !da.has(schluessel(s)) && !korrigiert.has(beginn(s)) && !(umbenannt.has(ohneKapitel(s)) && (s.seiten || !kapitel.has(s.abschnitt))));
}
/** Was in der anderen Notiz zum selben Durchgang gehört, gehört auch hier dazu, selbst mit einem Datum davor. */
export const ergaenzeSitzungen = (text: string, quelle: Buch) => {
  const ziel = parseBuch(text), letzte = ziel.runden.length - 1;
  return fehlende(ziel, quelle).reduce((t, s) => bucheSitzung(t, s, null, !!s.runde && s.runde === letzte), text);
};
