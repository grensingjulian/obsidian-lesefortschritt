// Termine und Leseziele als lesbare Notiz im Vault, reine Logik.
import { haengeAn, istDatum } from './kern.ts';
import { gleicheMarke } from './lernen.ts';
import type { Ziel } from './rueckblick.ts';

/** Teile der Bibel, die zu einem Termin gehören. Es zählt, was seit `ab` gelesen ist, ohne Datum alles. */
export interface Bibelteil { text: string; ab: string }
export interface Termin { marke: string; datum: string; bibel?: Bibelteil }
export interface Planung { termine: Termin[]; ziele: Ziel[] }

const ALLE = 'Alle Bücher';
// Dahinter darf Eigenes stehen, etwa „(Raum 5)“.
const TERMIN = /^\s*[-*+] (\d{4}-\d{2}-\d{2}) \| #?((?:termin|prüfung)\/\S+)(\s.*)?$/iu;
const BIBELTEIL = /\s*\|\s*Bibel(?:\s+ab\s+(\d{4}-\d{2}-\d{2}))?:([^|]*)/i;
const ZIEL = /^\s*[-*+] (.+) \| (\d+) min \| (Tag|Woche)\s*$/;
export const PLANDATEI = `---
leseplan: true
---
# Leseplan

Termine und Leseziele des Plugins „Lesefortschritt“. Du kannst sie hier oder im Plugin ändern.
`;

export const gleichesZiel = (a: Ziel, b: Ziel) => a.thema === b.thema && a.je === b.je;
const liesTermin = (z: string): Termin | null => {
  const m = TERMIN.exec(z);
  if (!m || !istDatum(m[1]!)) return null;
  const b = BIBELTEIL.exec(m[3] ?? ''), text = b?.[2]!.trim();
  return { datum: m[1]!, marke: m[2]!.normalize('NFC'), ...(text ? { bibel: { text, ab: b![1] && istDatum(b![1]) ? b![1] : '' } } : {}) };
};
const liesZiel = (z: string): Ziel | null => {
  const m = ZIEL.exec(z);
  return m && Number(m[2]) > 0 ? { thema: m[1] === ALLE ? '' : m[1]!, minuten: Number(m[2]), je: m[3] === 'Tag' ? 'tag' : 'woche' } : null;
};

export function parsePlan(text: string): Planung {
  const zeilen = text.split(/\r?\n/);
  return { termine: zeilen.flatMap((z) => liesTermin(z) ?? []), ziele: zeilen.flatMap((z) => liesZiel(z) ?? []) };
}

/** Bei mehreren Notizen, etwa durch eine Sync-Kopie, gilt der erste Eintrag. */
export function vereinePlaene(plaene: Planung[]): Planung {
  const r: Planung = { termine: [], ziele: [] };
  for (const p of plaene) {
    for (const t of p.termine) if (!r.termine.some((x) => gleicheMarke(x.marke, t.marke))) r.termine.push(t);
    for (const z of p.ziele) if (!r.ziele.some((x) => gleichesZiel(x, z))) r.ziele.push(z);
  }
  return r;
}

/** Ersetzt die erste passende Zeile und entfernt weitere. Alles andere in der Notiz bleibt stehen. */
export function ersetze(text: string, ueberschrift: string, trifft: (z: string) => boolean, neu: string | null): string {
  const zeilen = text.split('\n');
  const i = zeilen.findIndex(trifft);
  if (i < 0) return neu ? haengeAn(text, ueberschrift, neu) : text;
  return zeilen.flatMap((z, j) => (j === i ? (neu ? neu : []) : trifft(z) ? [] : z)).join('\n');
}

export function setzeTermin(text: string, weg: string[], neu: Termin | null): string {
  const trifft = (z: string) => { const t = liesTermin(z); return !!t && weg.some((m) => gleicheMarke(m, t.marke)); };
  // Eigenes hinter dem Termin bleibt stehen.
  const eigenes = TERMIN.exec(text.split('\n').find(trifft) ?? '')?.[3]?.replace(BIBELTEIL, '').trimEnd() ?? '', b = neu?.bibel;
  return ersetze(text, 'Termine', trifft, neu && `- ${neu.datum} | #${neu.marke}${eigenes}${b ? ` | Bibel${b.ab ? ` ab ${b.ab}` : ''}: ${b.text}` : ''}`);
}
export function setzeZiel(text: string, weg: Ziel[], neu: Ziel | null): string {
  return ersetze(text, 'Leseziele', (z) => { const x = liesZiel(z); return !!x && weg.some((y) => gleichesZiel(x, y)); },
    neu && `- ${neu.thema || ALLE} | ${neu.minuten} min | ${neu.je === 'tag' ? 'Tag' : 'Woche'}`);
}

/** Übernimmt Einträge aus den Plugin-Daten früherer Versionen. Was in der Notiz steht, geht vor. */
export function uebernimm(text: string, alt: Planung): string {
  const da = parsePlan(text);
  let r = text;
  for (const t of alt.termine) if (istDatum(t.datum) && !da.termine.some((x) => gleicheMarke(x.marke, t.marke))) r = setzeTermin(r, [t.marke], t);
  for (const z of alt.ziele) if (!da.ziele.some((x) => gleichesZiel(x, z))) r = setzeZiel(r, [z], z);
  return r;
}
