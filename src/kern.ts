// Reine Logik ohne Obsidian: Buchnotiz lesen, ändern, auswerten.
import type { Verlagsangaben } from './quelle.ts';
import { BLOCK_ID, nachZeit, trenneZone, vermerk, wann, zonenname, type Ortszeit } from './zeit.ts';
export { lokal } from './zeit.ts';
import { englisch, gebiet, tr } from './sprache.ts';

export type Status = ' ' | '/' | 'x' | '>';
/** Erst beim Anzeigen übersetzt, wie `WORT` */
export const STATUS: Record<Status, string> = {
  get ' '() { return tr('offen'); }, get '/'() { return tr('angefangen'); }, get x() { return tr('gelesen'); }, get '>'() { return tr('nochmal lesen'); },
};
const FOLGE: Status[] = [' ', '/', 'x', '>'];
export const naechsterStatus = (s: Status): Status => FOLGE[(FOLGE.indexOf(s) + 1) % FOLGE.length]!;

/** Wonach ein Buch zählt: leer für Seiten, Prozent bei E-Books und Hörbüchern, Randnummern bei Dokumenten. */
export type Einheit = '' | '%' | 'Nr.';
export const WORT: Record<Einheit, { eins: string; viele: string }> = {
  '': { get eins() { return tr('Seite'); }, get viele() { return tr('Seiten¦klein'); } }, '%': { get eins() { return tr('Prozent'); }, get viele() { return tr('Prozent'); } },
  'Nr.': { get eins() { return tr('Nummer'); }, get viele() { return tr('Nummern'); } },
};
/** „1 Seite“, „12 Seiten“ */
export const mitWort = (n: number, einheit: Einheit = '') => `${n.toLocaleString(gebiet())}\u00a0${n === 1 ? WORT[einheit].eins : WORT[einheit].viele}`;
export const kapitelzahl = (n: number) => (n === 1 ? tr('1\u00a0Kapitel') : tr`${n.toLocaleString(gebiet())}\u00a0Kapitel`);
export const lesezeitzahl = (n: number) => (n === 1 ? tr('1 Lesezeit') : tr`${n} Lesezeiten`);
export const tageText = (n: number) => (n === 1 ? tr('1\u00a0Tag') : tr`${n}\u00a0Tage`);
/** Römische Seiten sind negativ, damit sie vor Seite 1 liegen: IX ist -991. Ein Bereich ist nie gemischt. */
export interface Seiten { von: number; bis: number; einheit?: Exclude<Einheit, ''> }
export type Format = 'Buch' | 'E-Book' | 'Hörbuch' | 'Randnummern';
export const einheitVon = (f: Format): Einheit => (f === 'Buch' ? '' : f === 'Randnummern' ? 'Nr.' : '%');
export interface Abschnitt {
  id: string; titel: string; teil: string; status: Status; seiten: Seiten | null; zeile: number;
  /** Schlagwörter des Plugins, z. B. „sammlung/Taufe“ */
  marken: string[];
}
/** Datum und Beginn in der Ortszeit, in der gelesen wurde. */
export interface Sitzung extends Ortszeit {
  minuten: number; seiten: Seiten | null; abschnitt: string;
  /** Zeile in der Buchnotiz, fehlt bei neuen Sitzungen */
  zeile?: number;
  /** Durchgang ab 0, fehlt beim ersten */
  runde?: number;
}
/** Ein Durchgang durch das Buch. Fertig-Datum, Bewertung und Fazit stehen hier erst, wenn ein neuer begonnen hat. */
export interface Runde { ab: string; /** Zu Ende gelesen, auch ohne bekanntes Datum */ ganz: boolean; fertig: string; bewertung: number; fazit: string; zeile: number }
export interface Buch {
  abschnitte: Abschnitt[]; fehlerhaft: string[];
  /** Alle Lesezeiten, für Statistik und Kalender */
  sitzungen: Sitzung[];
  /** Lesezeiten des laufenden Durchgangs, für Fortschritt und Weiterlesen */
  jetzt: Sitzung[];
  /** Mindestens einer, der letzte läuft */
  runden: Runde[];
  /** Seitenzahl aus den Eigenschaften der Notiz */
  gesamt: number | null;
  /** Das Ende des letzten Kapitels ist geschätzt, weil die Seitenzahl des Buchs fehlt. */
  endeOffen: boolean;
  einheit: Einheit;
  /** Es kommen römische Seitenzahlen vor. */
  roemisch: boolean;
}

/** Name für die Anzeige. Bis 0.19 schrieb der Scan den Anfang eines Hauptkapitels als „Kapitelanfang“, gemeint ist die Überschrift darüber. */
export const kapitelname = (a: Abschnitt) => (a.teil && /^kapitelanfang$/i.test(a.titel) ? a.teil : kapitelwort(a.titel));
/** Kapitelnamen, die vom Plugin stammen, und nicht aus dem Buch */
export const kapitelwort = (titel: string) => ([...UNGETEILT, VORSPANN].includes(titel) ? tr(titel) : titel);

export const PROTOKOLL = 'Leseprotokoll';
const AUFGABE = /^(\s*[-*+] \[)(.)(\]\s+)(.*)$/;
// „(S. 9–32)“ ist ein fester Bereich, „(ab S. 9)“ reicht bis zum nächsten Kapitel.
const ORT: Record<Einheit, RegExp> = {
  '': /\s*\((ab\s+)?(?:S|pp?)\.\s*(\d+|[ivxlcdm]+)(?:\s*[–—-]\s*(\d+|[ivxlcdm]+))?\)\s*$/i,
  '%': /\s*\((ab\s+)?(\d+)(?:\s*[–—-]\s*(\d+))?\s*%\)\s*$/i,
  'Nr.': /\s*\((ab\s+)?(?:Nr|Rn|Rz)\.?\s*(\d+)(?:\s*[–—-]\s*(\d+))?\)\s*$/i,
};
// „### Durchgang 2, begonnen am 2027-01-05“ und davor „Durchgang 1, fertig am 2026-03-01 | ★★★★☆ | Fazit“
const RUNDE = /^Durchgang\s+\d+(?!\d)(?:[^|]*?(\d{4}-\d{2}-\d{2}))?[^|]*(?:\|\s*(★{1,5})☆*\s*)?(?:\|\s*(.*))?$/;
const ERGEBNIS = /^Durchgang\s+\d/;
const SITZUNG = /^\s*[-*+] (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) \| (\d+) min \| (\S.*?) \| (.+)$/;

const ROEMISCH = -1000;
const ZIFFERN: [string, number][] = [['CM', 900], ['D', 500], ['CD', 400], ['C', 100], ['XC', 90], ['L', 50], ['XL', 40], ['X', 10], ['IX', 9], ['V', 5], ['IV', 4], ['I', 1]];
function roemisch(n: number): string {
  let r = '';
  for (const [z, w] of ZIFFERN) while (n >= w) { r += z; n -= w; }
  return r;
}
/** „12“ → 12, „IX“ → -991, alles andere NaN. */
export function liesZahl(text: string): number {
  const s = text.trim().toUpperCase();
  if (/^\d+$/.test(s)) return Number(s) || NaN;
  if (!/^[IVXLCD]+$/.test(s)) return NaN;
  let rest = s, n = 0;
  for (const [z, w] of ZIFFERN) while (rest.startsWith(z)) { n += w; rest = rest.slice(z.length); }
  // Zurückrechnen entlarvt Wörter, die nur zufällig aus diesen Buchstaben bestehen.
  return !rest && roemisch(n) === s ? n + ROEMISCH : NaN;
}
export const zahlText = (n: number) => (n < 0 ? roemisch(n - ROEMISCH) : String(n));

/** Trennt „Taufe (ab S. 9)“ in Titel und Stelle. */
function liesOrt(text: string, einheit: Einheit): { titel: string; ab: boolean; von: number; bis: number | null } | null {
  const p = ORT[einheit].exec(text);
  if (!p) return null;
  const von = liesZahl(p[2]!), bis = p[3] ? liesZahl(p[3]) : null;
  return Number.isNaN(von) || Number.isNaN(bis) ? null : { titel: text.slice(0, p.index).trim(), ab: !!p[1], von, bis };
}

// Hinter der Stelle darf alles stehen, was Obsidian, Tasks und Dataview ans Zeilenende schreiben. Es bleibt beim Ändern erhalten.
const EIGEN = '#(?:lehrstück|prüfung|sammlung|termin)/[\\p{L}\\p{N}_-]+';
const ERLEDIGT = '[✅❌➕]\\uFE0F? ?\\d{4}-\\d{2}-\\d{2}|\\[\\p{L}+:: ?[^\\]]*\\]|\\^[A-Za-z0-9-]+';
const FREMD = `${ERLEDIGT}|#[\\p{L}\\p{N}_/-]+|[📅⏳🛫]\\uFE0F? ?\\d{4}-\\d{2}-\\d{2}|🔁[^#^[✅❌➕📅⏳🛫]*|[🔺⏫🔼🔽⏬]\\uFE0F?`;
const HINTER_STELLE = new RegExp(`(?:\\s+(?:${FREMD}))+\\s*$`, 'iu');
// Ohne Stelle bleiben andere # Teil des Titels, bis ein eigenes Schlagwort oder ein Erledigt-Vermerk kommt.
const HINTER_TITEL = new RegExp(`\\s+(?:${EIGEN}|${ERLEDIGT})(?:\\s+(?:${FREMD}))*\\s*$`, 'iu');
const EIGENE = new RegExp(`\\s+${EIGEN}(?=\\s|$)`, 'giu');
const liesMarken = (anhang: string) => (anhang.match(EIGENE) ?? []).map((x) => x.trim().slice(1));

