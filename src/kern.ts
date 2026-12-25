// Reine Logik ohne Obsidian: Buchnotiz lesen, ändern, auswerten.
import type { Verlagsangaben } from './quelle.ts';

export type Status = ' ' | '/' | 'x' | '>';
export const STATUS: Record<Status, string> = {
  ' ': 'offen', '/': 'angefangen', x: 'gelesen', '>': 'nochmal lesen',
};
const FOLGE: Status[] = [' ', '/', 'x', '>'];
export const naechsterStatus = (s: Status): Status => FOLGE[(FOLGE.indexOf(s) + 1) % FOLGE.length]!;

/** Wonach ein Buch zählt: leer für Seiten, Prozent bei E-Books und Hörbüchern, Randnummern bei Dokumenten. */
export type Einheit = '' | '%' | 'Nr.';
export const WORT: Record<Einheit, { eins: string; viele: string }> = {
  '': { eins: 'Seite', viele: 'Seiten' }, '%': { eins: 'Prozent', viele: 'Prozent' }, 'Nr.': { eins: 'Nummer', viele: 'Nummern' },
};
/** Römische Seiten sind negativ, damit sie vor Seite 1 liegen: IX ist -991. Ein Bereich ist nie gemischt. */
export interface Seiten { von: number; bis: number; einheit?: Exclude<Einheit, ''> }
export type Format = 'Buch' | 'E-Book' | 'Hörbuch' | 'Randnummern';
export const einheitVon = (f: Format): Einheit => (f === 'Buch' ? '' : f === 'Randnummern' ? 'Nr.' : '%');
export interface Abschnitt {
  id: string; titel: string; teil: string; status: Status; seiten: Seiten | null; zeile: number;
  /** Schlagwörter des Plugins, z. B. „sammlung/Taufe“ */
  marken: string[];
}
export interface Sitzung {
  datum: string; zeit: string; minuten: number; seiten: Seiten | null; abschnitt: string;
  /** Zeile in der Buchnotiz, fehlt bei neuen Sitzungen */
  zeile?: number;
  /** Durchgang ab 0, fehlt beim ersten */
  runde?: number;
}
/** Ein Durchgang durch das Buch. Fertig-Datum, Bewertung und Fazit stehen hier erst, wenn ein neuer begonnen hat. */
export interface Runde { ab: string; fertig: string; bewertung: number; fazit: string; zeile: number }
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

