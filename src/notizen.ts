// Lesenotizen: eine eigenständige Notiz je Buch, Einträge nach Seite geordnet.
import { ort } from './kern.ts';

export type Art = 'Gedanke' | 'Zitat' | 'Frage' | 'These';
export const ARTEN: Art[] = ['Gedanke', 'Zitat', 'Frage', 'These'];
export interface Eintrag {
  seite: number | null; art: Art; kapitel: string;
  /** Erste Zeile, für die kurze Vorschau */
  text: string;
  /** Ganzer Text ohne Datum und Quellenangabe */
  voll: string;
  datum: string; offen: boolean; zeile: number;
}
export interface NeuerEintrag { seite: number | null; art: Art; kapitel: string; text: string; datum: string; quelle: string; prozent?: boolean }

const KOPF = /^## (?:S\. (\d+)|(\d+) %|Ohne Seite) · (Gedanke|Zitat|Frage|These)(?: · (.*))?$/;

export function parseNotizen(text: string): Eintrag[] {
  const r: Eintrag[] = [];
  const inhalt: string[][] = [];
  text.split(/\r?\n/).forEach((z, zeile) => {
    const k = KOPF.exec(z);
    if (k) {
      r.push({ seite: k[1] ?? k[2] ? Number(k[1] ?? k[2]) : null, art: k[3] as Art, kapitel: k[4] ?? '', text: '', voll: '', datum: '', offen: false, zeile });
      inhalt.push([]);
      return;
    }
    const e = r.at(-1);
    if (!e || !z.trim()) return;
    const datum = /^\*(\d{4}-\d{2}-\d{2})\*$/.exec(z.trim())?.[1];
    if (datum) { e.datum = datum; return; }
    if (e.art === 'Frage' && /^- \[ \] /.test(z)) e.offen = true;
    // Die Quelle unter dem Zitat ergibt sich schon aus Buch und Seite.
    if (e.art === 'Zitat' && inhalt.at(-1)!.length && /^\(.*\)$/.test(z.trim())) return;
    inhalt.at(-1)!.push(z.replace(/^(?:- \[.\] |> ?)/, '').replace(/^\\#/, '#').trim());
  });
  r.forEach((e, i) => { e.text = inhalt[i]![0] ?? ''; e.voll = inhalt[i]!.join('\n'); });
  return r;
}

export type Auswahl = '' | 'offen' | Art;
/** Alle Suchwörter müssen vorkommen, egal ob im Text, im Kapitel oder im Buchtitel. */
export function findeNotizen<B extends { name: string; notizen: Eintrag[] }>(buecher: B[], suche: string, auswahl: Auswahl): { b: B; e: Eintrag }[] {
  const worte = suche.toLowerCase().split(/\s+/).filter(Boolean);
  return buecher.flatMap((b) => b.notizen.map((e) => ({ b, e })))
    .filter(({ b, e }) => (!auswahl || (auswahl === 'offen' ? e.offen : e.art === auswahl))
      && worte.every((w) => `${b.name}\n${e.kapitel}\n${e.voll}`.toLowerCase().includes(w)))
    .sort((x, y) => y.e.datum.localeCompare(x.e.datum));
}

export function neueNotizdatei(buchLink: string, name: string): string {
  return `---\nbuch: ${JSON.stringify(`[[${buchLink}]]`)}\n---\n# Lesenotizen zu [[${buchLink}|${name}]]\n`;
}

export function fuegeNotizEin(text: string, n: NeuerEintrag): string {
  // Überschriften im Text würden die Einträge zerteilen.
  const zeilen = n.text.trim().split(/\r?\n/).map((z) => z.replace(/^(#{1,6}\s)/, '\\$1'));
  const inhalt = n.art === 'Zitat' ? [...zeilen.map((z) => `> ${z}`.trimEnd()), '', `(${n.quelle}${n.seite ? `, ${ort(n.seite, n.prozent)}` : ''})`]
    : n.art === 'Frage' ? zeilen.map((z, i) => (i ? `  ${z}`.trimEnd() : `- [ ] ${z}`)) : zeilen;
  const kopf = `## ${n.seite ? ort(n.seite, n.prozent) : 'Ohne Seite'} · ${n.art}${n.kapitel ? ` · ${n.kapitel}` : ''}`;
  const block = [kopf, '', ...inhalt, '', `*${n.datum}*`, ''];
  // Nach Seite einsortieren; Einträge ohne Seite stehen am Ende.
  const danach = parseNotizen(text).find((e) => (n.seite === null ? false : e.seite === null || e.seite > n.seite));
  const alle = text.split('\n');
  if (danach) { alle.splice(danach.zeile, 0, ...block); return alle.join('\n'); }
  return `${text.trimEnd()}\n\n${block.join('\n')}`;
}
