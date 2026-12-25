// Leseziele und Jahresrückblick, reine Logik ohne Obsidian.
import { jeThema, minutenJeTag, OHNE_THEMA, seitenzahl, summe, verteile, zeitpunkt, type Buch, type Sitzung } from './kern.ts';
import { plusTage } from './lernen.ts';

/** `thema` leer heißt alle Bücher. */
export interface Ziel { thema: string; minuten: number; je: 'tag' | 'woche' }
export interface Zielstand {
  ist: number; fehlt: number;
  /** Verbleibende Tage der Woche mit heute, bei Tageszielen 1 */
  tage: number;
  /** So oft in Folge erreicht. Der laufende Zeitraum zählt erst, wenn er geschafft ist. */
  folge: number;
}
/** Montag = 0 */
const wochentag = (d: string) => (new Date(zeitpunkt(d, '12:00')).getUTCDay() + 6) % 7;

export function zielstand(ziel: Ziel, buecher: { themen: string[]; buch: Buch }[], heute: string): Zielstand {
  const je = minutenJeTag(buecher.filter((b) => !ziel.thema || b.themen.includes(ziel.thema)).flatMap((b) => b.buch.sitzungen));
  const laenge = ziel.je === 'tag' ? 1 : 7;
  const beginn = ziel.je === 'tag' ? heute : plusTage(heute, -wochentag(heute));
  const zeit = (ab: string) => summe(je, Array.from({ length: laenge }, (_, i) => plusTage(ab, i)));
  const ist = zeit(beginn);
  let folge = ist >= ziel.minuten ? 1 : 0;
  for (let ab = plusTage(beginn, -laenge); ziel.minuten > 0 && zeit(ab) >= ziel.minuten; ab = plusTage(ab, -laenge)) folge++;
  return { ist, fehlt: Math.max(0, ziel.minuten - ist), tage: ziel.je === 'tag' ? 1 : 7 - wochentag(heute), folge };
}

/** Ziel, das beim Lesen dieses Buchs zählt: am Tag vor der Woche, alle Bücher vor einem Thema. */
export const passendesZiel = (ziele: Ziel[], themen: string[]): Ziel | null =>
  ziele.filter((z) => !z.thema || themen.includes(z.thema))
    .sort((a, b) => Number(a.je === 'woche') - Number(b.je === 'woche') || Number(!!a.thema) - Number(!!b.thema))[0] ?? null;

export interface Jahr<B> {
  minuten: number; seiten: number; tage: number; serie: number;
  /** Minuten je Monat, Januar zuerst */
  monate: number[];
  fertig: B[];
  buecher: { b: B; minuten: number }[];
  themen: { name: string; minuten: number }[];
  kapitel: { b: B; titel: string; minuten: number }[];
  notizen: number;
}
const absteigend = <T extends { minuten: number }>(x: T[]) => x.filter((y) => y.minuten).sort((a, b) => b.minuten - a.minuten);
const zeitVon = (s: Sitzung[]) => s.reduce((n, x) => n + x.minuten, 0);

/** Es zählt das Datum, an dem eine Lesezeit begonnen hat. */
export function jahr<B extends { buch: Buch; themen: string[]; fertig: string; notizen: { datum: string }[] }>(alle: B[], j: string): Jahr<B> {
  const im = (d: string) => d.startsWith(`${j}-`);
  const buecher = alle.map((b) => ({ b, sitzungen: b.buch.sitzungen.filter((s) => im(s.datum)) }));
  const sitzungen = buecher.flatMap((x) => x.sitzungen);
  const monate = new Array<number>(12).fill(0);
  for (const s of sitzungen) monate[Number(s.datum.slice(5, 7)) - 1]! += s.minuten;
  const tage = [...new Set(sitzungen.map((s) => s.datum))].sort();
  let serie = 0, laeuft = 0;
  tage.forEach((t, i) => { laeuft = i && plusTage(tage[i - 1]!, 1) === t ? laeuft + 1 : 1; serie = Math.max(serie, laeuft); });
  const kapitel = buecher.flatMap(({ b, sitzungen: eigene }) => {
    const je = new Map<string, number>();
    for (const s of eigene) for (const [id, x] of verteile(b.buch, s)) je.set(id, (je.get(id) ?? 0) + x.minuten);
    return [...je].map(([id, minuten]) => ({ b, titel: b.buch.abschnitte.find((a) => a.id === id)!.titel, minuten }));
  });
  return {
    minuten: zeitVon(sitzungen), tage: tage.length, serie, monate,
    seiten: sitzungen.reduce((n, s) => n + (s.seiten && !s.seiten.einheit ? seitenzahl(s.seiten) : 0), 0),
    fertig: alle.filter((b) => im(b.fertig)).sort((a, b) => a.fertig.localeCompare(b.fertig)),
    buecher: absteigend(buecher.map((x) => ({ b: x.b, minuten: zeitVon(x.sitzungen) }))),
    themen: absteigend([...jeThema(buecher.map((x) => ({ themen: x.b.themen, sitzungen: x.sitzungen })))]
      .filter(([id]) => id !== OHNE_THEMA).map(([name, s]) => ({ name, minuten: zeitVon(s) }))),
    kapitel: absteigend(kapitel).slice(0, 5),
    notizen: alle.reduce((n, b) => n + b.notizen.filter((e) => im(e.datum)).length, 0),
  };
}

/** Jahre mit Lesezeit oder fertigen Büchern, das neueste zuerst, das laufende immer dabei. */
export function jahre(alle: { buch: Buch; fertig: string }[], heute: string): string[] {
  return [...new Set([heute, ...alle.flatMap((b) => [b.fertig, ...b.buch.sitzungen.map((s) => s.datum)])].filter(Boolean).map((d) => d.slice(0, 4)))].sort().reverse();
}
