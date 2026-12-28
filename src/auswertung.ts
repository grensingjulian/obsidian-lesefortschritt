// Zahlen für Diagramme und Farben: Lesezeit je Tag, Woche und Monat, Intensität je Seite. Reine Logik ohne Obsidian.
import { type Buch, HOECHSTE, seitenzahl, type Sitzung, type Wert, zeitpunkt, zwei } from './kern.ts';

export type Mass = 'proSeite' | 'gesamt';
/** null heißt: gelesen, aber ohne Seitenangabe nicht pro Seite berechenbar. */
export function intensitaet(w: Wert, mass: Mass): number | null {
  // Teilen sich zwei Kapitel eine Seite, zählt die Zeit nur bei einem. Gelesen sind beide, darum bekommen auch beide Farbe.
  const minuten = w.minuten || w.aufSeiten;
  if (mass === 'gesamt' || !minuten) return minuten;
  return w.abschnitt.seiten ? minuten / seitenzahl(w.abschnitt.seiten) : null;
}
/** 0 = nicht gelesen, 1 bis 4 = Viertel des höchsten Werts. */
export const stufe = (v: number | null, max: number) => (!v || !max ? 0 : Math.min(4, Math.ceil((v / max) * 4)));

/** Teilt eine Sitzung an Mitternacht. */
export function minutenJeTag(sitzungen: Sitzung[]): Map<string, number> {
  const tage = new Map<string, number>();
  for (const s of sitzungen) {
    // Über Mitternacht bekommt jeder Tag seinen Teil.
    let ab = zeitpunkt(s.datum, s.zeit);
    for (let rest = s.minuten; rest > 0;) {
      const teil = Math.min(rest, 1440 - (ab / 60000) % 1440), tag = new Date(ab).toISOString().slice(0, 10);
      tage.set(tag, (tage.get(tag) ?? 0) + teil);
      rest -= teil;
      ab += teil * 60000;
    }
  }
  return tage;
}

/** Seiten zählen am Tag des Beginns. Prozent und Randnummern sind keine Seiten. */
export function seitenJeTag(sitzungen: Sitzung[]): Map<string, number> {
  const tage = new Map<string, number>();
  for (const s of sitzungen) if (s.seiten && !s.seiten.einheit) tage.set(s.datum, (tage.get(s.datum) ?? 0) + seitenzahl(s.seiten));
  return tage;
}

/** [Wochentag ab Montag][3-Stunden-Block] = Minuten */
export function wochenraster(sitzungen: Sitzung[]): number[][] {
  const raster = Array.from({ length: 7 }, () => new Array<number>(8).fill(0));
  for (const s of sitzungen) {
    // Blockweise statt Minute für Minute. Der 1.1.1970 war ein Donnerstag.
    let ab = zeitpunkt(s.datum, s.zeit) / 60000;
    for (let rest = s.minuten; rest > 0;) {
      const block = Math.floor(ab / 180), tag = Math.floor(block / 8), teil = Math.min(rest, (block + 1) * 180 - ab);
      raster[(((tag + 3) % 7) + 7) % 7]![block - tag * 8]! += teil;
      rest -= teil;
      ab += teil;
    }
  }
  return raster;
}

export function letzteTage(heute: string, n: number): string[] {
  const t = zeitpunkt(heute, '00:00');
  return Array.from({ length: n }, (_, i) => new Date(t - (n - 1 - i) * 864e5).toISOString().slice(0, 10));
}
/** Die letzten n Monate als „2026-12“, ältester zuerst. */
export function letzteMonate(heute: string, n: number): string[] {
  const m = Number(heute.slice(0, 4)) * 12 + Number(heute.slice(5, 7)) - 1;
  return Array.from({ length: n }, (_, i) => { const x = m - (n - 1 - i); return `${Math.floor(x / 12)}-${zwei((x % 12) + 1)}`; });
}
export function jeMonat(tage: Map<string, number>): Map<string, number> {
  const r = new Map<string, number>();
  for (const [t, n] of tage) r.set(t.slice(0, 7), (r.get(t.slice(0, 7)) ?? 0) + n);
  return r;
}
export const summe = (m: Map<string, number>, tage: string[]) => tage.reduce((n, t) => n + (m.get(t) ?? 0), 0);
// ---------- Karte je Seite ----------