// Nur eigene Schlagwörter am Zeilenende. Andere # bleiben Teil des Titels.
const MARKEN = /(?:\s+#(?:lehrstück|prüfung|sammlung|termin)\/[\p{L}\p{N}_-]+)+\s*$/iu;
const liesMarken = (z: string) => MARKEN.exec(z)?.[0].trim().split(/\s+/).map((x) => x.slice(1)) ?? [];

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
const spanne = (von: number, bis: number, einheit: Einheit) => mitEinheit(von === bis ? zahlText(von) : `${zahlText(von)}–${zahlText(bis)}`, einheit);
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

export function parseBuch(text: string): Buch {
  const buch: Buch = { abschnitte: [], sitzungen: [], jetzt: [], runden: [{ ab: '', fertig: '', bewertung: 0, fazit: '', zeile: -1 }], fehlerhaft: [], gesamt: null, endeOffen: false, einheit: '', roemisch: false };
  const nurAnfang: Abschnitt[] = [];
  const zeilen = text.split(/\r?\n/);
  const gesehen = new Map<string, number>();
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
    const stellen = zeilen.flatMap((z) => AUFGABE.exec(z)?.[4]!.replace(MARKEN, '') ?? []);
    if (stellen.some((z) => liesOrt(z, 'Nr.')) && !stellen.some((z) => liesOrt(z, ''))) buch.einheit = 'Nr.';
  }
  const { einheit } = buch;
  for (; i < zeilen.length; i++) {
    const z = zeilen[i]!;
    if (/^\s*(```|~~~)/.test(z)) { zaun = !zaun; continue; }
    if (zaun) continue;
    const h = /^(#{1,6})\s+(.*?)\s*$/.exec(z);
    if (h) {
      const ebene = h[1]!.length;
      const runde = protokollEbene ? RUNDE.exec(h[2]!) : null;
      // „Durchgang 1“ darf man selbst darüberschreiben, neu ist erst der zweite.
      if (runde) { if (!/^Durchgang\s+1\b/.test(h[2]!)) { buch.runden.push({ ab: runde[1] ?? '', fertig: '', bewertung: 0, fazit: '', zeile: i }); buch.jetzt = []; } continue; }
      if (h[2] === PROTOKOLL) { protokollEbene = ebene; if (buch.runden[0]!.zeile < 0) buch.runden[0]!.zeile = i; nachProtokoll = buch.abschnitte.length > 0; }
      else if (!protokollEbene || ebene <= protokollEbene) { protokollEbene = 0; teil = h[2]!; }
      continue;
    }
    if (protokollEbene) {
      const s = SITZUNG.exec(z);
      const stelle = s && liesStelle(s[4]!);
      if (s && stelle !== undefined && !Number.isNaN(zeitpunkt(s[1]!, s[2]!)) && Number(s[3]) > 0 && Number(s[3]) <= 1440) {
        const runde = buch.runden.length - 1;
        const neu: Sitzung = { datum: s[1]!, zeit: s[2]!, minuten: Number(s[3]), seiten: stelle ?? null, abschnitt: s[5]!.trim(), zeile: i, ...(runde ? { runde } : {}) };
        buch.sitzungen.push(neu);
        buch.jetzt.push(neu);
      } else if (/^\s*[-*+] /.test(z)) buch.fehlerhaft.push(z.trim());
      else {
        const x = RUNDE.exec(z.trim());
        if (x) Object.assign(buch.runden.at(-1)!, { fertig: x[1] ?? '', bewertung: x[2]?.length ?? 0, fazit: x[3]?.trim() ?? '' });
      }
      continue;
    }
    const a = AUFGABE.exec(z);
    if (!a) continue;
    const marken = liesMarken(a[4]!);
    const inhalt = a[4]!.replace(MARKEN, '');
    const p = liesOrt(inhalt, einheit);
    const titel = p ? p.titel : inhalt.trim();
    if (!titel || KEIN_KAPITEL.test(a[4]!)) continue;
    const basis = teil ? `${teil} › ${titel}` : titel;
    // Nach dem Protokoll legt das Plugin nie Kapitel an. Was dort schon Lesezeit hat, bleibt trotzdem eines.
    if (!p && (AUFGABENTEIL.test(teil) || FRIST.test(titel) || (nachProtokoll && !buch.sitzungen.some((s) => s.abschnitt === basis)))) continue;
    const n = (gesehen.get(basis) ?? 0) + 1;
    gesehen.set(basis, n);
    const zeichen = a[2] === 'X' ? 'x' : a[2]!;
    buch.abschnitte.push({
      id: n > 1 ? `${basis} #${n}` : basis, titel, teil, zeile: i, marken,
      status: (zeichen in STATUS ? zeichen : ' ') as Status,
      seiten: p ? bereich(p.von, p.bis ?? p.von, einheit) : null,
    });
    if (p?.ab && p.bis === null) nurAnfang.push(buch.abschnitte.at(-1)!);
  }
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
      // Ohne Seitenzahl des Buchs reicht das letzte Kapitel so weit, wie schon gelesen wurde.
      const bis = buch.endeOffen ? buch.sitzungen.reduce((m, s) => Math.max(m, s.seiten?.bis ?? 0), von) : buch.gesamt!;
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
  const von = liesZahl(m[2]!), bis = m[3] ? liesZahl(m[3]) : von;
  return Number.isNaN(von) || Number.isNaN(bis) ? undefined : bereich(von, bis, m[4] ? '%' : m[1] === 'Nr.' ? 'Nr.' : '');
}

/** Sucht den Abschnitt frisch im Text: Die Notiz kann inzwischen geändert worden sein. */
export function setzeStatus(text: string, id: string, status: Status): string {
  const a = parseBuch(text).abschnitte.find((x) => x.id === id);
  if (!a) throw new Error(`Abschnitt nicht gefunden: ${id}`);
  const zeilen = text.split('\n');
  zeilen[a.zeile] = zeilen[a.zeile]!.replace(AUFGABE, (_, v, _s, n, r) => v + status + n + r);
  return zeilen.join('\n');
}

const alsEintrag = (s: Sitzung) => `- ${s.datum} ${s.zeit} | ${s.minuten} min | ${seitenText(s.seiten)} | ${s.abschnitt}`;

export function setzeMarken(text: string, id: string, marken: string[]): string {
  const a = parseBuch(text).abschnitte.find((x) => x.id === id);
  if (!a) throw new Error(`Abschnitt nicht gefunden: ${id}`);
  const zeilen = text.split('\n');
  zeilen[a.zeile] = zeilen[a.zeile]!.replace(MARKEN, '').trimEnd() + marken.map((m) => ` #${m}`).join('');
  return zeilen.join('\n');
}

