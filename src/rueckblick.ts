// Leseziele und Jahresrückblick, reine Logik ohne Obsidian.
import { kapitelname, seitenzahl, verteile, zeitpunkt, type Buch, type Sitzung } from './kern.ts';
import { minutenJeTag, summe } from './auswertung.ts';
import { plusTage } from './lernen.ts';
import { ausgefallen, geraeteversatz, lokal, stichtag } from './zeit.ts';

/** `thema` leer heißt alle Bücher. */
export interface Ziel { thema: string; minuten: number; je: 'tag' | 'woche' }
export interface Zielstand {
  ist: number; fehlt: number;
  /** Verbleibende Tage der Woche mit heute, bei Tageszielen 1 */
  tage: number;
  /** So oft in Folge erreicht. Der laufende Zeitraum zählt erst, wenn er geschafft ist. */
  folge: number;
}
/** Groß- und Kleinschreibung ist bei Themen egal. */
const gilt = (z: Ziel, themen: string[]) => !z.thema || themen.some((x) => x.toLowerCase() === z.thema.toLowerCase());
/** Montag = 0 */
const wochentag = (d: string) => (new Date(zeitpunkt(d, '12:00')).getUTCDay() + 6) % 7;

export function zielstand(ziel: Ziel, buecher: { themen: string[]; buch: Buch }[], heute: string, frei: Set<string> = ausgefallen(buecher.flatMap((b) => b.buch.sitzungen))): Zielstand {
  const je = minutenJeTag(buecher.filter((b) => gilt(ziel, b.themen)).flatMap((b) => b.buch.sitzungen));
  const laenge = ziel.je === 'tag' ? 1 : 7;
  const beginn = ziel.je === 'tag' ? heute : plusTage(heute, -wochentag(heute));
  const zeit = (ab: string) => summe(je, Array.from({ length: laenge }, (_, i) => plusTage(ab, i)));
  const ist = zeit(beginn);
  let folge = ist >= ziel.minuten ? 1 : 0;
  for (let ab = plusTage(beginn, -laenge); ziel.minuten > 0; ab = plusTage(ab, -laenge)) {
    if (zeit(ab) >= ziel.minuten) folge++;
    else if (ziel.je === 'woche' || !frei.has(ab)) break;
  }
  return { ist, fehlt: Math.max(0, ziel.minuten - ist), tage: ziel.je === 'tag' ? 1 : 7 - wochentag(heute), folge };
}

/** Ziel, das beim Lesen dieses Buchs zählt: am Tag vor der Woche, alle Bücher vor einem Thema. */
export const passendesZiel = (ziele: Ziel[], themen: string[]): Ziel | null =>
  ziele.filter((z) => gilt(z, themen))
    .sort((a, b) => Number(a.je === 'woche') - Number(b.je === 'woche') || Number(!!a.thema) - Number(!!b.thema))[0] ?? null;

export interface Jahr<B> {
  minuten: number; seiten: number; tage: number; serie: number;
  /** Minuten je Monat, Januar zuerst */
  monate: number[];
  /** Je Durchgang ein Eintrag */
  fertig: { b: B; am: string }[];
  buecher: { b: B; minuten: number }[];
  themen: { name: string; minuten: number }[];
  kapitel: { b: B; titel: string; minuten: number }[];
  notizen: number;
}
const absteigend = <T extends { minuten: number }>(x: T[]) => x.filter((y) => y.minuten).sort((a, b) => b.minuten - a.minuten);

/** Lesetage in Folge. Ist heute noch nichts gelesen, zählt die Reihe bis gestern weiter. Tage in `frei` hat es am Reiseweg nicht gegeben. */
export function reihe(tage: Iterable<string>, heute: string, frei = new Set<string>()): { jetzt: number; laengste: number; heute: boolean } {
  const da = new Set(tage), sortiert = [...da].sort();
  const davor = (t: string) => { do t = plusTage(t, -1); while (frei.has(t) && !da.has(t)); return t; };
  let laengste = 0, laeuft = 0;
  sortiert.forEach((t, i) => { laeuft = i && davor(t) === sortiert[i - 1] ? laeuft + 1 : 1; laengste = Math.max(laengste, laeuft); });
  let jetzt = 0;
  for (let t = da.has(heute) ? heute : davor(heute); da.has(t); t = davor(t)) jetzt++;
  return { jetzt, laengste, heute: da.has(heute) };
}