export interface Seitenkarte {
  /** Zusammenhängende Seiten, erst römische, dann arabische. */
  bloecke: { von: number; bis: number }[];
  /** Minuten je Seite, über die Blöcke hinweg gezählt. */
  minuten: number[];
  /** Wert, ab dem die höchste Stufe gilt. */
  max: number;
  /** Sitzungen ohne Seitenangabe, deren Zeit gleichmäßig auf den Abschnitt verteilt wurde. */
  geschaetzt: number;
  /** Minuten, die keiner Seite der Karte zugeordnet werden können. */
  ohne: number;
}

/** null, wenn weder Abschnitte noch Sitzungen Seiten nennen. */
export function seitenkarte(buch: Buch): Seitenkarte | null {
  const ausAbschnitten = buch.abschnitte.flatMap((a) => a.seiten ?? []);
  const alle = ausAbschnitten.length ? ausAbschnitten : buch.sitzungen.flatMap((s) => s.seiten ?? []);
  if (!alle.length) return null;
  const bloecke = [alle.filter((s) => s.von < 0), alle.filter((s) => s.von > 0)].filter((x) => x.length).map((x) => {
    const von = x.reduce((m, s) => Math.min(m, s.von), Infinity);
    // Obergrenze, damit ein Tippfehler wie „S. 1–9999999“ nicht die Ansicht lahmlegt.
    return { von, bis: Math.min(von + HOECHSTE - 1, x.reduce((m, s) => Math.max(m, s.bis), von)) };
  });
  const minuten = new Array<number>(bloecke.reduce((n, b) => n + seitenzahl(b), 0)).fill(0);
  const seitenVon = new Map(buch.abschnitte.map((a) => [a.id, a.seiten]));
  let geschaetzt = 0, ohne = 0;
  for (const s of buch.sitzungen) {
    const b = s.seiten ?? seitenVon.get(s.abschnitt) ?? null;
    if (!b) { ohne += s.minuten; continue; }
    if (!s.seiten) geschaetzt++;
    const je = s.minuten / seitenzahl(b);
    let drin = 0, ab = 0;
    for (const x of bloecke) {
      for (let p = Math.max(b.von, x.von); p <= Math.min(b.bis, x.bis); p++) { minuten[ab + p - x.von]! += je; drin++; }
      ab += seitenzahl(x);
    }
    ohne += je * (seitenzahl(b) - drin);
  }
  // 95. Perzentil statt Höchstwert: Eine einzelne Ausreißerseite soll nicht den Rest verblassen lassen.
  const gelesen = minuten.filter((m) => m > 0).sort((x, y) => x - y);
  const max = gelesen.length ? gelesen[Math.ceil(gelesen.length * 0.95) - 1]! : 0;
  return { bloecke, minuten, max, geschaetzt, ohne: Math.round(ohne) };
}

/** Platz einer Seite in der Karte, -1 außerhalb. */
export function kartenplatz(s: Seitenkarte, seite: number): number {
  let ab = 0;
  for (const b of s.bloecke) {
    if (seite >= b.von && seite <= b.bis) return ab + seite - b.von;
    ab += seitenzahl(b);
  }
  return -1;
}
export function kartenseite(s: Seitenkarte, platz: number): number {
  for (const b of s.bloecke) {
    if (platz < seitenzahl(b)) return b.von + platz;
    platz -= seitenzahl(b);
  }
  return s.bloecke.at(-1)!.bis;
}

/** Fasst benachbarte Seiten mit gleichem Wert zusammen. */
export function laeufe(werte: number[]): { ab: number; laenge: number; wert: number }[] {
  const r: { ab: number; laenge: number; wert: number }[] = [];
  werte.forEach((wert, i) => {
    const l = r.at(-1);
    if (l && Math.abs(l.wert - wert) < 1e-9) l.laenge++;
    else r.push({ ab: i, laenge: 1, wert });
  });
  return r;
}
