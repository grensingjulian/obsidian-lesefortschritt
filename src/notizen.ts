// Lesenotizen: eine eigenständige Notiz je Buch, Einträge nach Seite geordnet.
import { beruehrt, bibelstellen, type Bibelstelle } from './bibel.ts';
import { liesZahl, ort, type Einheit } from './kern.ts';

export type Art = 'Gedanke' | 'Zitat' | 'Frage' | 'These' | 'Definition';
export const ARTEN: Art[] = ['Gedanke', 'Zitat', 'Frage', 'These', 'Definition'];
export const MEHRZAHL: Record<Art, string> = { Gedanke: 'Gedanken', Zitat: 'Zitate', Frage: 'Fragen', These: 'Thesen', Definition: 'Definitionen' };
export interface Eintrag {
  seite: number | null; art: Art; kapitel: string;
  /** Erste Zeile, für die kurze Vorschau */
  text: string;
  /** Ganzer Text ohne Datum und Quellenangabe */
  voll: string;
  /** Eigener Text unter einem Zitat. Er gehört nicht zum Wortlaut. */
  eigenes?: string;
  datum: string; offen: boolean; zeile: number;
  /** Ohne #, aus der Datumszeile und aus dem Text */
  stichworte: string[];
  bibel: Bibelstelle[];
  /** Eingebettete Bilder, so wie sie in der Notiz verlinkt sind */
  bilder: string[];
}
export interface NeuerEintrag { seite: number | null; art: Art; kapitel: string; text: string; datum: string; quelle: string; einheit?: Einheit; stichworte?: string[]; bibel?: string; bilder?: string[] }

