// DOI prüfen und Antworten von Crossref und doi.org lesen (CSL-JSON). Ohne Obsidian und ohne Netz, damit es testbar ist.
import { isbn13, klar } from './isbn.ts';
import { liesSpanne, OHNE_ANGABEN, type Verlagsangaben, type Werkart } from './quelle.ts';
import { zahlText } from './kern.ts';

export interface DoiInfo extends Verlagsangaben { titel: string; autor: string; isbn: string; werkart: Werkart }

/** „https://doi.org/10.1515/…“, „doi:10.1515/…“ oder nur die Nummer; null, wenn keine darin steckt. */
export function liesDoi(text: string): string | null {
  let s = text.trim();
  try { s = decodeURIComponent(s); } catch { /* ein einzelnes % gehört zur Nummer */ }
  return /\b10\.\d{4,9}\/[^\s"<>?#]*[^\s"<>?#.,;:]/.exec(s)?.[0] ?? null;
}

const kodiert = (doi: string) => encodeURIComponent(doi).replace(/%2F/g, '/');
/** Crossref kennt die meisten Zeitschriften. doi.org leitet zum zuständigen Dienst weiter, etwa DataCite. */
export const adressen = (doi: string) => ({ crossref: `https://api.crossref.org/works/${encodeURIComponent(doi)}`, doi: `https://doi.org/${kodiert(doi)}` });
export const CSL = 'application/vnd.citationstyles.csl+json';

const erster = (x: unknown): string => klar(String((Array.isArray(x) ? x[0] : x) ?? '').replace(/<[^>]*>/g, ''));
const namen = (x: unknown) => (Array.isArray(x) ? x : []).map((p) => klar(p?.family ? [p.family, p.given].filter(Boolean).join(', ') : String(p?.name ?? p?.literal ?? ''))).filter(Boolean).join('; ');

export function liesCsl(json: unknown): DoiInfo | null {
  const roh = json as Record<string, any> | null, w = roh?.['message'] ?? roh;
  const haupt = erster(w?.title), unter = erster(w?.subtitle);
  if (!haupt) return null;
  const werk = erster(w['container-title']), typ = String(w.type ?? '');
  const werkart: Werkart = !werk || /^(book|monograph|edited-book|reference-book|thesis|dissertation)$/.test(typ) ? '' : /chapter|proceedings-article|paper-conference|section|entry/.test(typ) ? 'Beitrag' : 'Aufsatz';
  const datum = [w['published-print'], w.issued, w['published-online'], w.published].map((x) => x?.['date-parts']?.[0]?.[0]).find(Boolean);
  const seiten = String(w.page ?? '').replace(/\s/g, ''), s = liesSpanne(seiten);
  return {
    ...OHNE_ANGABEN, werkart, autor: namen(w.author) || (werkart ? '' : namen(w.editor)), isbn: [w.ISBN].flat().map((x) => isbn13(String(x ?? ''))).find(Boolean) ?? '',
    titel: unter && !haupt.toLowerCase().includes(unter.toLowerCase()) ? `${haupt}${/[.?!:]$/.test(haupt) ? '' : '.'} ${unter}` : haupt,
    jahr: datum ? String(datum) : '',
    ...(werkart === 'Aufsatz' ? { zeitschrift: werk, jahrgang: erster(w.volume), heft: erster(w.issue) } : { ort: erster(w['publisher-location'] ?? w['publisher-place']), verlag: erster(w.publisher) }),
    ...(werkart === 'Beitrag' ? { sammelband: werk, herausgeber: namen(w.editor) } : {}),
    ...(werkart ? { seitenspanne: s ? (s.von === s.bis ? zahlText(s.von) : `${zahlText(s.von)}–${zahlText(s.bis)}`) : seiten } : {}),
  };
}
