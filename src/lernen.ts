// Wiederholen, Prüfungen und Lehrstücke. Zugeordnet wird über Schlagwörter in der Kapitelzeile, reine Logik ohne Obsidian.
import { abdeckung, seitenzahl, verteile, zeitpunkt, type Abschnitt, type Buch } from './kern.ts';

export type Art = 'lehrstück' | 'prüfung';
const TAG = 864e5;
const tagzahl = (d: string) => Math.round(zeitpunkt(d, '00:00') / TAG);
export const plusTage = (d: string, n: number) => new Date((tagzahl(d) + n) * TAG).toISOString().slice(0, 10);
export const tageBis = (heute: string, d: string) => tagzahl(d) - tagzahl(heute);

/** „Zwei-Naturen-Lehre 1“ → „prüfung/Zwei-Naturen-Lehre_1“; leer, wenn nichts Brauchbares übrig bleibt. */
export function alsMarke(art: Art, name: string): string {
  const x = name.normalize('NFC').trim().replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '');
  return x ? `${art}/${x}` : '';
}
export const markenName = (marke: string) => marke.slice(marke.indexOf('/') + 1).replace(/_/g, ' ');
/** Schlagwörter unterscheiden in Obsidian keine Großschreibung. */
export const gleicheMarke = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const hatMarke = (a: Abschnitt, marke: string) => a.marken.some((m) => gleicheMarke(m, marke));

export function alleMarken(buecher: { buch: Buch }[], art: Art): string[] {
  const r = new Map<string, string>();
  for (const { buch } of buecher) for (const a of buch.abschnitte) for (const m of a.marken) {
    if (m.toLowerCase().startsWith(`${art}/`) && !r.has(m.toLowerCase())) r.set(m.toLowerCase(), m);
  }
  return [...r.values()].sort((a, b) => a.localeCompare(b, 'de'));
}

// ---------- Wiederholen ----------

export const ABSTAENDE = [1, 3, 7, 14, 30, 60];
export interface Wiederholung<B> { b: B; abschnitt: Abschnitt; mal: number; zuletzt: string; faellig: string }

/** Kapitel mit Status „nochmal lesen“. Mit jedem vollständigen Lesen wächst der Abstand bis zum nächsten Mal. */
export function wiederholungen<B extends { buch: Buch }>(buecher: B[], heute: string): Wiederholung<B>[] {
  const r: Wiederholung<B>[] = [];
  for (const b of buecher) {
    const offen = b.buch.abschnitte.filter((a) => a.status === '>');
    if (!offen.length) continue;
    const verteilt = b.buch.sitzungen.map((s) => ({ s, auf: verteile(b.buch, s) }));
    for (const abschnitt of offen) {
      const eigene = verteilt.filter((x) => x.auf.has(abschnitt.id));
      const zuletzt = eigene.reduce((m, { s }) => (s.datum > m ? s.datum : m), '');
      const seiten = eigene.reduce((n, x) => n + x.auf.get(abschnitt.id)!.seiten, 0);
      const mal = !eigene.length ? 0 : Math.max(1, abschnitt.seiten ? Math.round(seiten / seitenzahl(abschnitt.seiten)) : eigene.length);
      r.push({ b, abschnitt, mal, zuletzt, faellig: zuletzt ? plusTage(zuletzt, ABSTAENDE[Math.min(mal, ABSTAENDE.length) - 1]!) : heute });
    }
  }
  return r.sort((x, y) => x.faellig.localeCompare(y.faellig));
}

// ---------- Prüfungsplan ----------

export interface Plan<B> {
  kapitel: { b: B; abschnitt: Abschnitt }[];
  /** Tage bis zur Prüfung, heute mitgezählt, der Prüfungstag nicht */
  tage: number;
  seiten: number; offen: number;
  /** Ziel für heute und was davon schon gelesen ist, in Seiten */
  heuteZiel: number; heute: number;
  /** Offene Kapitel ohne Seitenangabe oder in Prozent */
  ohneSeiten: number;
  /** Minuten für das heutige Ziel nach bisherigem Tempo */
  minuten: number | null;
  naechstes: { b: B; abschnitt: Abschnitt } | null;
}

export function plan<B extends { buch: Buch }>(buecher: B[], marke: string, datum: string, heute: string): Plan<B> {
  const kapitel = buecher.flatMap((b) => b.buch.abschnitte.filter((a) => hatMarke(a, marke)).map((abschnitt) => ({ b, abschnitt })));
  const fertig = (a: Abschnitt) => a.status === 'x' || a.status === '>';
  let seiten = 0, offen = 0, morgens = 0, ohneSeiten = 0, zeit = 0, gelesen = 0;
  let naechstes: Plan<B>['naechstes'] = null;
  for (const x of kapitel) {
    const { abschnitt: a, b } = x;
    const jetzt = fertig(a) ? 1 : abdeckung(a, b.buch.sitzungen);
    if (jetzt < 1) naechstes ??= x;
    if (!a.seiten || a.seiten.prozent) { if (jetzt < 1) ohneSeiten++; continue; }
    const n = seitenzahl(a.seiten);
    // Heute vollständig gelesene Kapitel stehen schon auf „gelesen“, zählen aber zum heutigen Ziel.
    const vonHand = fertig(a) && abdeckung(a, b.buch.sitzungen) < 1;
    const frueh = vonHand ? 1 : abdeckung(a, b.buch.sitzungen.filter((s) => s.datum < heute));
    seiten += n;
    offen += n * (1 - jetzt);
    morgens += n * (1 - frueh);
  }
  for (const b of new Set(kapitel.map((x) => x.b))) for (const s of b.buch.sitzungen) {
    if (s.seiten && !s.seiten.prozent) { zeit += s.minuten; gelesen += seitenzahl(s.seiten); }
  }
  const tage = Math.max(0, tageBis(heute, datum));
  const heuteZiel = tage ? Math.ceil(Math.round(morgens) / tage) : 0;
  return {
    kapitel, tage, seiten, offen: Math.round(offen), heuteZiel, heute: Math.round(morgens - offen), ohneSeiten, naechstes,
    minuten: gelesen && heuteZiel ? Math.round((heuteZiel * zeit) / gelesen) : null,
  };
}
