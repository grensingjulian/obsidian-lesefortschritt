// Bibellesen und Bibelleseplan: Stellen lesen, Protokoll, Verteilung auf Tage. Reine Logik ohne Obsidian.
import { bibelstellen, buchKurz, BUCHZAHL, buchZu, kapitelzahl, NAMEN, zeigeStellen, type Bibelstelle } from './bibel.ts';
import { VERSE } from './bibelverse.ts';
import { haengeAn, istDatum, PROTOKOLL } from './kern.ts';
import { letzteTage } from './auswertung.ts';
import { ersetze } from './leseplan.ts';
import { plusTage, tageBis } from './lernen.ts';

/** Buch × 1000 + Kapitel */
export type Kapitel = number;
/** Ein Tag kann mehrere Einträge haben. `minuten` ist 0, wenn keine angegeben sind, `uebersetzung` fehlt ohne Angabe. */
export interface Lesung { datum: string; stellen: Bibelstelle[]; minuten: number; uebersetzung?: string; /** Zeile in der Notiz, fehlt bei neuen */ zeile?: number }
/** `text` nennt die Stellen, „+“ trennt Reihen, die nebeneinander gelesen werden. Ab `neuAb` ist verteilt, was bis dahin noch offen war. */
export interface Bibelplan { name: string; von: string; bis: string; text: string; neuAb: string }
/** Früher Gelesenes ohne Datum, von einer Strichliste. Zählt zusätzlich zum Leseprotokoll. */
export interface Strich { stellen: Bibelstelle[]; mal: number }
export interface Bibel { lesungen: Lesung[]; plaene: Bibelplan[]; striche: Strich[]; fehlerhaft: string[] }

export const BIBELDATEI = `---
bibellesen: true
---
# Bibellesen

Bibellesen und Bibellesepläne des Plugins „Lesefortschritt“. Du kannst sie hier oder im Plugin ändern.
`;

// ---------- Umfang und Gruppen ----------

const nr = (name: string) => buchZu(name)!;
/** Spätschriften (Apokryphen): In evangelischen Bibeln fehlen sie oder stehen gesondert. */
export const SPAET = new Set(['Tob', 'Jdt', '1 Makk', '2 Makk', 'Weish', 'Sir', 'Bar'].map(nr));
let spaet = false;
/** Gilt für Bereiche wie „Gen–Offb“ und für die Bibelkarte. Einzeln genannte Spätschriften zählen immer. */
export const setzeSpaet = (an: boolean) => { spaet = an; };
/** Dan 13 und 14 sind griechische Zusätze. */
const umfang = (buch: number) => (buch === nr('Dan') && !spaet ? 12 : kapitelzahl(buch));
const dabei = (buch: number) => spaet || !SPAET.has(buch);
/** `erzaehlt`: Hier zählt für die Zeittafel, wovon die Bücher erzählen. */
export const GRUPPEN: { name: string; erzaehlt: boolean; propheten: boolean; buecher: () => number[] }[] = ([['Mose¦Bücher', 'Gen', 'Dtn'], ['Geschichtsbücher', 'Jos', '2 Makk'], ['Weisheit und Psalmen', 'Ijob', 'Sir'], ['Propheten', 'Jes', 'Mal'],
  ['Evangelien und Apostelgeschichte', 'Mt', 'Apg'], ['Paulusbriefe', 'Röm', 'Phlm'], ['Weitere Briefe und Offenbarung', 'Hebr', 'Offb']] as const)
  .map(([name, von, bis]) => ({ name, erzaehlt: ['Gen', 'Jos', 'Mt'].includes(von), propheten: von === 'Jes', buecher: () => Array.from({ length: nr(bis) - nr(von) + 1 }, (_, i) => nr(von) + i).filter(dabei) }));
/** So viele Gruppen gehören zum Alten Testament. */
export const GRUPPEN_AT = 4;
/** Die beiden Testamente und darunter die Gruppen, zum Auswählen */
export const TEILE: { name: string; buecher: () => number[] }[] = [
  { name: 'Altes Testament', buecher: () => GRUPPEN.slice(0, GRUPPEN_AT).flatMap((g) => g.buecher()) },
  { name: 'Neues Testament', buecher: () => GRUPPEN.slice(GRUPPEN_AT).flatMap((g) => g.buecher()) }, ...GRUPPEN];
export const kapitelVon = (buch: number): Kapitel[] => Array.from({ length: umfang(buch) }, (_, i) => buch * 1000 + i + 1);
export const alleKapitel = () => Array.from({ length: BUCHZAHL }, (_, i) => i).filter(dabei).flatMap(kapitelVon);
const verse = (x: Kapitel) => VERSE[Math.floor(x / 1000)]![x % 1000 - 1]!;

// ---------- Stellen lesen und schreiben ----------