/** Nachgetragenes von früher gehört zum Durchgang, der damals lief. */
const rundeZu = (buch: Buch, datum: string) => buch.runden.reduce((n, r, i) => (r.ab <= datum ? i : n), 0);

export function trageEin(text: string, s: Sitzung): string {
  const buch = parseBuch(text);
  if (buch.runden.length < 2) return haengeAn(text, PROTOKOLL, alsEintrag(s));
  return fuegeEin(text.split('\n'), buch.runden[rundeZu(buch, s.datum)]!.zeile, alsEintrag(s), /^(#{1,6}\s|Durchgang\s+\d)/);
}

/** Hängt eine Zeile an den Abschnitt mit dieser Überschrift an und legt ihn bei Bedarf an. */
export function haengeAn(text: string, ueberschrift: string, eintrag: string): string {
  const zeilen = text.split('\n');
  const kopf = new RegExp(`^(#{1,6})\\s+${ueberschrift}\\s*$`);
  const start = zeilen.findIndex((z) => kopf.test(z));
  return start < 0 ? `${text.trimEnd()}\n\n## ${ueberschrift}\n\n${eintrag}\n` : fuegeEin(zeilen, start, eintrag, /^#{1,6}\s/);
}

/** Ans Ende des Abschnitts ab Zeile `start`, vor die erste Zeile, auf die `bis` passt. */
function fuegeEin(zeilen: string[], start: number, eintrag: string, bis: RegExp): string {
  let ende = start + 1;
  while (ende < zeilen.length && !bis.test(zeilen[ende]!)) ende++;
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
export function neueRunde(text: string, heute: string, bisher: { fertig: string; bewertung: number; fazit: string }): string {
  const roh = new RegExp(`^#{1,6}\\s+${PROTOKOLL}\\s*$`, 'm').test(text) ? text : `${text.trimEnd()}\n\n## ${PROTOKOLL}\n`;
  const buch = parseBuch(roh), n = buch.runden.length, zeilen = roh.split('\n');
  for (const a of buch.abschnitte) if (a.status !== '>') zeilen[a.zeile] = zeilen[a.zeile]!.replace(AUFGABE, '$1 $3$4');
  const ebene = /^#+/.exec(zeilen[buch.runden[0]!.zeile]!)![0].length;
  let ende = buch.runden.at(-1)!.zeile + 1;
  while (ende < zeilen.length && !((/^(#{1,6})\s/.exec(zeilen[ende]!)?.[1]!.length ?? 7) <= ebene)) ende++;
  while (!zeilen[ende - 1]!.trim()) ende--;
  const { fertig, bewertung, fazit } = bisher;
  const ergebnis = [`Durchgang ${n}${fertig ? `, fertig am ${fertig}` : ', nicht fertig gelesen'}`, bewertung ? '★'.repeat(bewertung) + '☆'.repeat(5 - bewertung) : '', fazit.replace(/\s+/g, ' ').trim()].filter(Boolean).join(' | ');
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
  const inhalt = liesInhalt(gliederung, einheit);
  if (inhalt.zeilen.length) zeilen.push(...inhalt.zeilen.map((z) => alsZeile(z, einheit)));
  else if (daten.werkart) zeilen.push(`- [ ] ${GANZER}${spanne ? ` (${seitenText(spanne)})` : ''}`);
  else if (seiten || einheit === '%') zeilen.push(`- [ ] ${GANZES} (ab ${ort(1, einheit)})`);
  return `${zeilen.join('\n').replace(/\n{3,}/g, '\n\n')}\n\n## ${PROTOKOLL}\n`;
}

// ---------- Inhaltsverzeichnis ----------

const GANZES = 'Ganzes Buch', GANZER = 'Ganzer Aufsatz';
interface Inhaltszeile { teil: boolean; titel: string; von: number | null; bis: number | null }
export interface Inhalt { zeilen: Inhaltszeile[]; ende: number | null; hinweise: string[] }

// „Teil II“ und „Johannes Paul II“ sind Titel, „Vorwort IX“ ist eine Seitenzahl.
const ZAEHLWORT = /(?:^|\s)(?:Teil|Band|Buch|Kapitel|Abschnitt|Abteilung|Artikel|Stufe|Part|Book|Chapter|Volume|Vol\.|Kap\.|Bd\.|Paul|Pius|Leo|Benedikt|Gregor|Innozenz|Urban|Karl|Ludwig|Friedrich|Wilhelm|Heinrich|Otto)$/i;
const TRENNER = '[\\s.…·_,]+';
const AM_ENDE = {
  zahl: new RegExp(`^(.*\\p{L}.*?)${TRENNER}(\\d{1,4})$`, 'u'),
  // Bereiche nur bei Randnummern und römischen Seiten: „Die Jahre 1933-1945“ ist ein Titel.
  nummern: new RegExp(`^(.*?\\p{L}.*?)${TRENNER}(?:Nr\\.\\s*)?(\\d{1,4})(?:\\s*[–—-]\\s*(\\d{1,4}))?$`, 'u'),
  roemisch: new RegExp(`^(.*?\\p{L}.*?)${TRENNER}(S\\.\\s*)?([IVXLCD]+|[ivxlcd]+)(?:\\s*[–—-]\\s*([IVXLCD]+|[ivxlcd]+))?$`, 'u'),
};

/** Liest abgetippte oder eingefügte Inhaltsverzeichnisse: „Christologie ..... 301“. */
export function liesInhalt(text: string, einheit: Einheit = ''): Inhalt {
  const r: Inhalt = { zeilen: [], ende: null, hinweise: [] };
  let letzte = -Infinity, vorspannOffen = '';
  const lies = (z: string): { titel: string; von: number; bis: number | null } | null => {
    const p = liesOrt(z, einheit);
    if (p) return p;
    if (einheit === 'Nr.') {
      const m = AM_ENDE.nummern.exec(z);
      return m && { titel: m[1]!.trim(), von: Number(m[2]), bis: m[3] ? Number(m[3]) : null };
    }
    const m = AM_ENDE.zahl.exec(z.replace(/,?\s+S\.\s*(\d+)$/, ' $1'));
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
    if (z.startsWith('#')) { r.zeilen.push({ teil: true, titel: z.replace(/^#+\s*/, ''), von: null, bis: null }); continue; }
    const { titel, von, bis } = lies(z) ?? { titel: z, von: null, bis: null };
    if (/^ende$/i.test(titel) && von && von > 0) { r.ende = von; continue; }
    // Bei E-Books und Hörbüchern sind Kapitel ohne Angabe der Normalfall.
    if (von === null && einheit === '%') { r.zeilen.push({ teil: false, titel, von, bis }); continue; }
    if (von === null) r.hinweise.push(`„${titel}“ hat keine ${einheit ? 'Nummer' : 'Seitenzahl'}.`);
    else if (von < letzte) r.hinweise.push(`„${titel}“ beginnt vor dem Kapitel darüber (${ort(von, einheit)}). Stimmt die Zahl?`);
    else if (unsicher) r.hinweise.push(`„${titel}“: Seite ${von} war schlecht lesbar. Bitte im Buch prüfen.`);
    if (von) {
      letzte = von;
      vorspannOffen = von < 0 ? (bis === null ? titel : '') : vorspannOffen;
      if (von > 0 && vorspannOffen) {
        r.hinweise.push(`Das Ende von „${vorspannOffen}“ fehlt. Schreib zum Beispiel „${vorspannOffen} IX–XVIII“.`);
        vorspannOffen = '';
      }
    }
    r.zeilen.push({ teil: false, titel, von, bis });
  }
  return r;
}

const stelleText = (von: number | null, bis: number | null, e: Einheit) => (!von ? '' : bis !== null && bis >= von ? ` (${spanne(von, bis, e)})` : ` (ab ${ort(von, e)})`);
const alsZeile = (z: Inhaltszeile, einheit: Einheit) => (z.teil ? `\n## ${z.titel}\n` : `- [ ] ${z.titel}${stelleText(z.von, z.bis, einheit)}`);

/** Neue Seiten für einen Aufsatz ohne eigene Kapitel. */
export function setzeSpanne(text: string, spanne: Seiten | null): string {
  const [a, ...mehr] = parseBuch(text).abschnitte;
  if (!a || mehr.length || ![GANZES, GANZER].includes(a.titel) || seitenText(a.seiten) === seitenText(spanne)) return text;
  const zeilen = text.split('\n');
  zeilen[a.zeile] = zeilen[a.zeile]!.replace(AUFGABE, (_, v, st, n) => `${v}${st}${n}${a.titel}${spanne ? ` (${seitenText(spanne)})` : ''}${a.marken.map((m) => ` #${m}`).join('')}`);
  return zeilen.join('\n');
}

/** Ergänzt Kapitel in einer bestehenden Notiz an der richtigen Stelle. Vorhandenes bleibt unberührt. */
export const ergaenzeKapitel = (text: string, eingabe: string) => ergaenzeZeilen(text, liesInhalt(eingabe, parseBuch(text).einheit).zeilen);

function ergaenzeZeilen(text: string, neu: Inhaltszeile[]): string {
  const buch = parseBuch(text);
  const nurGanzes = buch.abschnitte.length === 1 && [GANZES, GANZER].includes(buch.abschnitte[0]!.titel);
  let zeilen = text.split('\n');
  if (!buch.abschnitte.length || nurGanzes) {
    const block = neu.map((z) => alsZeile(z, buch.einheit));
    const erste = Math.min(...neu.flatMap((z) => (z.von && z.von > 0 ? z.von : [])));
    // Schon Gelesenes vor dem ersten Kapitel (Vorwort) soll zugeordnet bleiben.
    if (buch.sitzungen.some((s) => s.seiten && s.seiten.von > 0 && s.seiten.von < erste) && Number.isFinite(erste)) block.unshift(`- [ ] Vorspann (ab ${ort(1, buch.einheit)})`);
    const stelle = nurGanzes ? buch.abschnitte[0]!.zeile : zeilen.findIndex((z) => new RegExp(`^#{1,6}\\s+${PROTOKOLL}\\s*$`).test(z));
    if (stelle < 0) return `${text.trimEnd()}\n\n${block.join('\n').trim()}\n`;
    zeilen.splice(stelle, nurGanzes ? 1 : 0, ...block.join('\n').split('\n'), ...(nurGanzes ? [] : ['']));
    return zeilen.join('\n').replace(/\n{3,}/g, '\n\n');
  }
  for (const z of neu) {
    if (z.teil) continue;
    const da = parseBuch(zeilen.join('\n')).abschnitte;
    if (da.some((a) => a.titel === z.titel && (!z.von || a.seiten?.von === z.von))) continue;
    const davor = z.von ? da.filter((a) => a.seiten && a.seiten.von <= z.von!).sort((a, b) => a.seiten!.von - b.seiten!.von).at(-1) : da.at(-1);
    zeilen.splice(davor ? davor.zeile + 1 : da[0]!.zeile, 0, alsZeile(z, buch.einheit));
  }
  return zeilen.join('\n');
}

/** Eine Zeile im Dialog „Bearbeiten“; id null heißt neu. */
export interface KapitelEdit { id: string | null; titel: string; von: number | null; weg: boolean }

/**
 * Ändert Kapitel und zieht umbenannte Namen im Leseprotokoll nach. Status und feste Bereiche bleiben erhalten.
 * `teile` ordnet alten Überschriften neue zu. `ids` sagt, wie die Kapitel jetzt heißen.
 */
export function bearbeiteKapitel(text: string, kapitel: KapitelEdit[], teile: Map<string, string>): { text: string; ids: Map<string, string> } {
  const { abschnitte: vorher, einheit } = parseBuch(text);
  const zeilen: (string | null)[] = text.split('\n');
  const bleibt: string[] = [];
  for (const a of vorher) {
    if (a.teil && teile.has(a.teil)) {
      let i = a.zeile;
      while (i >= 0 && !/^#{1,6}\s/.test(zeilen[i] ?? '')) i--;
      if (i >= 0) zeilen[i] = zeilen[i]!.replace(/^(#{1,6}\s+).*$/, (_, h) => h + teile.get(a.teil)!);
    }
    const e = kapitel.find((x) => x.id === a.id);
    if (e?.weg) { zeilen[a.zeile] = null; continue; }
    bleibt.push(a.id);
    if (!e || (e.titel === a.titel && e.von === (a.seiten?.von ?? null))) continue;
    const alt = AUFGABE.exec(zeilen[a.zeile]!)!;
    const bis = liesOrt(alt[4]!.replace(MARKEN, ''), einheit)?.bis ?? null;
    zeilen[a.zeile] = `${alt[1]}${alt[2]}${alt[3]}${e.titel}${stelleText(e.von, bis, einheit)}${a.marken.map((m) => ` #${m}`).join('')}`;
  }
  const neu = zeilen.filter((z) => z !== null);
  // Die Reihenfolge ist unverändert, darum gehören alte und neue Namen der Reihe nach zusammen.
  const ids = new Map(parseBuch(neu.join('\n')).abschnitte.map((a, i) => [bleibt[i]!, a.id]));
  const protokoll = neu.map((z) => {
    const id = SITZUNG.exec(z)?.[5]?.trim();
    const ziel = id && ids.get(id);
    return ziel && ziel !== id ? z.slice(0, z.lastIndexOf(id)) + ziel : z;
  }).join('\n');
  const dazu = kapitel.filter((x) => !x.id && !x.weg).map((x) => ({ teil: false, titel: x.titel, von: x.von, bis: null }));
  return { text: dazu.length ? ergaenzeZeilen(protokoll, dazu) : protokoll, ids };
}

// ---------- Auswertung ----------

export interface Wert {
  abschnitt: Abschnitt; minuten: number; sitzungen: number; zuletzt: string; gewicht: number; anteil: number;
}

/** Wie viel von einem Kapitel im laufenden Durchgang gelesen ist, 0 bis 1. */
export function gelesen(buch: Buch, a: Abschnitt): number {
  // „nochmal lesen“ heißt gelesen. In einem neuen Durchgang stammt es aber noch vom vorigen.
  if (a.status === 'x' || (a.status === '>' && buch.runden.length < 2)) return 1;
  if (a.status === '>' && !a.seiten) return buch.jetzt.some((s) => s.abschnitt === a.id) ? 1 : 0;
  return abdeckung(a, buch.jetzt);
}

/** Anteil der Seiten, die im Protokoll stehen, unabhängig vom Status. */
export function abdeckung(a: Abschnitt, sitzungen: Sitzung[]): number {
  if (!a.seiten) return 0;
  // Doppelt gelesene Seiten zählen für den Fortschritt nur einmal.
  const gelesen = new Set<number>();
  for (const s of sitzungen) {
    if (!s.seiten) continue;
    for (let p = Math.max(s.seiten.von, a.seiten.von); p <= Math.min(s.seiten.bis, a.seiten.bis); p++) gelesen.add(p);
  }
  return gelesen.size / seitenzahl(a.seiten);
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
  const b = buch.abschnitte.flatMap((a) => a.seiten ?? []);
  const von = Math.max(s.seiten.von, b.reduce((m, x) => Math.min(m, x.von), Infinity));
  const bis = Math.min(s.seiten.bis, b.reduce((m, x) => Math.max(m, x.bis), -Infinity));
  for (let p = von; p <= bis; p++) {
    const inEigen = eigen?.seiten && eigen.seiten.von <= p && p <= eigen.seiten.bis;
    gib((inEigen ? eigen : abschnittZuSeite(buch, p) ?? eigen)?.id, 1);
  }
  gib(eigen?.id, seitenzahl(s.seiten) - Math.max(0, bis - von + 1));
  return r;
}

export function werte(buch: Buch): Wert[] {
  const mit = buch.abschnitte.filter((a) => a.seiten);
  // Abschnitte ohne Seitenangabe zählen so viel wie ein durchschnittlicher.
  const ersatz = mit.length ? mit.reduce((n, a) => n + seitenzahl(a.seiten), 0) / mit.length : 1;
  const verteilt = buch.sitzungen.map((s) => ({ s, auf: verteile(buch, s) }));
  return buch.abschnitte.map((a) => {
    const eigene = verteilt.filter((x) => x.auf.has(a.id));
    return {
      abschnitt: a, sitzungen: eigene.length,
      minuten: eigene.reduce((n, x) => n + x.auf.get(a.id)!.minuten, 0),
      zuletzt: eigene.reduce((m, { s }) => (s.datum > m ? s.datum : m), ''),
      gewicht: a.seiten ? seitenzahl(a.seiten) : ersatz,
      anteil: gelesen(buch, a),
    };
  });
}

/**
 * Trägt eine Sitzung ein und setzt den Status aller berührten Abschnitte: ganz gelesen oder angefangen.
 * „gelesen“ und „nochmal lesen“ bleiben stehen. `wahl` gilt für den eingetragenen Abschnitt und geht vor.
 */
export function bucheSitzung(text: string, s: Sitzung, wahl: Status | null): string {
  let neu = trageEin(text, s);
  const buch = parseBuch(neu);
  // In einem früheren Durchgang nachgetragen: Der Status gehört zum laufenden.
  if (rundeZu(buch, s.datum) === buch.runden.length - 1) for (const id of verteile(buch, s).keys()) {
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
  if (!ziel) throw new Error('Dieser Eintrag wurde inzwischen geändert. Bitte noch einmal öffnen.');
  const zeilen = text.split('\n');
  zeilen.splice(ziel.zeile!, 1, ...(neu ? [alsEintrag(neu)] : []));
  let ergebnis = zeilen.join('\n');
  if ((ziel.runde ?? 0) < vorher.runden.length - 1) return ergebnis;
  const nachher = parseBuch(ergebnis);
  const beruehrt = new Set([...verteile(vorher, alt).keys(), ...(neu ? verteile(nachher, neu).keys() : [])]);
  const angefangen = new Set(nachher.jetzt.flatMap((s) => [...verteile(nachher, s).keys()]));
  for (const id of beruehrt) {
    const a = nachher.abschnitte.find((x) => x.id === id)!;
    if (a.status === '>' || (a.status === 'x' && abdeckung(vorher.abschnitte.find((x) => x.id === id)!, vorher.jetzt) < 1)) continue;
    const soll: Status = abdeckung(a, nachher.jetzt) === 1 ? 'x' : angefangen.has(id) ? '/' : ' ';
    if (soll !== a.status) ergebnis = setzeStatus(ergebnis, id, soll);
  }
  return ergebnis;
}

// ---------- Lesestatus ----------

export const STAENDE = ['Will ich lesen', 'Lese ich', 'Pausiert', 'Fertig', 'Abgebrochen'] as const;
export type Stand = (typeof STAENDE)[number];
export const istDatum = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(zeitpunkt(s, '00:00'));

/** Ohne eigene Angabe ergibt sich der Status aus dem Protokoll. `fertig` ist das Datum, falls bekannt. */
export function lesestand(gesetzt: string, fertig: string, buch: Buch, anteilGelesen: number): { stand: Stand; vonHand: boolean; fertig: string } {
  const hand = STAENDE.find((x) => x === gesetzt), { jetzt } = buch;
  const auto: Stand = anteilGelesen > 0.999 ? 'Fertig' : jetzt.length || anteilGelesen > 0 || buch.runden.length > 1 ? 'Lese ich' : 'Will ich lesen';
  // „Will ich lesen“ hat sich mit der ersten Lesezeit erledigt.
  const vonHand = !!hand && !(hand === 'Will ich lesen' && jetzt.length > 0);
  const stand = vonHand ? hand : auto;
  return { stand, vonHand, fertig: stand !== 'Fertig' ? '' : istDatum(fertig) ? fertig : fertigLaut(buch) || jetzt.reduce((m, s) => (s.datum > m ? s.datum : m), '') };
}

/** Der Tag, an dem laut Protokoll die letzte fehlende Seite dazukam. '' wenn ein Kapitel von Hand abgehakt ist. */
export function fertigLaut(buch: Buch): string {
  const kapitel = buch.abschnitte.map((a) => a.seiten);
  if (!kapitel.length || kapitel.includes(null)) return '';
  const von = Math.min(...kapitel.map((x) => x!.von)), bis = Math.max(...kapitel.map((x) => x!.bis));
  const tage = new Map<number, string>();
  for (const s of [...buch.jetzt].sort((a, b) => a.datum.localeCompare(b.datum))) {
    if (s.seiten) for (let p = Math.max(von, s.seiten.von); p <= Math.min(bis, s.seiten.bis); p++) if (!tage.has(p)) tage.set(p, s.datum);
  }
  let r = '';
  for (const x of kapitel) for (let p = x!.von; p <= x!.bis; p++) {
    const tag = tage.get(p);
    if (!tag) return '';
    if (tag > r) r = tag;
  }
  return r;
}

/**
 * Fertig-Datum, das nach einer Änderung in die Notiz gehört, sonst ''. Nur nötig, wenn das Protokoll es nicht hergibt.
 * Ohne festes Datum würde späteres Nachschlagen das Buch in ein anderes Jahr verschieben.
 */
export function fertigMerken(vorher: Buch, nachher: Buch, gesetzt: string, tag: string): string {
  const ganz = (b: Buch) => fortschritt(werte(b)) > 0.999;
  if (istDatum(gesetzt) || !ganz(nachher) || fertigLaut(nachher)) return '';
  return ganz(vorher) ? lesestand('', '', vorher, 1).fertig : tag;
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
  (l, s) => (zaehlt(s) && (!l || s.datum + s.zeit >= l.datum + l.zeit) ? s : l), null);

/** Wo es weitergeht. `seite` ist null bei Kapiteln ohne Seitenangabe. */
export interface Stelle { seite: number | null; abschnitt: Abschnitt; neu: boolean }

/**
 * Zuerst das angefangene Kapitel, dann das nächste noch offene, dann von vorne das erste offene.
 * null nur, wenn alles gelesen ist.
 */
export function weiterlesen(buch: Buch): Stelle | null {
  const { abschnitte, jetzt } = buch;
  const reihe = abschnitte.every((a) => a.seiten) ? [...abschnitte].sort((a, b) => a.seiten!.von - b.seiten!.von) : abschnitte;
  const offen = (a: Abschnitt) => gelesen(buch, a) < 1;
  const letzte = letzteSitzung(jetzt, (s) => !!s.seiten || abschnitte.some((a) => a.id === s.abschnitt));
  const ab = (a: Abschnitt): Stelle => ({ seite: naechsteOffene(buch, a, a.seiten?.von ?? 0), abschnitt: a, neu: !letzte });
  const ende = letzte?.seiten?.bis;
  const hier = !letzte ? null : (ende ? abschnittZuSeite(buch, ende) : null) ?? abschnitte.find((a) => a.id === letzte.abschnitt) ?? null;
  if (hier && offen(hier)) {
    if (!hier.seiten || !ende) return ab(hier);
    const seite = naechsteOffene(buch, hier, ende + 1);
    if (seite) return { seite, abschnitt: hier, neu: false };
  }
  // Seiten zwischen zwei Kapiteln gehören zu keinem, dann zählt die Lage.
  const danach = hier && !(ende && hier.seiten && ende > hier.seiten.bis) ? reihe.slice(reihe.indexOf(hier) + 1) : ende ? reihe.filter((a) => a.seiten && a.seiten.von > ende) : [];
  const a = danach.find(offen) ?? reihe.find(offen);
  return a ? ab(a) : null;
}

/** Erste Seite des Kapitels ab `von`, die im laufenden Durchgang noch nicht gelesen ist. */
function naechsteOffene(buch: Buch, a: Abschnitt, von: number): number | null {
  if (!a.seiten) return null;
  const da = buch.jetzt.flatMap((s) => (s.seiten && s.seiten.bis >= von ? s.seiten : [])).sort((x, y) => x.von - y.von);
  let seite = Math.max(von, a.seiten.von);
  for (const s of da) if (s.von <= seite && s.bis >= seite) seite = s.bis + 1;
  return seite <= a.seiten.bis ? seite : null;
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

/** Beginn der letzten Sitzung, '' ohne Lesezeit */
export const zuletzt = (buch: Buch) => buch.sitzungen.reduce((m, s) => (s.datum + s.zeit > m ? s.datum + s.zeit : m), '');

/** Das zuletzt gelesene Buch, in dem es noch weitergeht. Weggelegte und fertige zählen nicht. */
export function aktuelles<B extends { buch: Buch; stand: Stand }>(buecher: B[]): B | null {
  return buecher.filter((b) => (b.stand === 'Lese ich' || b.stand === 'Will ich lesen') && weiterlesen(b.buch))
    .reduce<B | null>((a, b) => (!a || zuletzt(b.buch) > zuletzt(a.buch) ? b : a), null);
}

export function fortschritt(w: Wert[]): number {
  const summe = w.reduce((n, x) => n + x.gewicht, 0);
  return summe ? w.reduce((n, x) => n + x.gewicht * x.anteil, 0) / summe : 0;
}

export type Mass = 'proSeite' | 'gesamt';
/** null heißt: gelesen, aber ohne Seitenangabe nicht pro Seite berechenbar. */
export function intensitaet(w: Wert, mass: Mass): number | null {
  if (mass === 'gesamt' || !w.minuten) return w.minuten;
  return w.abschnitt.seiten ? w.minuten / seitenzahl(w.abschnitt.seiten) : null;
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
    const start = zeitpunkt(s.datum, s.zeit);
    for (let m = 0; m < s.minuten; m++) {
      const d = new Date(start + m * 60000);
      raster[(d.getUTCDay() + 6) % 7]![Math.floor(d.getUTCHours() / 3)]!++;
    }
  }
  return raster;
}

export const lokal = (d: Date) => ({
  datum: `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`,
  zeit: `${zwei(d.getHours())}:${zwei(d.getMinutes())}`,
});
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
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}
/** Stand der Uhr: „24:18“, ab einer Stunde „1:24:18“. */
export function uhrzeit(ms: number): string {
  const s = Math.floor(ms / 1000), z = (n: number) => String(n).padStart(2, '0');
  return `${s >= 3600 ? `${Math.floor(s / 3600)}:${z(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${z(s % 60)}`;
}
export const datumKurz = (d: string) => (d ? `${Number(d.slice(8))}.${Number(d.slice(5, 7))}.` : '–');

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
