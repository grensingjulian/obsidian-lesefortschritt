// Lesezeiten stehen in der Ortszeit, in der gelesen wurde. Ohne Angabe ist das die Heimatzeit, sonst steht der Versatz dabei.

export interface Ortszeit { datum: string; zeit: string;
  /** Minuten östlich von UTC. Fehlt, wenn in der Heimatzone gelesen wurde. */
  zone?: number }

let heimat = 'UTC';
let uhrzeit = uhr(heimat);
const versaetze = new Map<string, number[]>();

function uhr(zone: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}
/** IANA-Name wie „Europe/Vienna“. Kennt das Gerät ihn nicht, bleibt es bei der bisherigen Zone. */
export function setzeHeimat(zone: string) {
  if (zone === heimat) return;
  try { uhrzeit = uhr(zone); } catch { return; }
  heimat = zone;
  versaetze.clear();
}
export const geraetezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

const inHeimat = (ms: number) => {
  const t = Object.fromEntries(uhrzeit.formatToParts(ms).map((x) => [x.type, x.value]));
  return Math.round((Date.parse(`${t['year']}-${t['month']}-${t['day']}T${t['hour']}:${t['minute']}Z`) - ms) / 60000);
};
/** Versatz der Heimat zu einer Ortszeit. In der doppelten Stunde im Herbst gilt die erste, in der fehlenden im Frühling die Zeit davor. */
export function heimatversatz({ datum, zeit }: Ortszeit): number {
  const ms = Date.parse(`${datum}T${zeit}Z`);
  let um = versaetze.get(datum);
  if (!um) versaetze.set(datum, um = [...new Set([-1, 2].map((t) => inHeimat(Date.parse(`${datum}T00:00Z`) + t * 864e5)))]);
  return um.length === 1 ? um[0]! : um.find((v) => inHeimat(ms - v * 60000) === v) ?? um[0]!;
}
export const versatz = (s: Ortszeit) => s.zone ?? heimatversatz(s);
/** Der echte Zeitpunkt. Nur er sagt, was zuletzt war. */
export const wann = (s: Ortszeit) => Date.parse(`${s.datum}T${s.zeit}Z`) - versatz(s) * 60000;
/** Jeden Zeitpunkt nur einmal ausrechnen: Beim Vergleichen kostete das bei tausenden Lesezeiten auf dem Handy spürbar Zeit. */
export const nachZeit = <S extends Ortszeit>(sitzungen: S[]): S[] => sitzungen.map((s) => ({ s, ab: wann(s) })).sort((a, b) => a.ab - b.ab).map((x) => x.s);

/** Versatz des Geräts, zu einer Ortszeit auch mit der Sommerzeit von damals. */
export function geraeteversatz(d: Date | Ortszeit): number {
  return -(d instanceof Date ? d : new Date(`${d.datum}T${d.zeit}:00`)).getTimezoneOffset();
}
export function lokal(d: Date, zone = geraeteversatz(d)): { datum: string; zeit: string } {
  const s = new Date(d.getTime() + zone * 60000).toISOString();
  return { datum: s.slice(0, 10), zeit: s.slice(11, 16) };
}

/** „ ^abc123“, von Obsidian angehängt, wenn man auf eine Zeile verlinkt. Steht immer ganz am Ende. */
export const BLOCK_ID = /\s+\^[A-Za-z0-9-]+\s*$/;
const VERMERK = / \| UTC([+-])(\d{2}):(\d{2})(?=\s+\^[A-Za-z0-9-]+$|$)/;
/** „Kapitel | UTC-05:00“. Hinten beim Kapitel, damit Versionen vor 0.17 die Zeile weiter als Lesezeit erkennen. */
export function trenneZone(kapitel: string): { kapitel: string; zone?: number } {
  const m = VERMERK.exec(kapitel);
  return m ? { kapitel: kapitel.slice(0, m.index).trimEnd() + kapitel.slice(m.index + m[0].length), zone: (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) } : { kapitel };
}
export const zonenname = (v: number) => `UTC${v < 0 ? '-' : '+'}${[Math.floor(Math.abs(v) / 60), Math.abs(v) % 60].map((x) => String(x).padStart(2, '0')).join(':')}`;
/** Leer, wenn die Heimatzone dasselbe ergibt. So bleiben Notizen von daheim, wie sie immer waren. */
export const vermerk = (s: Ortszeit) => (s.zone === undefined || s.zone === heimatversatz(s) ? '' : ` | ${zonenname(s.zone)}`);

/**
 * Kalendertage, die beim Flug über die Datumsgrenze ausgefallen sind: Zwischen zwei Lesezeiten lag weniger als ein Tag.
 * Sie unterbrechen keine Reihe.
 */
export function ausgefallen(sitzungen: (Ortszeit & { minuten: number })[]): Set<string> {
  const r = new Set<string>(), alle = nachZeit(sitzungen);
  alle.forEach((s, i) => {
    const vor = alle[i - 1];
    // Daheim ändert die Sommerzeit den Versatz, ein Flug war das nicht.
    if (!vor || versatz(vor) === versatz(s) || (!vermerk(vor) && !vermerk(s)) || wann(s) - wann(vor) - vor.minuten * 60000 >= 864e5) return;
    for (let t = Date.parse(vor.datum) + 864e5; t < Date.parse(s.datum); t += 864e5) r.add(new Date(t).toISOString().slice(0, 10));
  });
  return r;
}
/** Heute, oder morgen, wenn nach einem Flug nach Westen schon Lesezeit von morgen dasteht. Sie zählt zu den letzten Tagen. */
export function stichtag(sitzungen: Ortszeit[], jetzt = new Date()): string {
  const { datum } = lokal(jetzt);
  return sitzungen.reduce((m, s) => (s.datum > m && wann(s) <= jetzt.getTime() ? s.datum : m), datum);
}
