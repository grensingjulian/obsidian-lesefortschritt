// Dasselbe Buch in zwei Ausgaben: Gezählt wird in Originalseiten, gelesen etwa in einer Handyfassung mit viel mehr Seiten. Reine Logik.
import { HOECHSTE, liesZahl, zahlText, type Abschnitt } from './kern.ts';

/** Eine Zeile der Tabelle. Bei „Ende“ sind es die letzten Seiten. */
export interface Paar { titel: string; von: number; bis: number | null; mobil: number }
export interface Tabelle { name: string; paare: (Paar & { zeile: number })[]; /** Zeile, vor der neue Paare angehängt werden */ ende: number; unlesbar: string[] }
interface Punkt { o: number; m: number; /** Erste Seite nach einem festen Bereich */ nach: number | null; titel: string }
/** `punkte` steigen in beiden Ausgaben, `je` sind Originalseiten je Mobilseite im Schnitt. `letzte` ist die letzte Mobilseite, falls bekannt. */
export interface Ausgabe { name: string; punkte: Punkt[]; je: number; letzte: number | null }
export interface Mobilseiten { von: number; bis: number }

export const MARKE = '%%mobil%%';
export const istMarke = (z: string) => /^%%\s*mobil\s*(?:%%)?$/i.test(z.trim());
export const istEnde = (titel: string) => /^(?:ende|end)$/i.test(titel);

/** „10087“, „10.087“ oder „S. 512“ */
const zahl = (s: string) => { const n = liesZahl(s.replace(/^(?:S|pp?)\.\s*/i, '').replace(/^(\d{1,3})[.,](\d{3})$/, '$1$2')); return n > HOECHSTE ? NaN : n; };
/** Zellen mit Strichen oder Tabulatoren getrennt, sonst „Titel 512 10087“. */
function zellen(z: string): string[] {
  if (/[|\t]/.test(z.replace(/\\\|/g, ''))) return z.trim().replace(/\\\|/g, '\0').replace(/^\||\|$/g, '').split(/[|\t]/).map((x) => x.replace(/\0/g, '|').trim());
  const m = /^(.*\p{L}.*?)[\s.…·_]+(\S+)\s+(\d+)$/u.exec(z.trim());
  return m ? m.slice(1) : [z.trim()];
}
/** `zellen` heißt Kopfzeile oder unlesbar, null ist die Zeile mit den Strichen. */
export function liesPaar(z: string): Paar | { zellen: string[] } | null {
  const x = zellen(z);
  if (x.every((y) => /^:?-*:?$/.test(y))) return null;
  const [von, bis] = (x[1] ?? '').split(/\s*[–—-]\s*/).map(zahl), mobil = zahl(x[2] ?? '');
  if (x.length < 3 || !x[0] || !von || (bis !== undefined && !(bis >= von && bis < 0 === von < 0)) || !(mobil > 0)) return { zellen: x };
  return { titel: x[0], von, bis: bis ?? null, mobil };
}
/** „Kapitel | Original | Mobil“: keine Zahl hinter dem ersten Strich */
export const istKopf = (x: string[]) => x.length > 2 && x.slice(1).every((y) => y && !/\d/.test(y));
export const alsTabellenzeile = (p: Paar) => `| ${p.titel.replace(/\|/g, '\\|')} | ${zahlText(p.von)}${p.bis === null ? '' : `–${zahlText(p.bis)}`} | ${p.mobil} |`;
export const alsTabelle = (name: string, paare: Paar[]) => [MARKE, '', `| Kapitel | Original | ${name || 'Mobil'} |`, '| --- | --- | --- |', ...paare.map(alsTabellenzeile)];