const STRICH = '\\s*[–—-]\\s*';
const VON_BIS = new RegExp(`^(${NAMEN})\\.?(?:\\s?(\\d{1,3}))?${STRICH}(${NAMEN})\\.?(?:\\s?(\\d{1,3}))?$`, 'iu');
const KAPITEL = new RegExp(`^(${NAMEN})\\.?(?:\\s?(\\d{1,3})(?:${STRICH}(\\d{1,3}))?)?$`, 'iu');
/** „5“, „5–7“ oder „6,9“ nach „Mt 5“ meint dasselbe Buch. */
const OHNE_BUCH = new RegExp(`^\\d{1,3}(?:${STRICH}\\d{1,3})?$|^\\d{1,3}\\s?[,:]\\s?\\d`);
const ganze = (buch: number, von: number, bis: number): Bibelstelle => ({ buch, von: von * 1000, bis: bis * 1000 + 999, text: '' });
const istGanz = (s: Bibelstelle) => s.von === 1000 && s.bis === kapitelzahl(s.buch) * 1000 + 999;

/** Liest auch ganze Bücher und Bereiche über Bücher hinweg: „Gen–Dtn; Ps 1; 5; Röm 3,21–31“. `unklar` ist, was keine Stelle war. */
export function liesStellen(text: string): { stellen: Bibelstelle[]; unklar: string[] } {
  const stellen: Bibelstelle[] = [], unklar: string[] = [];
  for (const roh of text.replace(/\u00a0/g, ' ').split(/[;\n]|\s+(?:und|u\.|and)\s+/i)) {
    let s = roh.trim().replace(/[.,]+$/, '');
    if (!s) continue;
    if (OHNE_BUCH.test(s) && stellen.length) s = `${buchKurz(stellen.at(-1)!.buch)} ${s}`;
    const b = VON_BIS.exec(s), m = b ? null : KAPITEL.exec(s);
    if (b) {
      const von = buchZu(b[1]!)!, bis = buchZu(b[3]!)!, ab = Number(b[2] ?? 1), ende = Number(b[4] ?? umfang(bis));
      if (bis < von || (bis === von && ende < ab) || ab < 1 || ab > kapitelzahl(von) || ende < 1 || ende > kapitelzahl(bis)) { unklar.push(roh.trim()); continue; }
      for (let i = von; i <= bis; i++) if (dabei(i) || i === von || i === bis) stellen.push(ganze(i, i === von ? ab : 1, i === bis ? ende : umfang(i)));
      continue;
    }
    if (m) {
      const buch = buchZu(m[1]!)!, max = kapitelzahl(buch), von = Number(m[2] ?? 1), bis = Number(m[3] ?? m[2] ?? umfang(buch));
      if (von >= 1 && bis >= von && bis <= max) { stellen.push(ganze(buch, von, bis)); continue; }
      // „Jud 5“ und „Phlm 8–20“ sind Verse.
      if (max > 1) { unklar.push(roh.trim()); continue; }
      const letzter = verse(buch * 1000 + 1);
      if (von >= 1 && bis >= von && bis <= letzter) stellen.push({ buch, von: 1000 + von, bis: 1000 + bis, text: '' });
      else unklar.push(roh.trim());
      continue;
    }
    const gefunden = bibelstellen(s, true), rest = gefunden.reduce((r, x) => (x.text ? r.replace(x.text, ' ') : r), s);
    if (!gefunden.length || /[\p{L}\p{N}]/u.test(rest)) unklar.push(roh.trim());
    stellen.push(...gefunden.map((x) => ({ ...x, bis: Math.min(x.bis, kapitelzahl(x.buch) * 1000 + 999), text: '' })));
  }
  return { stellen, unklar };
}

/** Hängt aneinander, was lückenlos weitergeht: Röm 3 und Röm 4 werden Röm 3–4. */
function verbunden(stellen: Bibelstelle[]): Bibelstelle[] {
  const r: Bibelstelle[] = [];
  for (const s of stellen) {
    const l = r.at(-1);
    if (l && l.buch === s.buch && l.bis % 1000 === 999 && s.von === l.bis + 1) l.bis = s.bis;
    else r.push({ ...s });
  }
  return r;
}
function eineStelle(s: Bibelstelle): string {
  const [k1, v1, k2, v2] = [Math.floor(s.von / 1000), s.von % 1000, Math.floor(s.bis / 1000), s.bis % 1000], kurz = buchKurz(s.buch);
  if (istGanz(s)) return kurz;
  if (!v1 && v2 === 999) return `${kurz} ${k1}${k2 > k1 ? `–${k2}` : ''}`;
  const ende = Math.min(v2, verse(s.buch * 1000 + k2)), anfang = v1 || 1;
  return `${kurz} ${k1},${anfang}${k2 > k1 ? `–${k2},${ende}` : ende > anfang ? `–${ende}` : ''}`;
}
/** So steht es in der Notiz. `liesStellen` macht daraus wieder dasselbe. */
export function stellenText(stellen: Bibelstelle[]): string {
  const alle = verbunden(stellen), r: string[] = [];
  for (let i = 0; i < alle.length; i++) {
    let j = i;
    // Nur unmittelbar aufeinanderfolgende Bücher, damit der Umfang der Bibel an alten Einträgen nichts ändert.
    while (istGanz(alle[j]!) && alle[j + 1] && istGanz(alle[j + 1]!) && alle[j + 1]!.buch === alle[j]!.buch + 1) j++;
    r.push(j > i ? `${buchKurz(alle[i]!.buch)}–${buchKurz(alle[j]!.buch)}` : eineStelle(alle[i]!));
    i = j;
  }
  return r.join('; ');
}
/** Dasselbe für die Anzeige, auf Englisch „Rom 3:21–31“. `liesStellen` versteht auch das. */
export const stellenAnzeige = (stellen: Bibelstelle[]) => zeigeStellen(stellenText(stellen));
export const alsStellen = (kapitel: Kapitel[]) => kapitel.map((x) => ganze(Math.floor(x / 1000), x % 1000, x % 1000));
/** Nur für die Anzeige, „Röm 3“ bricht nicht um. */
export const kapitelFest = (kapitel: Kapitel[]) => stellenAnzeige(alsStellen(kapitel)).split('; ').map((x) => x.replace(/ /g, '\u00a0')).join('; ');