const KOPF = /^## (?:S\. (\d+|[IVXLCD]+)|(\d+) %|Nr\. (\d+)|Ohne Seite) · (Gedanke|Zitat|Frage|These|Definition)(?: · (.*))?$/;
/** Letzte Zeile eines Eintrags: *2026-12-24* · Röm 3,28 #Gnade */
const FUSS = /^\*(\d{4}-\d{2}-\d{2})\*(?: · ([^#]+?))?((?:\s+#[\p{L}\p{N}_/-]+)*)$/u;
const schlagworte = (z: string) => [...z.matchAll(/(?:^|\s)#([\p{N}_/-]*\p{L}[\p{L}\p{N}_/-]*)/gu)].map((m) => m[1]!);
/** „Freier Wille“ → „Freier_Wille“, damit Obsidian es als Schlagwort erkennt. */
export const alsStichwort = (s: string) => s.normalize('NFC').replace(/^#/, '').trim().replace(/[^\p{L}\p{N}/-]+/gu, '_').replace(/^_+|_+$/g, '');

export function parseNotizen(text: string): Eintrag[] {
  const r: Eintrag[] = [];
  const inhalt: { z: string; wort: boolean }[][] = [];
  // Eine fremde Überschrift beendet den Eintrag; nur seine Datumszeile darf noch folgen.
  let zu = false, zaun = false, quelle = false;
  text.split(/\r?\n/).forEach((z, zeile) => {
    const k = KOPF.exec(z);
    if (k) {
      r.push({ seite: liesZahl(k[1] ?? k[2] ?? k[3] ?? '') || null, art: k[4] as Art, kapitel: k[5] ?? '', stichworte: [], bibel: [], bilder: [], text: '', voll: '', datum: '', offen: false, zeile });
      inhalt.push([]);
      zu = zaun = quelle = false;
      return;
    }
    const e = r.at(-1);
    if (!e || !z.trim()) return;
    if (/^\s*(```|~~~)/.test(z)) zaun = !zaun;
    if (!zaun && /^#{1,2}\s/.test(z)) zu = true;
    const fuss = FUSS.exec(z.trim());
    if (fuss && !(zu && e.datum)) {
      e.datum = fuss[1]!;
      e.stichworte.push(...schlagworte(fuss[3]!));
      e.bibel.push(...bibelstellen(fuss[2] ?? '', true));
      return;
    }
    if (zu) return;
    const bild = /^!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/.exec(z.trim());
    if (bild) { e.bilder.push(bild[1]!); return; }
    if (e.art === 'Frage' && /^- \[ \] /.test(z)) e.offen = true;
    // Die Quelle unter dem Zitat ergibt sich schon aus Buch und Seite.
    if (e.art === 'Zitat' && !quelle && inhalt.at(-1)!.length && /^\(.*\)$/.test(z.trim())) { quelle = true; return; }
    const roh = z.replace(/^(?:- \[.\] |> ?)/, '').replace(/^\\#/, '#');
    inhalt.at(-1)!.push({ z: (e.art === 'Definition' ? roh.replace(/^\*\*(.+?)\*\*/, '$1') : roh).trim(), wort: z.startsWith('>') });
  });
  r.forEach((e, i) => {
    const zeilen = inhalt[i]!, nurWortlaut = e.art === 'Zitat' && zeilen.some((x) => x.wort);
    const text = (x: typeof zeilen) => x.map((y) => y.z).join('\n').trim();
    e.voll = text(nurWortlaut ? zeilen.filter((x) => x.wort) : zeilen);
    const eigenes = nurWortlaut ? text(zeilen.filter((x) => !x.wort)) : '';
    if (eigenes) e.eigenes = eigenes;
    e.text = e.voll.split('\n')[0]!;
    e.stichworte = [...new Map([...e.stichworte, ...schlagworte(`${e.voll}\n${eigenes}`)].map((x) => [x.toLowerCase(), x])).values()];
    e.bibel.push(...bibelstellen(`${e.kapitel}\n${e.voll}\n${eigenes}`));
  });
  return r;
}

/** Was im Dialog steht, bevor es gespeichert ist. Je Buch eines. */
export interface Entwurf { text: string; art: Art; seite: string; bibel: string; stichworte: string[] }
/** `entwurf` ist der einzelne Entwurf aus Versionen vor 0.15. */
export interface Entwuerfe { entwuerfe: Record<string, Partial<Entwurf>>; entwurf: { pfad: string; text: string } | null }
/** Ein Entwurf aus einer früheren Version kennt nur den Text. */
export function entwurfVon(d: Entwuerfe, pfad: string): (Partial<Entwurf> & { text: string }) | null {
  const alt = d.entwurf?.pfad === pfad && d.entwurf.text ? { text: d.entwurf.text } : null;
  const neu = d.entwuerfe?.[pfad];
  return neu ? { ...neu, text: neu.text ?? '' } : alt;
}
/** Nur Seite, Art und Stichworte sind noch kein Entwurf, sie stehen beim Öffnen ohnehin vorbelegt da. */
export function merkeEntwurf(d: Entwuerfe, pfad: string, e: Entwurf | null) {
  const { [pfad]: _, ...andere } = d.entwuerfe ?? {};
  d.entwuerfe = e && (e.text.trim() || e.bibel.trim()) ? { ...andere, [pfad]: e } : andere;
  if (d.entwurf?.pfad === pfad) d.entwurf = null;
}

export type Auswahl = '' | 'offen' | Art;
export interface Filter { suche: string; art: Auswahl; stichwort: string; bibel: string }
/** Alle Suchwörter müssen vorkommen, egal ob im Text, im Kapitel oder im Buchtitel. „Röm 3“ findet auch „Röm 3,21–31“. */
export function findeNotizen<B extends { name: string; notizen: Eintrag[] }>(buecher: B[], f: Filter): { b: B; e: Eintrag }[] {
  const stellen = [...bibelstellen(f.suche, true), ...bibelstellen(f.bibel, true)];
  const worte = bibelstellen(f.suche, true).reduce((s, x) => s.replace(x.text, ' '), f.suche).toLowerCase().split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x));
  const gleich = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  return buecher.flatMap((b) => b.notizen.map((e) => ({ b, e })))
    .filter(({ b, e }) => (!f.art || (f.art === 'offen' ? e.offen : e.art === f.art))
      && (!f.stichwort || e.stichworte.some((x) => gleich(x, f.stichwort)))
      && stellen.every((s) => e.bibel.some((x) => beruehrt(x, s)))
      && worte.every((w) => `${b.name}\n${e.kapitel}\n${e.voll}\n${e.eigenes ?? ''}\n${e.stichworte.map((x) => `#${x}`).join(' ')}`.toLowerCase().includes(w)))
    // Definitionen allein sind ein Glossar, darum alphabetisch.
    .sort((x, y) => (f.art === 'Definition' ? x.e.text.localeCompare(y.e.text, 'de') : y.e.datum.localeCompare(x.e.datum)));
}

/** Häufigste zuerst, mit Anzahl. */
export function alleStichworte(notizen: Eintrag[]): { name: string; anzahl: number }[] {
  const je = new Map<string, { name: string; anzahl: number }>();
  for (const e of notizen) for (const x of e.stichworte) {
    const da = je.get(x.toLowerCase());
    if (da) da.anzahl++; else je.set(x.toLowerCase(), { name: x, anzahl: 1 });
  }
  return [...je.values()].sort((a, b) => b.anzahl - a.anzahl || a.name.localeCompare(b.name, 'de'));
}

export function neueNotizdatei(buchLink: string, name: string): string {
  return `---\nbuch: ${JSON.stringify(`[[${buchLink}]]`)}\n---\n# Lesenotizen zu [[${buchLink}|${name}]]\n`;
}

export function fuegeNotizEin(text: string, n: NeuerEintrag): string {
  // Überschriften im Text würden die Einträge zerteilen.
  const zeilen = n.text.trim().split(/\r?\n/).map((z) => z.replace(/^(#{1,6}\s)/, '\\$1'));
  const inhalt = !n.text.trim() ? [] : n.art === 'Zitat' ? [...zeilen.map((z) => `> ${z}`.trimEnd()), '', `(${n.quelle}${n.seite ? `, ${ort(n.seite, n.einheit)}` : ''})`]
    : n.art === 'Frage' ? zeilen.map((z, i) => (i ? `  ${z}`.trimEnd() : `- [ ] ${z}`))
    : n.art === 'Definition' ? [zeilen.length > 1 ? `**${zeilen[0]}**` : zeilen[0]!.replace(/^(.+?)(?=:\s)/, '**$1**'), ...zeilen.slice(1)] : zeilen;
  if (n.bilder?.length) inhalt.push(...(inhalt.length ? [''] : []), ...n.bilder.map((b) => `![[${b}]]`));
  const kopf = `## ${n.seite ? ort(n.seite, n.einheit) : 'Ohne Seite'} · ${n.art}${n.kapitel ? ` · ${n.kapitel}` : ''}`;
  const bibel = n.bibel?.replace(/[#\n]/g, ' ').trim();
  const fuss = `*${n.datum}*${bibel ? ` · ${bibel}` : ''}${(n.stichworte ?? []).map(alsStichwort).filter(Boolean).map((x) => ` #${x}`).join('')}`;
  const block = [kopf, '', ...inhalt, '', fuss, ''];
  // Nach Seite einsortieren; Einträge ohne Seite stehen am Ende.
  const danach = parseNotizen(text).find((e) => (n.seite === null ? false : e.seite === null || e.seite > n.seite));
  const alle = text.split('\n');
  if (danach) { alle.splice(danach.zeile, 0, ...block); return alle.join('\n'); }
  return `${text.trimEnd()}\n\n${block.join('\n')}`;
}

/** Jeden Tag ein anderes Zitat, den Tag über dasselbe, auch wenn neue Zitate dazukommen. */
export function zitatDesTages<E extends { art: string; text: string }>(eintraege: E[], datum: string): E | null {
  const los = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return (h ^ (h >>> 13)) >>> 0; };
  let bestes: E | null = null, hoechstes = -1;
  for (const e of eintraege) {
    if (e.art !== 'Zitat' || !e.text) continue;
    const wert = los(`${e.text}\n${datum}`);
    if (wert > hoechstes) { bestes = e; hoechstes = wert; }
  }
  return bestes;
}