/** Text einer Kapitelzeile: Titel, Stelle und was dahinter steht. */
function zerlege(text: string, einheit: Einheit): { titel: string; ab: boolean; von: number | null; bis: number | null; anhang: string } {
  const hinten = HINTER_STELLE.exec(text)?.[0] ?? '';
  const p = liesOrt(text.slice(0, text.length - hinten.length), einheit);
  if (p) return { ...p, anhang: hinten.trimEnd() };
  const anhang = HINTER_TITEL.exec(text)?.[0] ?? '';
  return { titel: text.slice(0, text.length - anhang.length).trim(), ab: false, von: null, bis: null, anhang: anhang.trimEnd() };
}
/** Tauscht die Schlagwörter des Plugins. Eine Block-ID erkennt Obsidian nur ganz am Ende. */
function mitMarken(anhang: string, marken: string[]): string {
  const rest = anhang.replace(EIGENE, ''), id = /\s+\^[\w-]+$/.exec(rest)?.[0] ?? '';
  return rest.slice(0, rest.length - id.length) + marken.map((m) => ` #${m}`).join('') + id;
}

// Eigene Aufgaben in der Buchnotiz sind keine Kapitel. Mit Seitenangabe zählt eine Zeile trotzdem, außer bei #aufgabe.
const AUFGABENTEIL = /^(?:(?:meine|eigene|offene|noch)\s+)*(?:aufgaben?|to[- ]?dos?(?:[- ]liste)?|tasks?|checkliste|merkliste|(?:zu )?erledigen)\s*:?$/i;
const FRIST = /[📅⏳🛫🔁]/u;
const KEIN_KAPITEL = /(?:^|\s)#(?:aufgabe|todo|task)(?=\s|$)/i;

/** Ändert den Text und behält Windows-Zeilenenden bei. Alle ändernden Funktionen rechnen mit \n. */
export function mitZeilenenden(text: string, f: (t: string) => string): string {
  if (!text.includes('\r\n')) return f(text);
  return f(text.replace(/\r\n/g, '\n')).replace(/\n/g, '\r\n');
}

const zwei = (n: number) => String(n).padStart(2, '0');
export const seitenzahl = (s: Seiten | null) => (s ? s.bis - s.von + 1 : 0);
const mitEinheit = (s: string, e: Einheit) => (e === '%' ? `${s} %` : `${e || 'S.'} ${s}`);
/** „S. 9“, „9 %“ oder „Nr. 9“ */
export const ort = (n: number, einheit: Einheit = '') => mitEinheit(zahlText(n), einheit);
/** Nur für die Anzeige: Zahl und Einheit trennen sich nicht am Zeilenende. In die Notiz gehören gewöhnliche Leerzeichen. */
const fest = (s: string) => s.replace(/ /g, '\u00a0');
/** Wie `ort` und `seitenText`, aber in der Sprache der Oberfläche: „S. 9“ oder „p. 9“. Nicht für Zeilen, die das Plugin wieder liest. */
export const ortText = (n: number, einheit: Einheit = '') => stelleIn(zahlText(n), einheit, false);
export const stellenangabe = (s: Seiten | null) => (s ? stelleIn(von_bis(s.von, s.bis), s.einheit ?? '', s.von !== s.bis) : '–');
const stelleIn = (s: string, e: Einheit, mehrere: boolean) => (!englisch() ? mitEinheit(s, e) : e === '%' ? `${s}%` : `${e ? (mehrere ? 'nos.' : 'no.') : mehrere ? 'pp.' : 'p.'} ${s}`);
export const ortFest = (n: number, einheit: Einheit = '') => fest(ortText(n, einheit));
export const seitenFest = (s: Seiten | null) => fest(stellenangabe(s));
const von_bis = (von: number, bis: number) => (von === bis ? zahlText(von) : `${zahlText(von)}–${zahlText(bis)}`);
const spanne = (von: number, bis: number, einheit: Einheit) => mitEinheit(von_bis(von, bis), einheit);
export const seitenText = (s: Seiten | null) => (s ? spanne(s.von, s.bis, s.einheit ?? '') : '–');

/** null, wenn das Ende vor dem Anfang liegt oder römische und arabische Seiten gemischt sind. */
export function bereich(von: number, bis: number, einheit: Einheit): Seiten | null {
  return bis >= von && von < 0 === bis < 0 ? { von, bis, ...(einheit ? { einheit } : {}) } : null;
}

/** Datum und Uhrzeit als Zahl, bewusst ohne Zeitzone: Es zählt, was auf der Uhr stand. */
export function zeitpunkt(datum: string, zeit: string): number {
  const ms = Date.parse(`${datum}T${zeit}:00Z`);
  // Date.parse rollt z. B. den 31. Februar je nach Umgebung weiter, statt ihn abzulehnen.
  return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== datum ? NaN : ms;
}