/** Kapitel einer Stelle mit dem ersten und letzten gelesenen Vers */
function teile(s: Bibelstelle): { kapitel: Kapitel; von: number; bis: number }[] {
  const r = [], k2 = Math.floor(s.bis / 1000);
  for (let k = Math.floor(s.von / 1000); k <= k2; k++) {
    const kapitel = s.buch * 1000 + k, alle = verse(kapitel);
    r.push({ kapitel, von: Math.max(1, k * 1000 < s.von ? s.von % 1000 : 1), bis: k === k2 ? Math.min(alle, s.bis % 1000) : alle });
  }
  return r;
}
/** Jedes Kapitel einmal, in der Reihenfolge der Stellen */
export const kapitelIn = (stellen: Bibelstelle[]): Kapitel[] => [...new Set(stellen.flatMap((s) => teile(s).map((x) => x.kapitel)))];

// ---------- Notiz ----------

/** Hinter Stellen und Minuten steht die Übersetzung: „- 2026-12-24 | Röm 3 | 20 min | Elberfelder“ */
const LESUNG = /^\s*[-*+] (\d{4}-\d{2}-\d{2}) \| (.+?)(?: \| (\d+) min)?(?: \| ([^|]+?))?(\s+\^[A-Za-z0-9-]+)?\s*$/;
/** So, wie die Übersetzung in einer Zeile stehen kann. Leer, wenn es keine ist: „20 Min“ und „Ps 23“ sind vertippte Angaben. */
export function alsUebersetzung(text: string): string {
  const s = text.normalize('NFC').replace(/[|·^#\s]+/g, ' ').trim(), { stellen, unklar } = liesStellen(s);
  return !/\p{L}{2}/u.test(s) || /^\d+\s*(?:min|h|std)/i.test(s) || (stellen.length && !unklar.length) ? '' : s;
}
const PLAN = /^\s*[-*+] (.+?) \| (\d{4}-\d{2}-\d{2}) bis (\d{4}-\d{2}-\d{2}) \| (.+?)(?: \| neu verteilt ab (\d{4}-\d{2}-\d{2}))?\s*$/;
export const HOECHSTENS = 1830;
const liesPlan = (z: string): Bibelplan | null => {
  const m = PLAN.exec(z);
  if (!m || !istDatum(m[2]!) || !istDatum(m[3]!)) return null;
  const tage = tageBis(m[2]!, m[3]!) + 1, neuAb = m[5] && istDatum(m[5]) && m[5] > m[2]! && m[5] <= m[3]! ? m[5] : '';
  return tage >= 1 && tage <= HOECHSTENS ? { name: m[1]!.trim(), von: m[2]!, bis: m[3]!, text: m[4]!.trim(), neuAb } : null;
};
export const MAL_HOECHSTENS = 999;
/** Von Hand darf man auch Striche machen: „- Röm | ||||“. Was hinter der Anzahl steht, bleibt. */
const STRICH_ZEILE = /^\s*[-*+] (?!\d{4}-\d{2}-\d{2} )(.+?) \| (?:(\d{1,3}) ?(?:×|x|mal)|([I|/]+))(\s.*)?$/i;
function liesStrich(z: string): (Strich & { name: string; dahinter: string; unklar: boolean }) | null {
  const m = STRICH_ZEILE.exec(z);
  if (!m) return null;
  const { stellen, unklar } = liesStellen(m[1]!);
  return { stellen, mal: m[2] ? Number(m[2]) : m[3]!.length, name: stellenText(stellen), dahinter: m[4]?.trimEnd() ?? '', unklar: !stellen.length || unklar.length > 0 };
}
const alsPlan = (p: Bibelplan) => `- ${p.name} | ${p.von} bis ${p.bis} | ${p.text}${p.neuAb ? ` | neu verteilt ab ${p.neuAb}` : ''}`;
const alsLesung = (l: Lesung) => `- ${l.datum} | ${stellenText(l.stellen)}${l.minuten ? ` | ${l.minuten} min` : ''}${l.uebersetzung ? ` | ${l.uebersetzung}` : ''}`;

export function parseBibel(text: string): Bibel {
  const r: Bibel = { lesungen: [], plaene: [], striche: [], fehlerhaft: [] }, striche = new Map<string, Strich>();
  text.split(/\r?\n/).forEach((z, zeile) => {
    const p = liesPlan(z);
    if (p && kapitelIn(liesStellen(p.text.replace(/\+/g, ';')).stellen).length) return void r.plaene.push(p);
    const m = p ? null : LESUNG.exec(z);
    if (!m) {
      const s = p ? null : liesStrich(z);
      if (s && !s.unklar) { const da = striche.get(s.name); if (da) da.mal += s.mal; else striche.set(s.name, { stellen: s.stellen, mal: s.mal }); }
      if (p || s?.unklar || PLAN.test(z)) r.fehlerhaft.push(z.trim());
      return;
    }
    const { stellen, unklar } = liesStellen(m[2]!), minuten = Number(m[3] ?? 0), uebersetzung = alsUebersetzung(m[4] ?? '');
    const gueltig = istDatum(m[1]!) && stellen.length > 0 && minuten <= 1440;
    if (gueltig) r.lesungen.push({ datum: m[1]!, stellen, minuten, ...(uebersetzung ? { uebersetzung } : {}), zeile });
    if (!gueltig || unklar.length || (m[4] && !uebersetzung)) r.fehlerhaft.push(z.trim());
  });
  r.striche = [...striche.values()].filter((s) => s.mal);
  return r;
}

const gleicherPlan = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/** Mehrere Notizen gibt es nach einer Sync-Kopie. Was in beiden gleich dasteht, zählt einmal. */
export function vereineBibeln(alle: Bibel[]): Bibel {
  const r: Bibel = { lesungen: [], plaene: [], striche: [], fehlerhaft: [] }, da = new Set<string>(), striche = new Map<string, Strich>();
  for (const b of alle) {
    const neu = b.lesungen.filter((l) => !da.has(alsLesung(l)));
    r.lesungen.push(...neu);
    for (const l of neu) da.add(alsLesung(l));
    for (const p of b.plaene) if (!r.plaene.some((x) => gleicherPlan(x.name, p.name))) r.plaene.push(p);
    for (const s of b.striche) { const name = stellenText(s.stellen); if (s.mal > (striche.get(name)?.mal ?? 0)) striche.set(name, s); }
    r.fehlerhaft.push(...b.fehlerhaft);
  }
  r.striche = [...striche.values()].sort((x, y) => x.stellen[0]!.buch - y.stellen[0]!.buch || x.stellen[0]!.von - y.stellen[0]!.von);
  r.lesungen.sort((x, y) => x.datum.localeCompare(y.datum));
  return r;
}

const ZEILE = (text: string, i: number, neu: string | null) => { const z = text.split('\n'); z.splice(i, 1, ...(neu === null ? [] : [neu])); return z.join('\n'); };
const finde = (text: string, l: Lesung) => {
  const gleiche = parseBibel(text).lesungen.filter((x) => alsLesung(x) === alsLesung(l));
  return gleiche.find((x) => x.zeile === l.zeile) ?? gleiche[0];
};
const blockId = (text: string, l: Lesung) => LESUNG.exec(text.split('\n')[l.zeile!]!)?.[5] ?? '';

/** `verbinde`: Kapitel, die man einzeln antippt, kommen in dieselbe Zeile des Tages, solange dort keine Minuten und keine andere Übersetzung stehen. */
export function trageLesungEin(text: string, l: Lesung, verbinde = false): string {
  const da = verbinde && !l.minuten ? parseBibel(text).lesungen.filter((x) => x.datum === l.datum && !x.minuten && (x.uebersetzung ?? '') === (l.uebersetzung ?? '')).at(-1) : undefined;
  if (da) {
    const schon = new Set(kapitelIn(da.stellen));
    // Zweimal am selben Tag gelesen sind zwei Einträge.
    if (!kapitelIn(l.stellen).some((x) => schon.has(x))) {
      const stellen = [...da.stellen, ...l.stellen].sort((a, b) => a.buch - b.buch || a.von - b.von);
      return ZEILE(text, da.zeile!, alsLesung({ ...da, stellen }) + blockId(text, da));
    }
  }
  return haengeAn(text, PROTOKOLL, alsLesung(l));
}
/** Ändert oder löscht (`neu` = null) einen Eintrag. In einer zweiten Notiz ohne ihn bleibt alles, wie es ist. */
export function aendereLesung(text: string, alt: Lesung, neu: Lesung | null): string {
  const ziel = finde(text, alt);
  return ziel ? ZEILE(text, ziel.zeile!, neu && alsLesung(neu) + blockId(text, ziel)) : text;
}
/** Nimmt ein ganzes Kapitel aus den Einträgen eines Tages, wenn es ohne Minuten eingetragen war. */
export function nimmHeraus(text: string, datum: string, kapitel: Kapitel): string {
  const l = parseBibel(text).lesungen.filter((x) => x.datum === datum && !x.minuten && enthaelt(x, kapitel)).at(-1);
  if (!l) return text;
  const buch = Math.floor(kapitel / 1000), k = kapitel % 1000, i = l.stellen.findIndex((s) => umfasst(s, kapitel)), s = l.stellen[i]!;
  const rest = [{ ...s, bis: k * 1000 - 1 }, { ...s, von: (k + 1) * 1000 }].filter((x) => x.buch === buch && x.von <= x.bis);
  const stellen = l.stellen.flatMap((x, j) => (j === i ? rest : x));
  return aendereLesung(text, l, stellen.length ? { ...l, stellen } : null);
}
const umfasst = (s: Bibelstelle, x: Kapitel) => s.buch === Math.floor(x / 1000) && s.von <= (x % 1000) * 1000 && (x % 1000) * 1000 + 999 <= s.bis;

/** Steht das ganze Kapitel in diesem Eintrag? */
export const enthaelt = (l: Pick<Lesung, 'stellen'>, x: Kapitel) => l.stellen.some((s) => umfasst(s, x));

export const setzeBibelplan = (text: string, weg: string[], neu: Bibelplan | null) =>
  ersetze(text, 'Lesepläne', (z) => { const p = liesPlan(z); return !!p && weg.some((x) => gleicherPlan(x, p.name)); }, neu && alsPlan(neu));

/** Neue Anzahl aus der bisherigen, 0 löscht die Zeile. */
export interface Strichaenderung { stellen: Bibelstelle[]; neu: (bisher: number) => number }
/** Ändert Zeilen der Strichliste in einem Durchgang. Fehlende kommen dazu, wenn `anlegen` für ihren Namen gilt. */
export function setzeStriche(text: string, aenderungen: Strichaenderung[], anlegen: (name: string) => boolean): string {
  const neu = new Map(aenderungen.map((x) => [stellenText(x.stellen), x.neu])), zeilen = text.split('\n'), gelesen = zeilen.map(liesStrich);
  const bisher = new Map<string, number>(), fertig = new Set<string>();
  for (const s of gelesen) if (s && !s.unklar) bisher.set(s.name, (bisher.get(s.name) ?? 0) + s.mal);
  const zeile = (name: string, dahinter = '') => { const mal = Math.min(MAL_HOECHSTENS, Math.max(0, neu.get(name)!(bisher.get(name) ?? 0))); return mal ? [`- ${name} | ${mal}×${dahinter}`] : []; };
  const r = zeilen.flatMap((z, i) => {
    const s = gelesen[i];
    if (!s || s.unklar || !neu.has(s.name)) return z;
    if (fertig.has(s.name)) return [];
    fertig.add(s.name);
    return zeile(s.name, s.dahinter);
  }).join('\n');
  const dazu = [...neu.keys()].filter((x) => !fertig.has(x) && anlegen(x)).flatMap((x) => zeile(x));
  return dazu.length ? haengeAn(r, 'Strichliste', dazu.join('\n')) : r;
}

// ---------- Was gelesen ist ----------

/** Übersetzungen zählen Verse verschieden, bei Psalmen etwa die Überschrift. Ein Zehntel darf darum fehlen. */
const GENUG = 0.9;
/** `ganz`: die Tage, an denen das Kapitel vollständig war, bei Strichen ohne Datum ''. `zuletzt` ist '', wenn es nur Striche gibt. `anteil`: wie viel vom nächsten Mal schon gelesen ist. */
export interface Kapitelstand { ganz: string[]; anteil: number; zuletzt: string }

export function staende(lesungen: Lesung[], striche: Strich[] = []): Map<Kapitel, Kapitelstand> {
  const r = new Map<Kapitel, Kapitelstand>(), offen = new Map<Kapitel, Set<number>>();
  for (const s of striche) for (const { kapitel, von, bis } of s.stellen.flatMap(teile)) {
    const x = r.get(kapitel) ?? { ganz: [], anteil: 0, zuletzt: '' }, anteil = (bis - von + 1) / verse(kapitel);
    r.set(kapitel, x);
    if (anteil >= GENUG) x.ganz.push(...Array<string>(s.mal).fill(''));
    else x.anteil = Math.max(x.anteil, anteil);
  }
  for (const l of [...lesungen].sort((a, b) => a.datum.localeCompare(b.datum))) for (const s of l.stellen) for (const { kapitel, von, bis } of teile(s)) {
    const x = r.get(kapitel) ?? { ganz: [], anteil: 0, zuletzt: '' }, da = offen.get(kapitel) ?? new Set<number>(), alle = verse(kapitel);
    r.set(kapitel, x);
    offen.set(kapitel, da);
    for (let v = von; v <= bis; v++) da.add(v);
    x.zuletzt = l.datum;
    x.anteil = da.size / alle;
    if (x.anteil >= GENUG) { x.ganz.push(l.datum); x.anteil = 0; da.clear(); }
  }
  return r;
}

/** Kapitel je Tag, auch angelesene */
export function kapitelJeTag(lesungen: Lesung[]): Map<string, Kapitel[]> {
  const r = new Map<string, Kapitel[]>();
  for (const l of lesungen) r.set(l.datum, [...(r.get(l.datum) ?? []), ...kapitelIn(l.stellen)]);
  return r;
}

// ---------- Übersetzungen ----------

/** Vorschläge. Eine eigene lässt sich immer eintippen. */
export const UEBERSETZUNGEN: Record<'de' | 'en', string[]> = {
  de: ['Elberfelder', 'Luther 2017', 'Schlachter 2000', 'Einheitsübersetzung', 'Zürcher Bibel', 'Neue Genfer Übersetzung', 'NeÜ', 'Menge', 'BasisBibel', 'Gute Nachricht', 'Hoffnung für alle', 'Neues Leben', 'Griechisch', 'Hebräisch'],
  en: ['ESV', 'NIV', 'NASB', 'KJV', 'NKJV', 'CSB', 'LSB', 'NRSV', 'NET', 'NLT', 'Greek', 'Hebrew'],
};
export interface Uebersetzungsstand { name: string; kapitel: number; minuten: number; zuletzt: string }
/** Womit wie viel gelesen ist, das meiste zuerst. Ohne Angabe steht am Ende unter ''. */
export function jeUebersetzung(lesungen: Lesung[]): Uebersetzungsstand[] {
  const je = new Map<string, Uebersetzungsstand>();
  for (const l of lesungen) {
    const name = l.uebersetzung ?? '', x = je.get(name.toLowerCase()) ?? { name, kapitel: 0, minuten: 0, zuletzt: '' };
    je.set(name.toLowerCase(), x);
    x.kapitel += kapitelIn(l.stellen).length;
    x.minuten += l.minuten;
    if (l.datum > x.zuletzt) x.zuletzt = l.datum;
  }
  return [...je.values()].sort((a, b) => Number(!a.name) - Number(!b.name) || b.kapitel - a.kapitel || a.name.localeCompare(b.name, 'de'));
}

// ---------- Farben ----------

export const KARTEN = [['oft', 'Wie oft gelesen'], ['jahr', 'Dieses Jahr gelesen'], ['frisch', 'Wann zuletzt gelesen'], ['notizen', 'Meine Lesenotizen']] as const;
export type Karte = (typeof KARTEN)[number][0];
/** Was die Stufen 1 bis 4 heißen */
export const LEGENDE: Record<Karte, string[]> = {
  oft: ['1×', '2×', '3×', '4× und öfter'], jahr: ['1×', '2×', '3×', '4× und öfter'],
  frisch: ['länger her', 'bis 1 Jahr', 'bis 3 Monate', 'bis 30 Tage'], notizen: ['1', '2–3', '4–6', '7 und mehr'],
};
const mengenstufe = (n: number) => (n > 6 ? 4 : n > 3 ? 3 : n > 1 ? 2 : n ? 1 : 0);
export const tagesstufe = mengenstufe, notizstufe = mengenstufe;
export const TAGESLEGENDE = LEGENDE.notizen;
/** Feste Grenzen statt Anteilen vom Höchstwert, damit eine Farbe immer dasselbe heißt. 0.5: nur angelesen. */
export function kapitelstufe(art: Exclude<Karte, 'notizen'>, x: Kapitelstand | undefined, heute: string): number {
  if (!x) return 0;
  if (art !== 'frisch') return Math.min(4, x.ganz.length) || 0.5;
  if (!x.zuletzt) return 1;
  const her = tageBis(x.zuletzt, heute);
  return her <= 30 ? 4 : her <= 91 ? 3 : her <= 365 ? 2 : 1;
}

// ---------- Leseplan ----------

export interface Vorlage { name: string; text: string; tage: number }
export const VORLAGEN: Vorlage[] = [
  { name: 'Bibel in einem Jahr', text: 'Gen–Offb', tage: 365 },
  { name: 'Altes und Neues Testament nebeneinander', text: 'Gen–Mal + Mt–Offb', tage: 365 },
  { name: 'Altes Testament, Neues Testament und Psalmen', text: 'Gen–Ijob; Spr–Mal + Mt–Offb + Ps', tage: 365 },
  { name: 'Neues Testament in 90 Tagen', text: 'Mt–Offb', tage: 90 },
  { name: 'Evangelien in 40 Tagen', text: 'Mt–Joh', tage: 40 },
  { name: 'Psalmen in 30 Tagen', text: 'Ps', tage: 30 },
  { name: 'Paulusbriefe in 30 Tagen', text: 'Röm–Phlm', tage: 30 },
];

/** Reihen des Plans. Ein Kapitel zählt nur beim ersten Vorkommen. */
export function reihen(text: string): Kapitel[][] {
  const da = new Set<Kapitel>();
  return text.split('+').map((x) => kapitelIn(liesStellen(x).stellen).filter((k) => !da.has(k) && da.add(k))).filter((x) => x.length);
}

/** Auf `tage` Tage nach Versen, nicht nach Kapiteln: Ps 119 ist so lang wie zehn andere. Kapitel bleiben ganz, jeder Tag bekommt eines, solange es reicht. */
export function verteileTage(kapitel: Kapitel[], tage: number): Kapitel[][] {
  const r: Kapitel[][] = Array.from({ length: tage }, () => []);
  if (kapitel.length <= tage) { kapitel.forEach((x, i) => r[Math.floor((i * tage) / kapitel.length)]!.push(x)); return r; }
  let i = 0, rest = kapitel.reduce((n, x) => n + verse(x), 0);
  for (let t = 0; t < tage; t++) {
    const ziel = rest / (tage - t);
    let summe = 0;
    while (i < kapitel.length && kapitel.length - i > tage - t - 1) {
      const neu = verse(kapitel[i]!);
      if (summe && t < tage - 1 && Math.abs(summe + neu - ziel) > Math.abs(summe - ziel)) break;
      summe += neu;
      r[t]!.push(kapitel[i++]!);
    }
    rest -= summe;
  }
  return r;
}

// ---------- Teile der Bibel auswählen ----------

/** Wie `stellenText`, aber „Gen–Mal“ überspringt Spätschriften, die nicht dazugehören. So liest es auch `liesStellen`. */
function umfangText(stellen: Bibelstelle[]): string {
  const alle = verbunden(stellen), r: string[] = [];
  const ganz = (s?: Bibelstelle) => !!s && s.von === 1000 && s.bis === umfang(s.buch) * 1000 + 999;
  const folgt = (a: Bibelstelle, b: Bibelstelle) => { let i = a.buch + 1; while (i < b.buch && !dabei(i)) i++; return i === b.buch; };
  for (let i = 0; i < alle.length; i++) {
    let j = i;
    while (ganz(alle[j]) && ganz(alle[j + 1]) && folgt(alle[j]!, alle[j + 1]!)) j++;
    r.push(j > i ? `${buchKurz(alle[i]!.buch)}–${buchKurz(alle[j]!.buch)}` : ganz(alle[i]) ? buchKurz(alle[i]!.buch) : eineStelle(alle[i]!));
    i = j;
  }
  return r.join('; ');
}

/**
 * Nimmt Bücher in den Umfang auf (`true` ganz, sonst von Kapitel bis Kapitel) oder heraus (`false`). Was schon da ist, bleibt an seinem Platz.
 * Neues kommt in die Reihe mit den nächsten Verwandten, dort an seine Stelle in der Bibel. Hat die Reihe eine eigene Ordnung, kommt es ans Ende.
 */
export function setzeBuecher(text: string, buecher: number[], wahl: boolean | [von: number, bis: number]): string {
  const straenge = text.split('+').map((x) => liesStellen(x).stellen).filter((x) => x.length);
  const fern = (a: number, b: number) => Math.abs(a - b) + (a < nr('Mt') === b < nr('Mt') ? 0 : BUCHZAHL);
  for (const buch of buecher) {
    const neu = wahl === false ? [] : [wahl === true ? ganze(buch, 1, umfang(buch)) : ganze(buch, ...wahl)];
    const da = straenge.find((x) => x.some((s) => s.buch === buch));
    if (da) da.splice(da.findIndex((s) => s.buch === buch), 1, ...neu);
    for (const x of straenge) for (let i = x.length - 1; i >= 0; i--) if (x[i]!.buch === buch && x[i] !== neu[0]) x.splice(i, 1);
    if (da || !neu.length) continue;
    const weit = straenge.map((x) => Math.min(...x.map((s) => fern(s.buch, buch)))), ziel = straenge[weit.indexOf(Math.min(...weit))];
    if (!ziel?.length) { straenge.push(neu); continue; }
    const danach = ziel.every((s, i) => !i || ziel[i - 1]!.buch <= s.buch) ? ziel.findIndex((s) => s.buch > buch) : -1;
    ziel.splice(danach < 0 ? ziel.length : danach, 0, ...neu);
  }
  return straenge.filter((x) => x.length).map(umfangText).join(' + ');
}

export interface Buchwahl { stand: 'ganz' | 'teils' | 'nicht'; /** Gewählte Kapitel */ kapitel: Kapitel[]; /** „Röm 1–8“, bei mehreren Stücken „Ps …“ */ text: string }
/** Was von jedem Buch im Umfang steht */
export function buchwahl(text: string): (buch: number) => Buchwahl {
  const je = new Map<number, Bibelstelle[]>();
  for (const s of text.split('+').flatMap((x) => liesStellen(x).stellen)) je.set(s.buch, [...(je.get(s.buch) ?? []), s]);
  return (buch) => {
    const stellen = je.get(buch) ?? [], kapitel = kapitelIn(stellen), da = new Set(kapitel), kurz = zeigeStellen(buchKurz(buch));
    const stand = !kapitel.length ? 'nicht' : kapitelVon(buch).every((x) => da.has(x)) ? 'ganz' : 'teils';
    const teil = stand === 'teils' ? stellenAnzeige(stellen) : kurz;
    return { stand, kapitel, text: teil.includes(';') ? `${kurz} …` : teil };
  };
}

export type Tagstand = 'frei' | 'puenktlich' | 'spaet' | 'offen' | 'heute' | 'kommt';
export interface Plantag { datum: string; kapitel: Kapitel[]; stand: Tagstand }
export interface Planstand {
  tage: Plantag[]; gesamt: number; gelesen: number;
  /** Kapitel von heute, auch schon gelesene */
  heute: Kapitel[];
  /** Offene Kapitel aus früheren Tagen und wie viele Tage das sind */
  rueckstand: Kapitel[]; rueckstandTage: number;
  /** So viele Tage nach heute sind schon gelesen. */
  voraus: number;
  /** Wann ein Kapitel im Zeitraum des Plans zum ersten Mal ganz gelesen war */
  am: Map<Kapitel, string>;
}

/** Wann ein Kapitel seit `ab` zum ersten Mal ganz gelesen war */
const gelesenAb = (ab: string, lesungen: Lesung[]) => new Map([...staende(lesungen.filter((l) => l.datum >= ab))].flatMap(([x, s]): [Kapitel, string][] => (s.ganz[0] ? [[x, s.ganz[0]]] : [])));

export interface Terminstand {
  am: Map<Kapitel, string>; gesamt: number; offen: number;
  /** Kapitel für heute, auch schon gelesene. Leer ab dem Tag des Termins. */
  heute: Kapitel[];
  /** Was sonst noch vor einem liegt */
  rest: Kapitel[];
}
/** Bibelteile eines Termins: Was heute früh offen war, verteilt auf die Tage davor. Der Termin selbst zählt nicht mit. */
export function terminstand(teil: { text: string; ab: string }, lesungen: Lesung[], datum: string, heute: string): Terminstand {
  const am = gelesenAb(teil.ab, lesungen), tage = datum ? tageBis(heute, datum) : 0;
  const straenge = reihen(teil.text), offen = straenge.map((x) => x.filter((y) => (am.get(y) ?? '9') >= heute)).filter((x) => x.length);
  const dran = tage > 0 ? offen.flatMap((x) => verteileTage(x, tage)[0]!) : [];
  return { am, gesamt: straenge.flat().length, offen: straenge.flat().filter((x) => !am.has(x)).length, heute: dran, rest: offen.flat().filter((x) => !dran.includes(x)) };
}

/** Es zählt, was seit Beginn des Plans im Protokoll steht, egal ob vom Plan aus eingetragen. */
export function planstand(plan: Bibelplan, lesungen: Lesung[], heute: string): Planstand {
  const am = gelesenAb(plan.von, lesungen);
  const straenge = reihen(plan.text), datumsliste = letzteTage(plan.bis, tageBis(plan.von, plan.bis) + 1);
  const auf = (listen: Kapitel[][], n: number) => {
    const je = listen.map((x) => verteileTage(x, n));
    return Array.from({ length: n }, (_, t) => je.flatMap((x) => x[t]!));
  };
  let verteilt = auf(straenge, datumsliste.length);
  if (plan.neuAb) {
    const vorher = (x: Kapitel) => (am.get(x) ?? '9') < plan.neuAb, ab = tageBis(plan.von, plan.neuAb);
    verteilt = [...verteilt.slice(0, ab).map((x) => x.filter(vorher)), ...auf(straenge.map((x) => x.filter((y) => !vorher(y))).filter((x) => x.length), datumsliste.length - ab)];
  }
  const tage = datumsliste.map((datum, i): Plantag => {
    const kapitel = verteilt[i]!, fertig = kapitel.every((x) => am.has(x));
    return { datum, kapitel, stand: !kapitel.length ? 'frei' : fertig ? (kapitel.every((x) => am.get(x)! <= datum) ? 'puenktlich' : 'spaet') : datum < heute ? 'offen' : datum === heute ? 'heute' : 'kommt' };
  });
  const alle = straenge.flat(), offen = tage.filter((t) => t.stand === 'offen'), danach = tage.filter((t) => t.datum > heute && t.kapitel.length);
  const naechster = danach.findIndex((t) => t.stand === 'kommt');
  return {
    tage, am, gesamt: alle.length, gelesen: alle.filter((x) => am.has(x)).length,
    heute: tage.find((t) => t.datum === heute)?.kapitel ?? [],
    rueckstand: offen.flatMap((t) => t.kapitel.filter((x) => !am.has(x))), rueckstandTage: offen.length,
    voraus: naechster < 0 ? danach.length : naechster,
  };
}
export const laeuft = (p: Bibelplan, heute: string) => p.von <= heute && heute <= p.bis;
export const endeNach = (von: string, tage: number) => plusTage(von, tage - 1);
