// Wiederholen, Termine und Sammlungen. Zugeordnet wird über Schlagwörter in der Kapitelzeile, reine Logik ohne Obsidian.
import { abdeckung, abgehakt, gelesen, seitenzahl, verteile, zaehleSeiten, zeitpunkt, type Abschnitt, type Buch, type Einheit, type Seiten } from './kern.ts';

export type Art = 'sammlung' | 'termin';
/** Das erste Schlagwort vergibt das Plugin, die übrigen stammen aus früheren Versionen und gelten weiter. */
const VORSILBEN: Record<Art, string[]> = { sammlung: ['sammlung', 'lehrstück'], termin: ['termin', 'prüfung'] };
const TAG = 864e5;
const tagzahl = (d: string) => Math.round(zeitpunkt(d, '00:00') / TAG);
export const plusTage = (d: string, n: number) => new Date((tagzahl(d) + n) * TAG).toISOString().slice(0, 10);
export const tageBis = (heute: string, d: string) => tagzahl(d) - tagzahl(heute);

/** „Predigt 1. Advent“ → „termin/Predigt_1_Advent“; leer, wenn nichts Brauchbares übrig bleibt. Beim Umbenennen bleibt die Vorsilbe von `alt`. */
export function alsMarke(art: Art, name: string, alt = ''): string {
  const x = name.normalize('NFC').trim().replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '');
  return x ? `${alt ? alt.slice(0, alt.indexOf('/')) : VORSILBEN[art][0]}/${x}` : '';
}
export const markenName = (marke: string) => marke.slice(marke.indexOf('/') + 1).replace(/_/g, ' ');
/** Schlagwörter unterscheiden in Obsidian keine Großschreibung. */
export const gleicheMarke = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const hatMarke = (a: Abschnitt, marke: string) => a.marken.some((m) => gleicheMarke(m, marke));

export function alleMarken(buecher: { buch: Buch }[], art: Art): string[] {
  const r = new Map<string, string>();
  for (const { buch } of buecher) for (const a of buch.abschnitte) for (const m of a.marken) {
    if (VORSILBEN[art].some((v) => m.toLowerCase().startsWith(`${v}/`)) && !r.has(m.toLowerCase())) r.set(m.toLowerCase(), m);
  }
  return [...r.values()].sort((a, b) => markenName(a).localeCompare(markenName(b), 'de'));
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
      // Nach einem Flug nach Westen kann die letzte Lesezeit von morgen sein.
      const letzte = eigene.reduce((m, { s }) => (s.datum > m ? s.datum : m), ''), zuletzt = letzte > heute ? heute : letzte;
      const seiten = eigene.reduce((n, x) => n + x.auf.get(abschnitt.id)!.seiten, 0);
      const mal = !eigene.length ? 0 : Math.max(1, abschnitt.seiten ? Math.round(seiten / seitenzahl(abschnitt.seiten)) : eigene.length);
      r.push({ b, abschnitt, mal, zuletzt, faellig: zuletzt ? plusTage(zuletzt, ABSTAENDE[Math.min(mal, ABSTAENDE.length) - 1]!) : heute });
    }
  }
  return r.sort((x, y) => x.faellig.localeCompare(y.faellig));
}

// ---------- Terminplan ----------

export interface Plan<B> {
  kapitel: { b: B; abschnitt: Abschnitt }[];
  /** Tage bis zum Termin, heute mitgezählt, der Termin selbst nicht */
  tage: number;
  seiten: number; offen: number;
  /** Zählt alles gleich, dann danach, sonst nur die Seiten. */
  einheit: Einheit;
  /** Ziel für heute und was davon schon gelesen ist, in Seiten */
  heuteZiel: number; heute: number;
  /** Offene Kapitel ohne Angabe oder mit anderer Zählung */
  ohneSeiten: number;
  /** Minuten für das heutige Ziel nach bisherigem Tempo */
  minuten: number | null;
  naechstes: { b: B; abschnitt: Abschnitt } | null;
}

export function plan<B extends { buch: Buch }>(buecher: B[], marke: string, datum: string, heute: string): Plan<B> {
  const kapitel = buecher.flatMap((b) => b.buch.abschnitte.filter((a) => hatMarke(a, marke)).map((abschnitt) => ({ b, abschnitt })));
  const arten = new Set(kapitel.flatMap((x) => (x.abschnitt.seiten ? [x.abschnitt.seiten.einheit ?? ''] : [])));
  const einheit = (arten.size === 1 ? [...arten][0]! : '') as Einheit;
  const zaehlt = (s: Seiten | null): s is Seiten => !!s && (s.einheit ?? '') === einheit;
  let seiten = 0, offen = 0, morgens = 0, ohneSeiten = 0, zeit = 0, summe = 0;
  let naechstes: Plan<B>['naechstes'] = null;
  for (const b of new Set(kapitel.map((x) => x.b))) {
    const { buch } = b, eigene = kapitel.flatMap((x) => (x.b === b ? [x.abschnitt] : [])), mit = eigene.filter((a) => zaehlt(a.seiten));
    const jetzt = zaehleSeiten(buch, mit);
    // Heute vollständig gelesene Kapitel stehen schon auf „gelesen“, zählen aber zum heutigen Ziel.
    const frueh = zaehleSeiten(buch, mit, buch.jetzt.filter((s) => s.datum < heute), (a) => abgehakt(buch, a) && abdeckung(a, buch.jetzt) < 1);
    for (const abschnitt of eigene) {
      const x = jetzt.get(abschnitt);
      if (x ? x.gelesen === x.seiten : gelesen(buch, abschnitt) === 1) continue;
      naechstes ??= { b, abschnitt };
      if (!x) ohneSeiten++;
    }
    for (const x of jetzt.values()) { seiten += x.seiten; offen += x.seiten - x.gelesen; }
    for (const x of frueh.values()) morgens += x.seiten - x.gelesen;
  }
  for (const b of new Set(kapitel.map((x) => x.b))) for (const s of b.buch.sitzungen) {
    if (zaehlt(s.seiten)) { zeit += s.minuten; summe += seitenzahl(s.seiten); }
  }
  const tage = Math.max(0, tageBis(heute, datum));
  const heuteZiel = tage ? Math.ceil(Math.round(morgens) / tage) : 0;
  return {
    kapitel, tage, seiten, einheit, offen: Math.round(offen), heuteZiel, heute: Math.round(morgens - offen), ohneSeiten, naechstes,
    minuten: summe && heuteZiel ? Math.round((heuteZiel * zeit) / summe) : null,
  };
}