/** `immer`: Zeilen, die beim Umbenennen Kapitel bleiben, obwohl ihre Lesezeit im Protokoll noch den alten Namen trägt. */
export function parseBuch(text: string, immer?: Set<number>): Buch {
  const buch: Buch = { abschnitte: [], sitzungen: [], jetzt: [], runden: [{ ab: '', ganz: false, fertig: '', bewertung: 0, fazit: '', zeile: -1 }], fehlerhaft: [], gesamt: null, endeOffen: false, einheit: '', roemisch: false };
  const nurAnfang: Abschnitt[] = [];
  const zeilen = text.split(/\r?\n/);
  const gesehen = new Map<string, number>(), ids = new Set<string>();
  let teil = '', zaun = false, protokollEbene = 0, nachProtokoll = false, i = 0;
  if (zeilen[0] === '---') {
    const ende = zeilen.indexOf('---', 1);
    if (ende > 0) {
      i = ende + 1;
      const n = zeilen.slice(1, ende).map((z) => /^(?:seiten|nummern):\s*["']?(\d+)["']?\s*$/.exec(z)?.[1]).find(Boolean);
      if (n) buch.gesamt = Number(n);
      const format = zeilen.slice(1, ende).map((z) => /^format:\s*["']?(E-Book|Hörbuch|Randnummern)["']?\s*$/.exec(z)?.[1]).find(Boolean);
      if (format) buch.einheit = einheitVon(format as Format);
      if (buch.einheit === '%') buch.gesamt = 100;
    }
  }
  if (!buch.einheit) {
    // Von Hand geschriebene Dokumente wie „- [ ] Kapitel 1 (Nr. 1–8)“ brauchen keine eigene Angabe.
    const stellen = zeilen.flatMap((z) => AUFGABE.exec(z)?.[4] ?? []), hat = (e: Einheit) => stellen.some((z) => zerlege(z, e).von !== null);
    if (hat('Nr.') && !hat('')) buch.einheit = 'Nr.';
  }
  const { einheit } = buch;
  // Lesezeiten aus der Zeit, als ein Zusatz am Zeilenende noch zum Titel zählte
  const ohneAnhang = (name: string) => zerlege(name, einheit).titel;
  for (; i < zeilen.length; i++) {
    const z = zeilen[i]!;
    if (/^\s*(```|~~~)/.test(z)) { zaun = !zaun; continue; }
    if (zaun) continue;
    const h = /^(#{1,6})\s+(.*?)\s*$/.exec(z);
    if (h) {
      const ebene = h[1]!.length;
      const runde = protokollEbene ? RUNDE.exec(h[2]!) : null;
      // „Durchgang 1“ darf man selbst darüberschreiben, neu ist erst der zweite.
      if (runde) { if (!/^Durchgang\s+1\b/.test(h[2]!)) { buch.runden.push({ ab: runde[1] ?? '', ganz: false, fertig: '', bewertung: 0, fazit: '', zeile: i }); buch.jetzt = []; } continue; }
      if (h[2] === PROTOKOLL) { protokollEbene = ebene; if (buch.runden[0]!.zeile < 0) buch.runden[0]!.zeile = i; nachProtokoll = buch.abschnitte.length > 0; }
      else if (!protokollEbene || ebene <= protokollEbene) { protokollEbene = 0; teil = h[2]!; }
      continue;
    }
    if (protokollEbene) {
      const s = SITZUNG.exec(z);
      const stelle = s && liesStelle(s[4]!);
      if (s && stelle !== undefined && !Number.isNaN(zeitpunkt(s[1]!, s[2]!)) && Number(s[3]) > 0 && Number(s[3]) <= 1440) {
        const runde = buch.runden.length - 1;
        const { kapitel: abschnitt, ...zone } = trenneZone(s[5]!.trim());
        const neu: Sitzung = { datum: s[1]!, zeit: s[2]!, minuten: Number(s[3]), seiten: stelle ?? null, abschnitt, zeile: i, ...zone, ...(runde ? { runde } : {}) };
        buch.sitzungen.push(neu);
        buch.jetzt.push(neu);
      } else if (/^\s*[-*+] /.test(z)) buch.fehlerhaft.push(z.trim());
      else {
        const x = RUNDE.exec(z.trim());
        if (x) Object.assign(buch.runden.at(-1)!, { ganz: !/^[^|]*nicht fertig/.test(z), fertig: x[1] ?? '', bewertung: x[2]?.length ?? 0, fazit: x[3]?.trim() ?? '' });
      }
      continue;
    }
    const a = AUFGABE.exec(z);
    if (!a) continue;
    const p = zerlege(a[4]!, einheit), { titel } = p;
    if (!titel || KEIN_KAPITEL.test(a[4]!)) continue;
    const basis = teil ? `${teil} › ${titel}` : titel;
    // Nach dem Protokoll legt das Plugin nie Kapitel an. Was dort schon Lesezeit hat, bleibt trotzdem eines.
    if (p.von === null && (AUFGABENTEIL.test(teil) || FRIST.test(a[4]!)
      || (nachProtokoll && !immer?.has(i) && !buch.sitzungen.some((s) => s.abschnitt === basis || ohneAnhang(s.abschnitt) === basis)))) continue;
    let n = gesehen.get(basis) ?? 0, id: string;
    do id = ++n > 1 ? `${basis} #${n}` : basis; while (ids.has(id));
    gesehen.set(basis, n);
    ids.add(id);
    const zeichen = a[2] === 'X' ? 'x' : a[2]!;
    buch.abschnitte.push({
      id, titel, teil, zeile: i, marken: liesMarken(p.anhang),
      status: (zeichen in STATUS ? zeichen : ' ') as Status,
      seiten: p.von !== null ? bereich(p.von, p.bis ?? p.von, einheit) : null,
    });
    if (p.ab && p.bis === null) nurAnfang.push(buch.abschnitte.at(-1)!);
  }
  for (const s of buch.sitzungen) if (!ids.has(s.abschnitt) && ids.has(ohneAnhang(s.abschnitt))) s.abschnitt = ohneAnhang(s.abschnitt);
  const anfaenge = buch.abschnitte.flatMap((a) => a.seiten?.von ?? []).sort((a, b) => a - b);
  const letzteRoemische = [...buch.abschnitte, ...buch.sitzungen].reduce((m, x) => (x.seiten && x.seiten.bis < 0 ? Math.max(m, x.seiten.bis) : m), -Infinity);
  buch.roemisch = Number.isFinite(letzteRoemische);
  for (const a of nurAnfang) {
    const von = a.seiten!.von;
    const naechster = anfaenge.find((x) => x > von);
    // Wie lang der Vorspann ist, sagt die erste arabische Seite nicht.
    if (von < 0 && !(naechster && naechster < 0)) a.seiten = { ...a.seiten!, bis: Math.max(von, letzteRoemische) };
    else if (naechster) a.seiten = { ...a.seiten!, bis: naechster - 1 };
    else {
      buch.endeOffen = !(buch.gesamt && buch.gesamt >= von);
      // Ohne Seitenzahl des Buchs geht das letzte Kapitel immer eine Seite weiter als gelesen, sonst wäre es nach der ersten Lesezeit fertig.
      const bis = buch.endeOffen ? buch.sitzungen.reduce((m, s) => Math.max(m, (s.seiten?.bis ?? 0) + 1), von) : buch.gesamt!;
      a.seiten = { ...a.seiten!, bis };
    }
  }
  return buch;
}

/** Stelle im Protokoll: null für „–“, undefined für Unlesbares. */
function liesStelle(text: string): Seiten | null | undefined {
  if (/^[–-]$/.test(text)) return null;
  const m = /^(S\.|Nr\.)? ?(\d+|[IVXLCD]+)(?:[–—-](\d+|[IVXLCD]+))?( %)?$/.exec(text);
  if (!m || !m[1] === !m[4]) return undefined;
  let von = liesZahl(m[2]!), bis = m[3] ? liesZahl(m[3]) : von;
  if (von > 0 && bis > 0 && bis < von) {
    // „S. 245–50“ heißt 245 bis 250, „S. 20–10“ ist verkehrt herum.
    const kurz = m[4] ? NaN : Number(m[2]!.slice(0, m[2]!.length - m[3]!.length) + m[3]);
    if (m[2]!.length === m[3]!.length || m[4]) [von, bis] = [bis, von];
    else if (kurz >= von) bis = kurz;
  }
  return Number.isNaN(von) || Number.isNaN(bis) ? undefined : bereich(von, bis, m[4] ? '%' : m[1] === 'Nr.' ? 'Nr.' : '');
}

const mitStatus = (zeile: string, status: Status) => zeile.replace(AUFGABE, (_, v, _s, n, r) => v + status + n + r);

/** Sucht den Abschnitt frisch im Text: Die Notiz kann inzwischen geändert worden sein. */
export function setzeStatus(text: string, id: string, status: Status): string {
  const a = parseBuch(text).abschnitte.find((x) => x.id === id);
  if (!a) throw new Error(tr`Kapitel nicht gefunden: ${id}`);
  const zeilen = text.split('\n');
  zeilen[a.zeile] = mitStatus(zeilen[a.zeile]!, status);
  return zeilen.join('\n');
}

const alsEintrag = (s: Sitzung) => `- ${s.datum} ${s.zeit} | ${s.minuten} min | ${seitenText(s.seiten)} | ${s.abschnitt}${vermerk(s)}`;

export function setzeMarken(text: string, id: string, marken: string[]): string {
  const { abschnitte, einheit } = parseBuch(text), a = abschnitte.find((x) => x.id === id);
  if (!a) throw new Error(tr`Kapitel nicht gefunden: ${id}`);
  const zeilen = text.split('\n'), z = zeilen[a.zeile]!.trimEnd(), { anhang } = zerlege(AUFGABE.exec(z)![4]!, einheit);
  zeilen[a.zeile] = z.slice(0, z.length - anhang.length).trimEnd() + mitMarken(anhang, marken);
  return zeilen.join('\n');
}

/** Nachgetragenes von früher gehört zum Durchgang, der damals lief. Mit der Uhr Gelesenes immer zum laufenden: Nach einem Flug nach Westen kann es ein Datum davor haben. */
const rundeZu = (buch: Buch, s: Sitzung, gestoppt: boolean) => (gestoppt ? buch.runden.length - 1 : buch.runden.reduce((n, r, i) => (r.ab <= s.datum ? i : n), 0));

export function trageEin(text: string, s: Sitzung, gestoppt = false): string {
  const buch = parseBuch(text);
  if (buch.runden.length < 2) return haengeAn(text, PROTOKOLL, alsEintrag(s));
  return haengeEin(text.split('\n'), buch.runden[rundeZu(buch, s, gestoppt)]!.zeile, alsEintrag(s));
}
/** Steht genau diese Lesezeit schon im Protokoll? */
export const steht = (text: string, s: Sitzung) => parseBuch(text).sitzungen.some((x) => alsEintrag(x) === alsEintrag(s));

/** Überschriften mit ihrer Zeile. In Codeblöcken ist # keine Überschrift. */
function koepfe(zeilen: string[]): { i: number; name: string }[] {
  let zaun = false;
  return zeilen.flatMap((z, i) => {
    if (/^\s*(```|~~~)/.test(z)) zaun = !zaun;
    const h = zaun ? null : /^#{1,6}\s+(.*?)\s*$/.exec(z);
    return h ? [{ i, name: h[1]! }] : [];
  });
}

/** Hängt eine Zeile an den Abschnitt mit dieser Überschrift an und legt ihn bei Bedarf an. */
export function haengeAn(text: string, ueberschrift: string, eintrag: string): string {
  const zeilen = text.split('\n'), start = koepfe(zeilen).find((x) => x.name === ueberschrift)?.i;
  return start === undefined ? `${text.trimEnd()}\n\n## ${ueberschrift}\n\n${eintrag}\n` : haengeEin(zeilen, start, eintrag);
}

/** Ans Ende des Abschnitts ab Zeile `start`. Auch das Ergebnis eines Durchgangs beendet ihn. */
function haengeEin(zeilen: string[], start: number, eintrag: string): string {
  const grenze = zeilen.findIndex((z, i) => i > start && ERGEBNIS.test(z));
  const ende = Math.min(koepfe(zeilen).find((x) => x.i > start)?.i ?? zeilen.length, grenze < 0 ? Infinity : grenze);
  let ziel = ende;
  while (ziel > start + 1 && !zeilen[ziel - 1]!.trim()) ziel--;
  zeilen.splice(ziel, 0, ...(ziel === start + 1 ? ['', eintrag] : [eintrag]));
  const neu = zeilen.join('\n');
  return neu.endsWith('\n') ? neu : `${neu}\n`;
}

/**
 * Beginnt das Buch von vorne: Alles Gelesene steht wieder auf offen, das bisherige Ergebnis kommt ins Protokoll.
 * „nochmal lesen“ bleibt stehen, sonst wäre die Liste zum Wiederholen weg.
 */
export function neueRunde(text: string, heute: string, bisher: { fertig: string; bewertung: number; fazit: string; stand?: Stand }): string {
  const buch = parseBuch(text), n = buch.runden.length, zeilen = text.trimEnd().split('\n');
  for (const a of buch.abschnitte) if (a.status !== '>') zeilen[a.zeile] = mitStatus(zeilen[a.zeile]!, ' ');
  if (buch.runden[0]!.zeile < 0) buch.runden[0]!.zeile = zeilen.push('', `## ${PROTOKOLL}`) - 1;
  const tiefe = (i: number) => /^#+/.exec(zeilen[i]!)![0].length, ebene = tiefe(buch.runden[0]!.zeile), ab = buch.runden.at(-1)!.zeile;
  let ende = koepfe(zeilen).find((x) => x.i > ab && tiefe(x.i) <= ebene)?.i ?? zeilen.length;
  while (!zeilen[ende - 1]!.trim()) ende--;
  const { fertig, bewertung, fazit, stand } = bisher;
  const ergebnis = [`Durchgang ${n}${fertig ? `, fertig am ${fertig}` : stand === 'Fertig' ? ', fertig gelesen' : ', nicht fertig gelesen'}`, bewertung ? '★'.repeat(bewertung) + '☆'.repeat(5 - bewertung) : '', fazit.replace(/\s+/g, ' ').trim()].filter(Boolean).join(' | ');
  zeilen.splice(ende, 0, '', ergebnis, '', `${'#'.repeat(Math.min(6, ebene + 1))} Durchgang ${n + 1}, begonnen am ${heute}`);
  const neu = zeilen.join('\n');
  return neu.endsWith('\n') ? neu : `${neu}\n`;
}

export interface Buchdaten extends Partial<Verlagsangaben> { titel?: string; autor?: string; isbn?: string; seiten?: number | null; titelbild?: string; themen?: string[]; format?: Format; doi?: string; werkart?: string }

/** `spanne`: Seiten eines Aufsatzes in der Zeitschrift oder im Sammelband. */
export function neueNotiz(gliederung: string, angaben: Buchdaten = {}, spanne: Seiten | null = null): string {
  const daten = spanne ? { ...angaben, seiten: spanne.bis > 0 ? spanne.bis : null } : angaben;
  const { format, seiten } = daten;
  const einheit = einheitVon(format ?? 'Buch');
  // JSON-Zeichenketten sind gültiges YAML; so stören Doppelpunkte und Anführungszeichen nicht.
  const felder = Object.entries({ ...daten, seiten: einheit === '%' ? null : seiten, format: einheit ? format : null }).filter(([, v]) => (Array.isArray(v) ? v.length : v))
    .map(([n, v]) => `${einheit && n === 'seiten' ? 'nummern' : n}: ${JSON.stringify(v)}`);
  const zeilen = ['---', 'lesebuch: true', ...felder, '---', ''];
  const inhalt = liesInhalt(gliederung, einheit, seiten);
  if (inhalt.zeilen.length) zeilen.push(...inhalt.zeilen.map((z) => alsZeile(z, einheit)));
  else if (daten.werkart) zeilen.push(`- [ ] ${GANZER}${spanne ? ` (${seitenText(spanne)})` : ''}`);
  else zeilen.push(`- [ ] ${GANZES} (ab ${ort(1, einheit)})`);
  return `${zeilen.join('\n').replace(/\n{3,}/g, '\n\n')}\n\n## ${PROTOKOLL}\n`;
}

// ---------- Inhaltsverzeichnis ----------

const GANZES = 'Ganzes Buch', GANZER = 'Ganzer Aufsatz', UNGETEILT = [GANZES, GANZER], VORSPANN = 'Vorspann';
interface Inhaltszeile { teil: boolean; titel: string; von: number | null; bis: number | null }
export interface Inhalt { zeilen: Inhaltszeile[]; ende: number | null; hinweise: string[] }

// „Teil II“ und „Johannes Paul II“ sind Titel, „Vorwort IX“ ist eine Seitenzahl.
const ZAEHLWORT = /(?:^|\s)(?:Teil|Band|Buch|Kapitel|Abschnitt|Abteilung|Artikel|Stufe|Part|Book|Chapter|Volume|Vol\.|Kap\.|Bd\.|Paul|Pius|Leo|Benedikt|Gregor|Innozenz|Urban|Karl|Ludwig|Friedrich|Wilhelm|Heinrich|Otto)$/i;
const TRENNER = '[\\s.…·_,]+';
const AM_ENDE = {
  zahl: new RegExp(`^(.*\\p{L}.*?)${TRENNER}(\\d{1,4})$`, 'u'),
  // Bereiche nur bei Randnummern und römischen Seiten: „Die Jahre 1933-1945“ ist ein Titel.
  nummern: new RegExp(`^(.*?\\p{L}.*?)${TRENNER}(?:Nr\\.\\s*)?(\\d{1,4})(?:\\s*[–—-]\\s*(\\d{1,4}))?$`, 'u'),
  roemisch: new RegExp(`^(.*?\\p{L}.*?)${TRENNER}((?:S\\.|Seite|p\\.|page)\\s*)?([IVXLCD]+|[ivxlcd]+)(?:\\s*[–—-]\\s*([IVXLCD]+|[ivxlcd]+))?$`, 'u'),
};

// Punkte oder „S.“ davor: Das ist sicher eine Seitenzahl, keine Jahreszahl im Titel.
/** „Ende 243“: So weit zählt das Buch. */
const ENDE = /^(?:ende|end)$/i;
const SICHER = /(?:[.…·_]\s*){2,}\d+$|\b(?:S\.|Seite|Nr\.|p\.|page|no\.)\s*\d+$|\)$/;
/** Liest abgetippte oder eingefügte Inhaltsverzeichnisse: „Christologie ..... 301“. `gesamt` ist die letzte Seite des Buchs. */
export function liesInhalt(text: string, einheit: Einheit = '', gesamt: number | null = null): Inhalt {
  const r: Inhalt = { zeilen: [], ende: null, hinweise: [] };
  const grenze = Number(/^[-*+\s]*(?:ende|end)[\s.…]+(\d{1,4})\s*$/im.exec(text)?.[1]) || (einheit === '%' ? 100 : gesamt);
  const kette: { titel: string; von: number }[] = [];
  let letzte = -Infinity, vorspannOffen = '';
  const lies = (z: string): { titel: string; von: number; bis: number | null } | null => {
    const p = liesOrt(z, einheit);
    if (p) return p;
    if (einheit === 'Nr.') {
      const m = AM_ENDE.nummern.exec(z);
      return m && { titel: m[1]!.trim(), von: Number(m[2]), bis: m[3] ? Number(m[3]) : null };
    }
    const m = AM_ENDE.zahl.exec(z.replace(/,?\s+(?:S\.|Seite|p\.|page)\s*(\d+)$/, ' $1'));
    if (m) return { titel: m[1]!.trim(), von: Number(m[2]), bis: null };
    const x = einheit ? null : AM_ENDE.roemisch.exec(z);
    if (!x) return null;
    const von = liesZahl(x[3]!), bis = x[4] ? liesZahl(x[4]) : null, titel = x[1]!.trim();
    if (Number.isNaN(von) || Number.isNaN(bis)) return null;
    // Ohne „S.“ davor zählt es nur vor der ersten arabischen Seite und nicht nach Wörtern wie „Teil“.
    return x[2] || (letzte <= 0 && !ZAEHLWORT.test(titel) && !/^[lcd]$/i.test(x[3]!)) ? { titel, von, bis } : null;
  };
  for (const roh of text.split(/\r?\n/)) {
    let z = roh.trim().replace(/^[-*+]\s+(\[.\]\s+)?/, '');
    if (!z || z.startsWith('```')) continue; // Codeblock aus einer kopierten Antwort
    // „Die Taufe 190?“: beim Scannen schlecht lesbare Seitenzahl
    const unsicher = /\s\d{1,4}\?$/.test(z) && !z.startsWith('#');
    if (unsicher) z = z.slice(0, -1);
    if (einheit === '%') z = z.replace(/(\d)\s*%$/, '$1');
    // „13 f.“ und „13ff.“ meinen die Seite 13.
    else z = z.replace(/(\d)(?:\s+ff?\.?|ff?\.)$/, '$1');
    if (z.startsWith('#')) { r.zeilen.push({ teil: true, titel: z.replace(/^#+\s*/, ''), von: null, bis: null }); continue; }
    let { titel, von, bis } = lies(z) ?? { titel: z, von: null, bis: null };
    const zuHoch = !!von && !!grenze && von > grenze && !ENDE.test(titel);
    if (zuHoch && !SICHER.test(z)) {
      r.hinweise.push(tr`„${z}“: ${von} liegt hinter der letzten ${einheit === 'Nr.' ? tr('Nummer') : tr('Seite')} (${grenze}) und zählt darum zum Titel. Schreib die richtige Zahl dahinter.`);
      r.zeilen.push({ teil: false, titel: z, von: null, bis: null });
      continue;
    }
    if (ENDE.test(titel) && von && von > 0) { r.ende = von; continue; }
    // Bei E-Books und Hörbüchern sind Kapitel ohne Angabe der Normalfall.
    if (von === null && einheit === '%') { r.zeilen.push({ teil: false, titel, von, bis }); continue; }
    if (von === null) r.hinweise.push(tr`„${titel}“ hat keine ${einheit ? tr('Nummer') : tr('Seitenzahl')}.`);
    else if (zuHoch) r.hinweise.push(tr`„${titel}“ beginnt hinter dem Ende des Buchs (${ortText(von, einheit)} von ${grenze}). Stimmt die Zahl?`);
    else if (von < letzte) {
      const vor = kette.at(-1), davor = kette.at(-2);
      // Passt die Zahl zum vorletzten Kapitel, tanzt nicht dieses aus der Reihe, sondern das letzte.
      if (vor && von > 0 && (!davor || davor.von <= von)) r.hinweise.push(tr`„${vor.titel}“ passt nicht in die Reihe (${ortText(kette.pop()!.von, einheit)}, danach kommt ${ortText(von, einheit)}). Stimmt die Zahl?`);
      else r.hinweise.push(tr`„${titel}“ beginnt vor dem Kapitel darüber (${ortText(von, einheit)}). Stimmt die Zahl?`);
    }    else if (unsicher) r.hinweise.push(tr`„${titel}“: Seite ${von} war schlecht lesbar. Bitte im Buch prüfen.`);
    if (von) {
      if (!zuHoch && (!kette.length || kette.at(-1)!.von <= von)) kette.push({ titel, von });
      if (von < 0 || kette.at(-1)?.von === von) letzte = von;
      vorspannOffen = von < 0 ? (bis === null ? titel : '') : vorspannOffen;
      if (von > 0 && vorspannOffen) {
        r.hinweise.push(tr`Das Ende von „${vorspannOffen}“ fehlt. Schreib zum Beispiel „${vorspannOffen} IX–XVIII“.`);
        vorspannOffen = '';
      }
    }
    r.zeilen.push({ teil: false, titel, von, bis });
  }
  return r;
}

const stelleText = (von: number | null, bis: number | null, e: Einheit) => (!von ? '' : bis !== null && bis >= von ? ` (${spanne(von, bis, e)})` : ` (ab ${ort(von, e)})`);
const alsZeile = (z: Inhaltszeile, einheit: Einheit) => (z.teil ? `\n## ${z.titel}\n` : `- [ ] ${z.titel}${stelleText(z.von, z.bis, einheit)}`);

/** Eine Zeile beim Umbauen der Notiz. `alt` ist ihre frühere Nummer und fehlt bei neuen. */
interface Zeile { text: string; alt?: number }
const alsZeilen = (text: string): Zeile[] => text.split('\n').map((x, alt) => ({ text: x, alt }));
/** Kapitel nach dem Protokoll bleiben welche, auch wenn ihr Name dort noch nicht nachgezogen ist. */
const liesZeilen = (vorher: Buch, zeilen: Zeile[]) => {
  const alt = new Set(vorher.abschnitte.map((a) => a.zeile));
  return parseBuch(zeilen.map((z) => z.text).join('\n'), new Set(zeilen.flatMap((z, i) => (z.alt !== undefined && alt.has(z.alt) ? i : []))));
};

/**
 * Zieht Kapitelnamen im Leseprotokoll nach, wenn Kapitel umbenannt, gelöscht oder davor eingefügt wurden. Zugeordnet wird über die Zeile.
 * Bricht ab, bevor Lesezeit bei einem fremden Kapitel landet.
 */
function zieheNach(vorher: Buch, zeilen: Zeile[]): { text: string; ids: Map<string, string> } {
  const wo = new Map(zeilen.flatMap((z, i): [number, number][] => (z.alt === undefined ? [] : [[z.alt, i]])));
  const je = new Map(liesZeilen(vorher, zeilen).abschnitte.map((a) => [a.zeile, a.id])), vergeben = new Set(je.values());
  const ids = new Map<string, string>(), weg = new Set<string>();
  const verschwunden = (i: number) => new Error(tr`„${AUFGABE.exec(zeilen[i]!.text)?.[4] ?? ''}“ zählt so nicht mehr als Kapitel. Bitte anders benennen: ohne Frist wie 📅, ohne #aufgabe und nicht unter einer Überschrift wie „Aufgaben“.`);
  for (const a of vorher.abschnitte) {
    const i = wo.get(a.zeile);
    if (i === undefined) { weg.add(a.id); continue; }
    const id = je.get(i);
    if (!id) throw verschwunden(i);
    ids.set(a.id, id);
  }
  for (const s of vorher.sitzungen) {
    // Zeit eines gelöschten Kapitels soll nicht einem gleichnamigen zufallen.
    const ziel = ids.get(s.abschnitt) ?? (weg.has(s.abschnitt) && vergeben.has(s.abschnitt) ? `${s.abschnitt} (gelöscht)` : s.abschnitt);
    if (ziel === s.abschnitt) continue;
    const z = zeilen[wo.get(s.zeile!)!]!;
    const roh = SITZUNG.exec(z.text)![5]!, { zone } = trenneZone(roh.trim());
    z.text = z.text.slice(0, z.text.length - roh.length) + ziel + (zone === undefined ? '' : ` | ${zonenname(zone)}`) + (BLOCK_ID.exec(roh)?.[0] ?? '').trimEnd();
  }
  const text = zeilen.map((z) => z.text).join('\n');
  const nachher = new Map(parseBuch(text).abschnitte.map((a) => [a.zeile, a.id]));
  for (const a of vorher.abschnitte) {
    const i = wo.get(a.zeile);
    if (i !== undefined && nachher.get(i) !== ids.get(a.id)) throw verschwunden(i);
  }
  return { text, ids };
}

const einzug = (z: string) => /^\s*/.exec(z)![0];
/** Ende der eingerückten Zeilen, die zur Zeile `i` gehören. */
function endeDerNotizen(zeilen: Zeile[], i: number, mitKapiteln = false): number {
  let ende = i + 1;
  for (let j = ende; j < zeilen.length; j++) {
    const { text } = zeilen[j]!;
    if (!text.trim()) continue;
    if (einzug(text).length <= einzug(zeilen[i]!.text).length || (!mitKapiteln && AUFGABE.test(text))) break;
    ende = j + 1;
  }
  return ende;
}

/** Eigene Unterpunkte eines wegfallenden Kapitels bleiben stehen, gehören danach aber nicht zum Kapitel darüber. */
function rueckeAus(zeilen: Zeile[], i: number) {
  const vorn = einzug(zeilen[i]!.text), kinder = zeilen.slice(i + 1, endeDerNotizen(zeilen, i, true)).filter((x) => x.text.trim());
  const tiefe = Math.min(...kinder.map((x) => einzug(x.text).length));
  for (const x of kinder) x.text = vorn + x.text.slice(tiefe);
}

/** Neue Seiten für einen Aufsatz ohne eigene Kapitel. */
export function setzeSpanne(text: string, spanne: Seiten | null): string {
  const { abschnitte: [a, ...mehr], einheit } = parseBuch(text);
  if (!a || mehr.length || !UNGETEILT.includes(a.titel) || seitenText(a.seiten) === seitenText(spanne)) return text;
  const zeilen = text.split('\n');
  zeilen[a.zeile] = zeilen[a.zeile]!.replace(AUFGABE, (_, v, st, n, inhalt) => `${v}${st}${n}${a.titel}${spanne ? ` (${seitenText(spanne)})` : ''}${zerlege(inhalt, einheit).anhang}`);
  return zeilen.join('\n');
}

/** Ergänzt Kapitel in einer bestehenden Notiz an der richtigen Stelle. Vorhandenes bleibt unberührt. */
export function ergaenzeKapitel(text: string, eingabe: string): string {
  const buch = parseBuch(text), zeilen = alsZeilen(text);
  fuegeKapitelEin(buch, zeilen, liesInhalt(eingabe, buch.einheit, buch.gesamt).zeilen);
  return zieheNach(buch, zeilen).text;
}

function fuegeKapitelEin(vorher: Buch, zeilen: Zeile[], neu: Inhaltszeile[]) {
  if (!neu.some((z) => !z.teil)) return;
  const buch = liesZeilen(vorher, zeilen), { einheit } = buch;
  const ganzes = buch.abschnitte.length === 1 && UNGETEILT.includes(buch.abschnitte[0]!.titel) ? buch.abschnitte[0]! : null;
  if (!buch.abschnitte.length || ganzes) return ersetzeGanzes(buch, zeilen, neu, ganzes);
  const texte = () => zeilen.map((z) => z.text);
  let teil: string | null = null;
  for (const z of neu) {
    if (z.teil) { teil = z.titel === PROTOKOLL ? null : z.titel; continue; }
    const da = liesZeilen(vorher, zeilen).abschnitte, imTeil = teil === null ? da : da.filter((a) => a.teil === teil);
    if ((z.von ? da : imTeil).some((a) => a.titel === z.titel && (!z.von || a.seiten?.von === z.von))) continue;
    const protokoll = koepfe(texte()).find((x) => x.name === PROTOKOLL)?.i ?? zeilen.length;
    // Ohne Seite zählt ein Kapitel nur vor dem Protokoll.
    const davor = (unter: Abschnitt[]) => (z.von ? unter.filter((a) => a.seiten && a.seiten.von <= z.von!).sort((a, b) => a.seiten!.von - b.seiten!.von).at(-1)
      : unter.filter((a) => a.zeile < protokoll).at(-1) ?? unter.at(-1));
    if (teil !== null && !imTeil.length) {
      const kopf = koepfe(texte()).find((x) => x.name === teil)?.i;
      if (kopf !== undefined) { zeilen.splice(kopf + 1, 0, { text: '' }, { text: alsZeile(z, einheit) }); continue; }
      // Hinter dem ganzen Teil, sonst wanderten dessen übrige Kapitel in den neuen.
      let i = da.indexOf(davor(da) ?? da[0]!);
      while (da[i + 1] && da[i + 1]!.teil === da[i]!.teil) i++;
      const stelle = endeDerNotizen(zeilen, da[i]!.zeile);
      zeilen.splice(stelle, 0, ...['', `## ${teil}`, '', alsZeile(z, einheit), ...(zeilen[stelle]?.text.trim() ? [''] : [])].map((x) => ({ text: x })));
      continue;
    }
    const a = davor(imTeil), nach = a ?? imTeil[0]!;
    zeilen.splice(a ? endeDerNotizen(zeilen, a.zeile) : nach.zeile, 0, { text: einzug(zeilen[nach.zeile]!.text) + alsZeile(z, einheit) });
  }
}

/** Die ersten Kapitel eines Buchs. Status und Zusätze von „Ganzes Buch“ oder „Ganzer Aufsatz“ gehen auf sie über. */
function ersetzeGanzes(buch: Buch, zeilen: Zeile[], neu: Inhaltszeile[], ganzes: Abschnitt | null) {
  const { einheit, sitzungen } = buch;
  const erste = Math.min(...neu.flatMap((z) => (z.von && z.von > 0 ? z.von : [])));
  // Schon Gelesenes vor dem ersten Kapitel (Vorwort) soll zugeordnet bleiben.
  if (Number.isFinite(erste) && sitzungen.some((s) => s.seiten && s.seiten.von > 0 && s.seiten.von < erste)) neu = [{ teil: false, titel: VORSPANN, von: Math.max(1, ganzes?.seiten?.von ?? 1), bis: null }, ...neu];
  const anhang = ganzes ? zerlege(AUFGABE.exec(zeilen[ganzes.zeile]!.text)![4]!, einheit).anhang : '';
  const fertig = !!ganzes && (ganzes.status === 'x' || ganzes.status === '>');
  let fremd = anhang.replace(EIGENE, '');
  const block = neu.flatMap((z) => {
    if (z.teil) return ['', `## ${z.titel}`, ''];
    const zeile = alsZeile(z, einheit).replace('[ ]', `[${fertig ? ganzes.status : ' '}]`) + mitMarken(fremd, ganzes?.marken ?? []);
    fremd = '';
    return [zeile];
  }).filter((z, i, alle) => z || alle[i + 1]);
  const stelle = ganzes?.zeile ?? koepfe(zeilen.map((z) => z.text)).find((x) => x.name === PROTOKOLL)?.i ?? zeilen.length;
  const amEnde = !ganzes && stelle === zeilen.length;
  if (!block[0] && (amEnde || !zeilen[stelle - 1]?.text.trim())) block.shift();
  if (amEnde) {
    while (zeilen.length && !zeilen.at(-1)!.text.trim()) zeilen.pop();
    zeilen.push(...['', ...block, ''].map((text) => ({ text })));
    return;
  }
  if (ganzes) rueckeAus(zeilen, stelle);
  zeilen.splice(stelle, ganzes ? 1 : 0, ...[...block, ...(ganzes ? [] : [''])].map((text) => ({ text })));
  if (!ganzes || fertig) return;
  const nachher = parseBuch(zeilen.map((z) => z.text).join('\n'));
  for (const a of nachher.abschnitte) {
    const teil = abdeckung(a, buch.jetzt);
    if (teil && a.status === ' ') zeilen[a.zeile]!.text = mitStatus(zeilen[a.zeile]!.text, teil === 1 ? 'x' : '/');
  }
}

/** Eine Zeile im Dialog „Bearbeiten“; id null heißt neu. */
export interface KapitelEdit { id: string | null; titel: string; von: number | null; weg: boolean }

/**
 * Ändert Kapitel und zieht umbenannte Namen im Leseprotokoll nach. Status und feste Bereiche bleiben erhalten.
 * `teile` ordnet alten Überschriften neue zu. `ids` sagt, wie die Kapitel jetzt heißen.
 */
export function bearbeiteKapitel(text: string, kapitel: KapitelEdit[], teile: Map<string, string>): { text: string; ids: Map<string, string> } {
  const buch = parseBuch(text), { abschnitte: vorher, einheit } = buch;
  const zeilen = alsZeilen(text), koepfeVorher = koepfe(text.split('\n')), weg = new Set<number>();
  for (const a of vorher) {
    const kopf = teile.has(a.teil) && koepfeVorher.filter((x) => x.i < a.zeile).at(-1);
    if (kopf) zeilen[kopf.i]!.text = zeilen[kopf.i]!.text.replace(/^(#{1,6}\s+).*$/, (_, h) => h + teile.get(a.teil)!);
    const z = zeilen[a.zeile]!, e = kapitel.find((x) => x.id === a.id);
    if (e?.weg) {
      weg.add(a.zeile);
      rueckeAus(zeilen, a.zeile);
      continue;
    }
    if (!e || (e.titel === a.titel && e.von === (a.seiten?.von ?? null))) continue;
    const alt = AUFGABE.exec(z.text)!, { bis, anhang } = zerlege(alt[4]!, einheit);
    z.text = `${alt[1]}${alt[2]}${alt[3]}${e.titel}${stelleText(e.von, bis, einheit)}${anhang}`;
  }
  const neu = zeilen.filter((z) => !weg.has(z.alt!));
  fuegeKapitelEin(buch, neu, kapitel.filter((x) => !x.id && !x.weg).map((x) => ({ teil: false, titel: x.titel, von: x.von, bis: null })));
  return zieheNach(buch, neu);
}

// ---------- Auswertung ----------

export interface Wert {
  abschnitt: Abschnitt; minuten: number; sitzungen: number;
  /** Minuten auf den Seiten des Kapitels, auch wenn sie bei einem anderen zählen, das dieselben Seiten hat */
  aufSeiten: number;
  zuletzt: string; anteil: number;
  /** Seiten, die nur bei diesem Kapitel zählen, und wie viele davon gelesen sind. Bei verschachtelten Kapiteln gehören sie dem innersten. */
  gewicht: number; gelesen: number;
  /** Status, der gilt. In der Notiz kann noch „offen“ stehen, wenn Lesezeiten dort direkt eingefügt wurden. */
  stand: Status;
  /** Status laut Protokoll des laufenden Durchgangs, „offen“ ohne Lesezeit */
  auto: Status;
}

/** „gelesen“ und „nochmal lesen“ aus der Notiz gehen vor, sonst zählt das Protokoll. */
export const wirksam = (status: Status, auto: Status): Status => (status === 'x' || status === '>' || auto === ' ' ? status : auto);

/** Von Hand oder durch Lesen abgehakt. „nochmal lesen“ heißt gelesen, stammt in einem neuen Durchgang aber noch vom vorigen. */
export const abgehakt = (buch: Buch, a: Abschnitt) => a.status === 'x' || (a.status === '>' && buch.runden.length < 2);
/** Wie viel von einem Kapitel im laufenden Durchgang gelesen ist, 0 bis 1. */
export function gelesen(buch: Buch, a: Abschnitt): number {
  if (abgehakt(buch, a)) return 1;
  if (a.status === '>' && !a.seiten) return buch.jetzt.some((s) => s.abschnitt === a.id) ? 1 : 0;
  return abdeckung(a, buch.jetzt);
}

/** Status nach „nicht mehr wiederholen“. In einem neuen Durchgang stammt „nochmal lesen“ vom vorigen, gelesen ist das Kapitel damit noch nicht. */
export function ohneWiederholen(buch: Buch, a: Abschnitt): Status {
  const wie = gelesen(buch, a);
  return wie === 1 ? 'x' : wie ? '/' : ' ';
}

/** Aufsteigend und ohne Überschneidung. Gerechnet wird mit Bereichen, damit ein Tippfehler wie „S. 1–99999999“ nichts lahmlegt. */
interface Bereich { von: number; bis: number }
function vereint(bereiche: (Bereich | null)[]): Bereich[] {
  const r: Bereich[] = [];
  for (const s of bereiche.flatMap((x) => x ?? []).sort((a, b) => a.von - b.von)) {
    const l = r.at(-1);
    if (l && s.von <= l.bis + 1) l.bis = Math.max(l.bis, s.bis);
    else r.push({ von: s.von, bis: s.bis });
  }
  return r;
}
const gelesenJe = new WeakMap<Sitzung[], Bereich[]>();
const gelesene = (sitzungen: Sitzung[]) => {
  const r = gelesenJe.get(sitzungen) ?? vereint(sitzungen.map((s) => s.seiten));
  gelesenJe.set(sitzungen, r);
  return r;
};
const seitenIn = (gelesen: Bereich[], von: number, bis: number) =>
  gelesen.reduce((n, x) => n + Math.max(0, Math.min(bis, x.bis) - Math.max(von, x.von) + 1), 0);
/** Erste Seite im Bereich, die noch nicht gelesen ist. */
function ungelesen(gelesen: Bereich[], von: number, bis: number): number | null {
  for (const x of gelesen) if (x.von <= von && von <= x.bis) von = x.bis + 1;
  return von <= bis ? von : null;
}

/** Anteil der Seiten, die im Protokoll stehen, unabhängig vom Status. Doppelt gelesene zählen einmal. */
export const abdeckung = (a: Abschnitt, sitzungen: Sitzung[]) =>
  (a.seiten ? seitenIn(gelesene(sitzungen), a.seiten.von, a.seiten.bis) / seitenzahl(a.seiten) : 0);

/**
 * Wie oft ein Kapitel ganz gelesen wurde und wann zuletzt, über alle Durchgänge. Je Mal zählt jede Seite einmal.
 * `anteil` ist, was vom nächsten Mal schon gelesen ist. Ohne Seitenangabe beim Kapitel gilt jede Lesezeit als ganz.
 */
export function malGelesen(buch: Buch, a: Abschnitt): { mal: number; zuletzt: string; anteil: number } {
  let mal = 0, zuletzt = '', da: Bereich[] = [];
  for (const s of nachZeit(buch.sitzungen)) {
    if (a.seiten) {
      da = vereint([...da, s.seiten]);
      if (ungelesen(da, a.seiten.von, a.seiten.bis) !== null) continue;
    } else if (s.abschnitt !== a.id) continue;
    mal++;
    da = [];
    if (s.datum > zuletzt) zuletzt = s.datum;
  }
  return { mal, zuletzt, anteil: a.seiten ? seitenIn(da, a.seiten.von, a.seiten.bis) / seitenzahl(a.seiten) : 0 };
}

/** Das Buch in Stücken mit denselben Kapiteln: Bei Ober- und Unterkapiteln liegen mehrere übereinander. */
interface Stueck { von: number; bis: number; kapitel: Abschnitt[]; innerstes: Abschnitt }
const gemerkt = new WeakMap<Abschnitt[], Stueck[]>();
function stuecke(abschnitte: Abschnitt[]): Stueck[] {
  let r = gemerkt.get(abschnitte);
  if (r) return r;
  const mit = abschnitte.filter((a) => a.seiten);
  const grenzen = [...new Set(mit.flatMap((a) => [a.seiten!.von, a.seiten!.bis + 1]))].sort((a, b) => a - b);
  r = grenzen.slice(0, -1).flatMap((von, i) => {
    const bis = grenzen[i + 1]! - 1, kapitel = mit.filter((a) => a.seiten!.von <= von && bis <= a.seiten!.bis);
    return kapitel.length ? { von, bis, kapitel, innerstes: kapitel.reduce((x, a) => (a.seiten!.von >= x.seiten!.von ? a : x)) } : [];
  });
  gemerkt.set(abschnitte, r);
  return r;
}

/** Zählt jede Seite einmal, beim innersten Kapitel. Ein gelesenes Oberkapitel schließt seine Unterkapitel ein. */
export function zaehleSeiten(buch: Buch, abschnitte = buch.abschnitte, sitzungen = buch.jetzt, fertig = (a: Abschnitt) => abgehakt(buch, a)): Map<Abschnitt, { seiten: number; gelesen: number }> {
  const r = new Map(abschnitte.map((a) => [a, { seiten: 0, gelesen: 0 }])), protokoll = gelesene(sitzungen);
  for (const { von, bis, kapitel, innerstes } of stuecke(abschnitte)) {
    const x = r.get(innerstes)!, n = bis - von + 1;
    x.seiten += n;
    x.gelesen += kapitel.some(fertig) ? n : seitenIn(protokoll, von, bis);
  }
  return r;
}

/**
 * Verteilt eine Sitzung nach Seiten auf die Abschnitte. Eine Seite gehört zuerst dem Abschnitt,
 * bei dem die Sitzung eingetragen ist, sonst dem, in dessen Bereich sie liegt.
 * Seiten außerhalb aller Abschnitte bleiben beim eingetragenen Abschnitt.
 */
export function verteile(buch: Buch, s: Sitzung): Map<string, { seiten: number; minuten: number }> {
  const eigen = buch.abschnitte.find((a) => a.id === s.abschnitt);
  const r = new Map<string, { seiten: number; minuten: number }>();
  if (!s.seiten || (eigen && !eigen.seiten)) {
    if (eigen) r.set(eigen.id, { seiten: seitenzahl(s.seiten), minuten: s.minuten });
    return r;
  }
  const je = s.minuten / seitenzahl(s.seiten);
  const gib = (id: string | undefined, n: number) => {
    if (!id || n <= 0) return;
    const x = r.get(id) ?? { seiten: 0, minuten: 0 };
    r.set(id, { seiten: x.seiten + n, minuten: x.minuten + n * je });
  };
  let rest = seitenzahl(s.seiten);
  for (const x of stuecke(buch.abschnitte)) {
    const n = Math.max(0, Math.min(s.seiten.bis, x.bis) - Math.max(s.seiten.von, x.von) + 1);
    gib((eigen && x.kapitel.includes(eigen) ? eigen : x.innerstes).id, n);
    rest -= n;
  }
  gib(eigen?.id, rest);
  return r;
}

export function werte(buch: Buch): Wert[] {
  const je = zaehleSeiten(buch), mit = [...je.values()].filter((x) => x.seiten);
  // Abschnitte ohne Seitenangabe zählen so viel wie ein durchschnittlicher.
  const ersatz = mit.length ? mit.reduce((n, x) => n + x.seiten, 0) / mit.length : 1;
  const verteilt = buch.sitzungen.map((s) => ({ s, auf: verteile(buch, s) }));
  const angefangen = new Set(buch.jetzt.flatMap((s) => [...beruehrt(buch, s)]));
  return buch.abschnitte.map((a) => {
    const auto: Status = abdeckung(a, buch.jetzt) === 1 ? 'x' : angefangen.has(a.id) ? '/' : ' ';
    const eigene = verteilt.filter((x) => x.auf.has(a.id)), wie = gelesen(buch, a);
    return {
      abschnitt: a, sitzungen: eigene.length,
      minuten: eigene.reduce((n, x) => n + x.auf.get(a.id)!.minuten, 0),
      aufSeiten: a.seiten ? buch.sitzungen.reduce((n, s) => n + (s.seiten ? (s.minuten * seitenIn([s.seiten], a.seiten!.von, a.seiten!.bis)) / seitenzahl(s.seiten) : 0), 0) : 0,
      zuletzt: letzteSitzung(eigene.map((x) => x.s), () => true)?.datum ?? '',
      auto, stand: wirksam(a.status, auto), anteil: wie, gewicht: a.seiten ? je.get(a)!.seiten : ersatz, gelesen: a.seiten ? je.get(a)!.gelesen : ersatz * wie,
    };
  });
}

/** Kapitel, auf die eine Sitzung fällt, samt den Oberkapiteln, in denen sie liegen, und den gelesenen Unterkapiteln darin. */
function beruehrt(buch: Buch, s: Sitzung): Set<string> {
  const innen = new Set(verteile(buch, s).keys()), r = new Set(innen);
  for (const { seiten: t } of buch.abschnitte.filter((a) => a.seiten && innen.has(a.id))) {
    for (const { id, seiten: x } of buch.abschnitte) {
      if (x && ((x.von <= t!.von && t!.bis <= x.bis) || (s.seiten && t!.von <= x.von && x.bis <= t!.bis && s.seiten.von <= x.bis && x.von <= s.seiten.bis))) r.add(id);
    }
  }
  return r;
}

/**
 * Trägt eine Sitzung ein und setzt den Status aller berührten Abschnitte: ganz gelesen oder angefangen.
 * „gelesen“ und „nochmal lesen“ bleiben stehen. `wahl` gilt für den eingetragenen Abschnitt und geht vor.
 */
export function bucheSitzung(text: string, s: Sitzung, wahl: Status | null, gestoppt = false): string {
  let neu = trageEin(text, s, gestoppt);
  const buch = parseBuch(neu);
  // In einem früheren Durchgang nachgetragen: Der Status gehört zum laufenden.
  if (rundeZu(buch, s, gestoppt) === buch.runden.length - 1) for (const id of beruehrt(buch, s)) {
    const a = buch.abschnitte.find((x) => x.id === id)!;
    if (a.status === ' ' || a.status === '/') neu = setzeStatus(neu, id, gelesen(buch, a) === 1 ? 'x' : '/');
  }
  return wahl ? setzeStatus(neu, s.abschnitt, wahl) : neu;
}

/**
 * Ändert oder löscht (`neu` = null) eine Sitzung. Der Status der betroffenen Kapitel wird nachgezogen,
 * außer er wurde erkennbar von Hand gesetzt.
 */
export function aendereSitzung(text: string, alt: Sitzung, neu: Sitzung | null): string {
  const vorher = parseBuch(text);
  const gleiche = vorher.sitzungen.filter((s) => alsEintrag(s) === alsEintrag(alt));
  const ziel = gleiche.find((s) => s.zeile === alt.zeile) ?? gleiche[0];
  if (!ziel) throw new Error(tr('Dieser Eintrag wurde inzwischen geändert. Bitte noch einmal öffnen.'));
  // Ein berichtigtes Datum kann in einen anderen Durchgang gehören. Am Tag des Wechsels bleibt die Zeile, wo sie ist.
  const { ab } = vorher.runden[ziel.runde ?? 0]!, danach = vorher.runden[(ziel.runde ?? 0) + 1]?.ab;
  if (neu && neu.datum !== alt.datum && (neu.datum < ab || (danach && neu.datum > danach))) return bucheSitzung(aendereSitzung(text, ziel, null), neu, null);
  const zeilen = text.split('\n'), id = BLOCK_ID.exec(zeilen[ziel.zeile!]!)?.[0] ?? '';
  zeilen.splice(ziel.zeile!, 1, ...(neu ? [alsEintrag({ ...neu, abschnitt: neu.abschnitt.replace(BLOCK_ID, '') }) + id] : []));
  let ergebnis = zeilen.join('\n');
  if ((ziel.runde ?? 0) < vorher.runden.length - 1) return ergebnis;
  const nachher = parseBuch(ergebnis);
  // Steht die Lesezeit bei einem Kapitel ohne Seitenangabe, können ihre Seiten trotzdem ein anderes vollständig gemacht haben.
  const voll = vorher.abschnitte.filter((a) => a.status === 'x' && abdeckung(a, vorher.jetzt) === 1).map((a) => a.id);
  const betroffen = new Set([...voll, ...beruehrt(vorher, alt), ...(neu ? beruehrt(nachher, neu) : [])]);
  const angefangen = new Set(nachher.jetzt.flatMap((s) => [...beruehrt(nachher, s)]));
  for (const id of betroffen) {
    // Nach dem Protokoll ist eine Zeile nur Kapitel, solange sie Lesezeit hat.
    const a = nachher.abschnitte.find((x) => x.id === id);
    if (!a || a.status === '>' || (a.status === 'x' && abdeckung(vorher.abschnitte.find((x) => x.id === id)!, vorher.jetzt) < 1)) continue;
    const soll: Status = abdeckung(a, nachher.jetzt) === 1 ? 'x' : angefangen.has(id) ? '/' : ' ';
    if (soll !== a.status) ergebnis = setzeStatus(ergebnis, id, soll);
  }
  return ergebnis;
}

// ---------- Lesestatus ----------

/** Wie oft ein Buch zu Ende gelesen ist, der laufende Durchgang eingeschlossen. */
export const wieOft = (b: { frueher: Runde[]; stand: Stand }) => b.frueher.filter((r) => r.ganz).length + Number(b.stand === 'Fertig');
/** „3× gelesen“; leer beim ersten Mal, dafür gibt es „Fertig“. */
export const oftText = (b: { frueher: Runde[]; stand: Stand }) => (b.frueher.some((r) => r.ganz) ? tr`${wieOft(b)}×\u00a0gelesen` : '');

export const STAENDE = ['Will ich lesen', 'Lese ich', 'Pausiert', 'Fertig', 'Abgebrochen'] as const;
export type Stand = (typeof STAENDE)[number];
export const istDatum = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(zeitpunkt(s, '00:00'));

/** Ohne eigene Angabe ergibt sich der Status aus dem Protokoll. `fertig` ist das Datum, falls bekannt. */
export function lesestand(gesetzt: string, fertig: string, buch: Buch, anteilGelesen: number): { stand: Stand; vonHand: boolean; fertig: string } {
  const hand = STAENDE.find((x) => x === gesetzt), { jetzt } = buch;
  const auto: Stand = anteilGelesen > GANZ ? 'Fertig' : jetzt.length || anteilGelesen > 0 || buch.runden.length > 1 ? 'Lese ich' : 'Will ich lesen';
  // „Will ich lesen“ hat sich mit der ersten Lesezeit erledigt.
  const vonHand = !!hand && !(hand === 'Will ich lesen' && jetzt.length > 0);
  const stand = vonHand ? hand : auto;
  return { stand, vonHand, fertig: stand !== 'Fertig' ? '' : istDatum(fertig) ? fertig : fertigLaut(buch) || (letzteSitzung(jetzt, () => true)?.datum ?? '') };
}
/** Rundungsfehler ausgenommen: Auch bei 2000 Seiten ist ein Buch mit einer offenen nicht fertig. */
const GANZ = 1 - 1e-9;
export const istGanz = (w: Wert[]) => fortschritt(w) > GANZ;

/** Der Tag, an dem laut Protokoll die letzte fehlende Seite dazukam. '' wenn ein Kapitel von Hand abgehakt ist. */
export function fertigLaut(buch: Buch): string {
  const kapitel = buch.abschnitte.map((a) => a.seiten);
  if (!kapitel.length || kapitel.includes(null)) return '';
  let da: Bereich[] = [];
  for (const s of nachZeit(buch.jetzt)) {
    da = vereint([...da, s.seiten]);
    if (kapitel.every((x) => ungelesen(da, x!.von, x!.bis) === null)) return s.datum;
  }
  return '';
}

/**
 * Fertig-Datum, das nach einer Änderung in die Notiz gehört, sonst ''. Nur nötig, wenn das Protokoll es nicht hergibt.
 * Ohne festes Datum würde späteres Nachschlagen das Buch in ein anderes Jahr verschieben.
 */
export function fertigMerken(vorher: Buch, nachher: Buch, gesetzt: string, tag: string): string {
  const ganz = (b: Buch) => istGanz(werte(b));
  if (istDatum(gesetzt) || !ganz(nachher) || fertigLaut(nachher)) return '';
  return ganz(vorher) ? lesestand('', '', vorher, 1).fertig : tag;
}

/** Ein Kapitel ist wieder offen oder eine Lesezeit gelöscht: Ein Fertig-Datum von dem Tag, der das Buch fertig gemacht hat, stimmt dann nicht mehr. */
export const wiederOffen = (vorher: Buch, nachher: Buch) => istGanz(werte(vorher)) && !istGanz(werte(nachher));

interface Ergebnis { bewertung: number; fazit: string }
type Eigenschaften = Record<string, unknown>;
/** Ändert nur, was im Dialog geändert wurde. Eine eigene Skala wie „bewertung: 8“ kennt das Plugin nicht und lässt sie stehen. */
export function setzeErgebnis(f: Eigenschaften, alt: Ergebnis, neu: Ergebnis) {
  const glatt = (s: string) => s.replace(/\s+/g, ' ').trim(), fazit = glatt(neu.fazit);
  if (neu.bewertung !== alt.bewertung) { if (neu.bewertung) f['bewertung'] = neu.bewertung; else delete f['bewertung']; }
  if (fazit !== glatt(alt.fazit)) { if (fazit) f['fazit'] = fazit; else delete f['fazit']; }
}
/** Für einen neuen Durchgang: Weg kommt nur, was ins Protokoll gewandert ist oder den alten Stand festhält. */
export function raeumeErgebnis(f: Eigenschaften, bisher: Ergebnis) {
  if (STAENDE.some((x) => x === f['lesestatus'])) delete f['lesestatus'];
  if (istDatum(String(f['fertig']))) delete f['fertig'];
  setzeErgebnis(f, bisher, { bewertung: 0, fazit: '' });
}

// ---------- Themen ----------

/** Aus der Eigenschaft „themen“ (Liste oder Text mit Kommas) oder dem Eingabefeld. Doppelte fallen weg, auch bei anderer Großschreibung. */
export function liesThemen(v: unknown): string[] {
  const roh = (Array.isArray(v) ? v : [v]).flatMap((x) => (typeof x === 'string' || typeof x === 'number' ? String(x).split(/[,;\n]/) : []));
  const r = new Map<string, string>();
  for (const x of roh) {
    const name = x.replace(/^[\s#]+/, '').replace(/\s+/g, ' ').trim();
    if (name && !r.has(name.toLowerCase())) r.set(name.toLowerCase(), name);
  }
  return [...r.values()];
}

/** „theologie“ und „Theologie“ sind dasselbe Thema. Es gilt die häufigste Schreibweise, bei Gleichstand die erste. */
export function gleicheSchreibweise(listen: string[][]): string[][] {
  const zahl = new Map<string, number>(), beste = new Map<string, string>();
  for (const x of listen.flat()) zahl.set(x, (zahl.get(x) ?? 0) + 1);
  for (const [x, n] of zahl) {
    const b = beste.get(x.toLowerCase());
    if (!b || n > zahl.get(b)!) beste.set(x.toLowerCase(), x);
  }
  return listen.map((l) => l.map((x) => beste.get(x.toLowerCase())!));
}

export const OHNE_THEMA = '#ohne'; // Themen beginnen nie mit #
/** Sitzungen je Thema. Ein Buch mit mehreren Themen zählt bei jedem ganz. */
export function jeThema(buecher: { themen: string[]; sitzungen: Sitzung[] }[]): Map<string, Sitzung[]> {
  const r = new Map<string, Sitzung[]>();
  for (const b of buecher) for (const t of b.themen.length ? b.themen : [OHNE_THEMA]) r.set(t, [...(r.get(t) ?? []), ...b.sitzungen]);
  return r;
}

// ---------- Uhr ----------

/** Nur Zeitpunkte in Millisekunden: So übersteht die Uhr, dass iOS die App beendet. */
export interface Lauf {
  start: number;
  /** Beginn der laufenden Pause */
  pause?: number | null;
  /** Summe der beendeten Pausen */
  pausiert?: number;
  /** Gelesene Zeit, bis zu der bestätigt wurde, dass noch gelesen wird */
  bestaetigt?: number;
}
const NACHFRAGE = 3 * 3600000;

export const gelaufen = (u: Lauf, jetzt: number) => Math.max(0, (u.pause ?? jetzt) - u.start - (u.pausiert ?? 0));
export const zuLang = (u: Lauf, jetzt: number) => !u.pause && gelaufen(u, jetzt) - (u.bestaetigt ?? 0) >= NACHFRAGE;
export function pauseUmschalten<T extends Lauf>(u: T, jetzt: number): T {
  return u.pause ? { ...u, pause: null, pausiert: (u.pausiert ?? 0) + Math.max(0, jetzt - u.pause) } : { ...u, pause: jetzt };
}

// ---------- Lesezeichen ----------

const letzteSitzung = (sitzungen: Sitzung[], zaehlt: (s: Sitzung) => boolean) => sitzungen.reduce<Sitzung | null>(
  (l, s) => (zaehlt(s) && (!l || wann(s) >= wann(l)) ? s : l), null);

/** Wo es weitergeht. `seite` ist null bei Kapiteln ohne Seitenangabe. */
export interface Stelle { seite: number | null; abschnitt: Abschnitt; neu: boolean }

/**
 * Zuerst das angefangene Kapitel, dann das nächste noch offene, dann von vorne das erste offene.
 * null nur, wenn alles gelesen ist.
 */
export function weiterlesen(buch: Buch): Stelle | null {
  const { abschnitte, jetzt } = buch, alle = stuecke(abschnitte), protokoll = gelesene(jetzt);
  // Bei Ober- und Unterkapiteln steht jede Seite nur beim innersten.
  const reihe: { abschnitt: Abschnitt; von?: number; bis?: number; kapitel: Abschnitt[] }[] = abschnitte.every((a) => a.seiten) ? alle.map((x) => ({ ...x, abschnitt: x.innerstes }))
    : abschnitte.flatMap((a) => (a.seiten ? alle.filter((x) => x.innerstes === a).map((x) => ({ ...x, abschnitt: a })) : { abschnitt: a, kapitel: [a] }));
  const letzte = letzteSitzung(jetzt, (s) => !!s.seiten || abschnitte.some((a) => a.id === s.abschnitt)), ende = letzte?.seiten?.bis;
  let hier = ende === undefined ? -1 : reihe.findIndex((x) => x.von! <= ende && ende <= x.bis!);
  if (hier < 0 && letzte) hier = reihe.findIndex((x) => x.kapitel.some((a) => a.id === letzte.abschnitt));
  // Seiten zwischen zwei Kapiteln gehören zu keinem, dann zählt die Lage.
  if (ende !== undefined && (hier < 0 || ende > (reihe[hier]!.bis ?? Infinity))) hier = reihe.findIndex((x) => x.von! > ende);
  for (const [i, x] of [...[...reihe.entries()].slice(hier < 0 ? reihe.length : hier), ...reihe.entries()]) {
    if (x.von === undefined ? gelesen(buch, x.abschnitt) === 1 : x.kapitel.some((a) => abgehakt(buch, a))) continue;
    const seite = x.von === undefined ? null : ungelesen(protokoll, i === hier && ende ? Math.max(x.von, ende + 1) : x.von, x.bis!);
    if (seite === null && x.von !== undefined) continue;
    return { seite, abschnitt: x.abschnitt, neu: !letzte };
  }
  return null;
}

/** Seite für eine neue Notiz: wo man zuletzt aufgehört hat, am Anfang des Buchs die erste. */
export function lesezeichen(buch: Buch): number | null {
  const ende = letzteSitzung(buch.sitzungen, (s) => !!s.seiten)?.seiten!.bis;
  return ende ? (abschnittZuSeite(buch, ende + 1) ? ende + 1 : ende) : weiterlesen(buch)?.seite ?? null;
}

/** Wo es innerhalb eines Abschnitts weitergeht; nach dessen Ende wieder am Anfang. */
export function weiterIn(buch: Buch, a: Abschnitt): number | null {
  if (!a.seiten) return null;
  const { von, bis } = a.seiten;
  const letzte = letzteSitzung(buch.jetzt, (s) => !!s.seiten && s.seiten.von <= bis && s.seiten.bis >= von);
  return letzte && letzte.seiten!.bis < bis ? letzte.seiten!.bis + 1 : von;
}

/** Zeitpunkt der letzten Sitzung, 0 ohne Lesezeit */
export const zuletzt = (buch: Buch) => buch.sitzungen.reduce((m, s) => Math.max(m, wann(s)), 0);

/** Das zuletzt gelesene Buch, in dem es noch weitergeht. Weggelegte und fertige zählen nicht. */
export function aktuelles<B extends { buch: Buch; stand: Stand }>(buecher: B[]): B | null {
  return buecher.filter((b) => (b.stand === 'Lese ich' || b.stand === 'Will ich lesen') && weiterlesen(b.buch))
    .reduce<B | null>((a, b) => (!a || zuletzt(b.buch) > zuletzt(a.buch) ? b : a), null);
}

export function fortschritt(w: Wert[]): number {
  const summe = w.reduce((n, x) => n + x.gewicht, 0);
  return summe ? w.reduce((n, x) => n + x.gelesen, 0) / summe : 0;
}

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
export function dauer(minuten: number): string {
  const m = Math.round(minuten);
  if (m < 60) return fest(`${m} min`);
  return fest(`${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
}
/** Stand der Uhr: „24:18“, ab einer Stunde „1:24:18“. */
export function uhrzeit(ms: number): string {
  const s = Math.floor(ms / 1000), z = (n: number) => String(n).padStart(2, '0');
  return `${s >= 3600 ? `${Math.floor(s / 3600)}:${z(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${z(s % 60)}`;
}
const MONATE_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** „24.12.“ oder „24 Dec“, nur für die Anzeige */
export const datumKurz = (d: string) => (!d ? '–' : englisch() ? `${Number(d.slice(8))}\u00a0${MONATE_EN[Number(d.slice(5, 7)) - 1]}` : `${Number(d.slice(8))}.${Number(d.slice(5, 7))}.`);
export const datumLang = (d: string) => `${datumKurz(d)}${englisch() ? '\u00a0' : ''}${d.slice(0, 4)}`;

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
    return { von, bis: Math.min(von + 9999, x.reduce((m, s) => Math.max(m, s.bis), von)) };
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

/** Abschnitt zu einer Seite; bei gemeinsamer Seite der später beginnende. */
export const abschnittZuSeite = (buch: Buch, seite: number) =>
  buch.abschnitte.reduce<Abschnitt | null>((treffer, a) =>
    a.seiten && a.seiten.von <= seite && seite <= a.seiten.bis && (!treffer || a.seiten.von >= treffer.seiten!.von) ? a : treffer, null);