/** Die Tabelle nach der Marke. In Codeblöcken zählt sie nicht. */
export function liesTabelle(zeilen: string[]): Tabelle | null {
  let zaun = false;
  let i = zeilen.findIndex((z) => { if (/^\s*(```|~~~)/.test(z)) zaun = !zaun; return !zaun && istMarke(z); });
  if (i < 0) return null;
  const r: Tabelle = { name: '', paare: [], ende: 0, unlesbar: [] };
  for (i++; i < zeilen.length && !zeilen[i]!.trim(); i++);
  for (; i < zeilen.length && zeilen[i]!.includes('|'); i++) {
    const p = liesPaar(zeilen[i]!);
    if (p && 'mobil' in p) r.paare.push({ ...p, zeile: i });
    else if (p && !r.paare.length && istKopf(p.zellen)) r.name = p.zellen[2]!;
    else if (p) r.unlesbar.push(zeilen[i]!.trim());
  }
  r.ende = i;
  return r;
}

/** Die längste Reihe, die in beiden Ausgaben steigt. So bringt eine vertippte Zahl nur ihre eigene Zeile durcheinander. */
export function reihe<P extends Pick<Paar, 'von' | 'mobil'>>(paare: P[]): P[] {
  const laenge: number[] = [], vor: number[] = [];
  let beste = -1;
  paare.forEach((p, i) => {
    laenge[i] = 1; vor[i] = -1;
    for (let j = 0; j < i; j++) if (paare[j]!.von <= p.von && paare[j]!.mobil <= p.mobil && laenge[j]! + 1 > laenge[i]!) { laenge[i] = laenge[j]! + 1; vor[i] = j; }
    if (beste < 0 || laenge[i]! > laenge[beste]!) beste = i;
  });
  const r: P[] = [];
  for (let i = beste; i >= 0; i = vor[i]!) r.unshift(paare[i]!);
  return r;
}

/** null, wenn die Tabelle zum Umrechnen nicht reicht: Es braucht zwei Stellen, die in beiden Ausgaben auseinanderliegen. */
export function ausgabe(name: string, paare: Paar[]): Ausgabe | null {
  const gut = reihe(paare), punkte = gut.map((p): Punkt => (istEnde(p.titel) ? { o: p.von + 1, m: p.mobil + 1, nach: null, titel: '' } : { o: p.von, m: p.mobil, nach: p.bis === null ? null : p.bis + 1, titel: p.titel }));
  const arabisch = punkte.filter((p) => p.o > 0), a = arabisch[0], b = arabisch.at(-1);
  if (!a || !b || a.o === b.o || a.m === b.m) return null;
  return { name: name || 'Mobil', punkte, je: (b.o - a.o) / (b.m - a.m), letzte: gut.find((p) => istEnde(p.titel))?.mobil ?? null };
}

/** Letzter Punkt, für den es gilt. `findLastIndex` kennen erst neuere iPhones. */
const letzter = (punkte: Punkt[], gilt: (p: Punkt) => boolean) => punkte.reduce((r, p, i) => (gilt(p) ? i : r), -1);

/** Wo der Anfang der Mobilseite `m` im Original liegt, mit Bruchteil. `stueck` ist die Seite, deren Umgebung gilt. */
function lage({ punkte, je }: Ausgabe, m: number, stueck = m): number {
  const i = letzter(punkte, (p) => p.m <= stueck), p = punkte[i], n = punkte[i + 1];
  if (!p) { const x = punkte[0]!; return x.o < 0 ? x.o : Math.max(1, x.o - (x.m - m) * je); }
  if (!n) return p.o + (m - p.m) * je;
  // Zwischen römischen und arabischen Seiten hilft nur ein festes Ende wie „IX–XVIII“.
  const nach = p.o < 0 && n.o > 0 ? p.nach ?? p.o : n.o;
  return p.o + ((m - p.m) * (nach - p.o)) / (n.m - p.m);
}
/** Originalseite, auf der die Mobilseite beginnt */
export const nachOriginal = (a: Ausgabe, m: number) => Math.floor(lage(a, m));
/**
 * Originalseiten einer Lesezeit. Eine Seite zählt erst, wenn ihr Ende erreicht ist: null, wenn noch keine fertig wurde.
 * undefined, wenn römische und arabische Seiten zusammenkämen.
 */
export function originalseiten(a: Ausgabe, { von, bis }: Mobilseiten): { von: number; bis: number } | null | undefined {
  const o = nachOriginal(a, von);
  if (o < 0 !== nachOriginal(a, bis) < 0) return undefined;
  const e = Math.floor(lage(a, bis + 1, bis)) - 1;
  return e < o ? null : { von: o, bis: e };
}

/** Mobilseite, auf der die Originalseite `o` beginnt (`ende`: auf der sie endet). */
function nachMobil({ punkte, je }: Ausgabe, o: number, ende = false): number {
  const gleich = ende ? undefined : punkte.find((p) => p.o === o);
  if (gleich) return gleich.m;
  const i = letzter(punkte, (p) => p.o <= o), p = punkte[i], n = punkte[i + 1], x = ende ? o + 1 : o;
  let m: number;
  if (!p) m = Math.max(1, punkte[0]!.m - (punkte[0]!.o - x) / je);
  else if (!n) m = p.m + (x - p.o) / je;
  else {
    const nach = p.o < 0 && n.o > 0 ? p.nach : n.o;
    m = nach === null || x >= nach ? n.m : p.m + ((x - p.o) * (n.m - p.m)) / (nach - p.o);
  }
  // Der Abzug fängt Rundungsfehler der Durchschnittswerte ab.
  return Math.max(1, ende ? Math.ceil(m - 1e-6) - 1 : Math.floor(m + 1e-6));
}

/** Mobilseiten eines Kapitels. Beginnen mehrere auf derselben Originalseite, unterscheidet sie der Titel. */
export function mobilseiten(a: Ausgabe, { titel, seiten }: Pick<Abschnitt, 'titel' | 'seiten'>): Mobilseiten | null {
  if (!seiten) return null;
  const eigen = a.punkte.find((p) => p.titel === titel && p.o === seiten.von), von = eigen?.m ?? nachMobil(a, seiten.von);
  const naechster = eigen && a.punkte.find((p) => p.o === eigen.o && p.m > eigen.m);
  return { von, bis: Math.max(von, naechster && seiten.bis === seiten.von ? naechster.m - 1 : nachMobil(a, seiten.bis, true)) };
}
export const mobilseite = (a: Ausgabe, o: number) => nachMobil(a, o);
export const mobilText = (name: string, { von, bis }: Mobilseiten) => `${name}\u00a0${von}${bis > von ? `–${bis}` : ''}`;

// ---------- Leseprotokoll ----------

const VERMERK = / \| Mobil (\d+)(?:[–-](\d+))?(?=\s+\^[A-Za-z0-9-]+$|$)/;
/** „Kapitel | Mobil 10087–10126“. Immer mit diesem Wort, auch wenn die Spalte in der Tabelle anders heißt. */
export function trenneMobil(kapitel: string): { kapitel: string; mobil?: Mobilseiten } {
  const m = VERMERK.exec(kapitel), von = Number(m?.[1]), bis = Number(m?.[2] ?? von);
  return m && von > 0 && bis >= von ? { kapitel: kapitel.slice(0, m.index).trimEnd() + kapitel.slice(m.index + m[0].length), mobil: { von, bis } } : { kapitel };
}
export const mobilvermerk = (m: Mobilseiten | undefined) => (m ? ` | Mobil ${m.von}${m.bis > m.von ? `–${m.bis}` : ''}` : '');