/** Bis jetzt ausgefallene Tage, auch der gerade eben auf dem Flug. */
export const freieTage = (sitzungen: Sitzung[], jetzt = new Date()) => ausgefallen([...sitzungen, { ...lokal(jetzt), zone: geraeteversatz(jetzt), minuten: 0 }]);
export function lesereihe(sitzungen: Sitzung[], jetzt = new Date()): ReturnType<typeof reihe> {
  const je = minutenJeTag(sitzungen);
  return { ...reihe(je.keys(), stichtag(sitzungen, jetzt), freieTage(sitzungen, jetzt)), heute: je.has(lokal(jetzt).datum) };
}

export interface Lesetag<B> { b: B; minuten: number; sitzungen: Sitzung[] }
/** Ein Monat („2026-12“) je Tag, das meistgelesene Buch zuerst. Fertig gewordene Bücher stehen auch ohne Lesezeit an ihrem Tag. */
export function monatsblatt<B extends { buch: Buch; fertige: string[] }>(alle: B[], monat: string): Map<string, Lesetag<B>[]> {
  const tage = new Map<string, Lesetag<B>[]>();
  const eintrag = (tag: string, b: B) => {
    const liste = tage.get(tag) ?? [];
    tage.set(tag, liste);
    const da = liste.find((x) => x.b === b) ?? { b, minuten: 0, sitzungen: [] };
    if (!liste.includes(da)) liste.push(da);
    return da;
  };
  for (const b of alle) {
    for (const s of b.buch.sitzungen) for (const [tag, minuten] of minutenJeTag([s])) {
      if (!tag.startsWith(`${monat}-`)) continue;
      const x = eintrag(tag, b);
      x.minuten += minuten;
      x.sitzungen.push(s);
    }
    for (const am of b.fertige) if (am.startsWith(`${monat}-`)) eintrag(am, b);
  }
  for (const liste of tage.values()) liste.sort((x, y) => y.minuten - x.minuten);
  return tage;
}

/** Zeiten zählen wie überall je Tag, auch über Mitternacht. Seiten und Kapitel zählen am Tag des Beginns. */
export function jahr<B extends { buch: Buch; themen: string[]; fertige: string[]; notizen: { datum: string }[] }>(alle: B[], j: string): Jahr<B> {
  const im = (d: string) => d.startsWith(`${j}-`);
  const buecher = alle.map((b) => ({ b, sitzungen: b.buch.sitzungen.filter((s) => im(s.datum)), je: [...minutenJeTag(b.buch.sitzungen)].filter(([tag]) => im(tag)) }));
  const sitzungen = buecher.flatMap((x) => x.sitzungen);
  const zeiten = buecher.map((x) => ({ b: x.b, minuten: x.je.reduce((n, [, m]) => n + m, 0) }));
  const monate = new Array<number>(12).fill(0);
  for (const x of buecher) for (const [tag, m] of x.je) monate[Number(tag.slice(5, 7)) - 1]! += m;
  const tage = new Set(buecher.flatMap((x) => x.je.map(([tag]) => tag)));
  const themen = new Map<string, number>();
  for (const x of zeiten) for (const t of x.b.themen) themen.set(t, (themen.get(t) ?? 0) + x.minuten);
  const kapitel = buecher.flatMap(({ b, sitzungen: eigene }) => {
    const je = new Map<string, number>();
    for (const s of eigene) for (const [id, x] of verteile(b.buch, s)) je.set(id, (je.get(id) ?? 0) + x.minuten);
    return [...je].map(([id, minuten]) => ({ b, titel: kapitelname(b.buch.abschnitte.find((a) => a.id === id)!), minuten }));
  });
  return {
    minuten: zeiten.reduce((n, x) => n + x.minuten, 0), tage: tage.size, serie: reihe(tage, '9999-12-31', ausgefallen(alle.flatMap((b) => b.buch.sitzungen))).laengste, monate,
    seiten: sitzungen.reduce((n, s) => n + (s.seiten && !s.seiten.einheit ? seitenzahl(s.seiten) : 0), 0),
    fertig: alle.flatMap((b) => b.fertige.filter(im).map((am) => ({ b, am }))).sort((x, y) => x.am.localeCompare(y.am)),
    buecher: absteigend(zeiten),
    themen: absteigend([...themen].map(([name, minuten]) => ({ name, minuten }))),
    kapitel: absteigend(kapitel).slice(0, 5),
    notizen: alle.reduce((n, b) => n + b.notizen.filter((e) => im(e.datum)).length, 0),
  };
}

/** Jahre mit Lesezeit oder fertigen Büchern, das neueste zuerst, das laufende immer dabei. */
export function jahre(alle: { buch: Buch; fertige: string[] }[], heute: string): string[] {
  return [...new Set([heute, ...alle.flatMap((b) => [...b.fertige, ...b.buch.sitzungen.map((s) => s.datum)])].filter(Boolean).map((d) => d.slice(0, 4)))].sort().reverse();
}
