// Strichlisten einlesen, wie man sie abtippt, einfügt oder von einem Foto abschreiben lässt. Reine Logik ohne Obsidian.
import { GRUPPEN, liesStellen, MAL_HOECHSTENS, stellenText, type Strich } from './bibellesen.ts';
import { buchKuerzel, zeigeStellen } from './bibel.ts';
import { tr } from './sprache.ts';

/** Namen für mehrere Bücher auf einmal */
const SAMMEL: Record<string, string> = { at: 'Gen–Mal', 'altes testament': 'Gen–Mal', nt: 'Mt–Offb', 'neues testament': 'Mt–Offb', bibel: 'Gen–Offb', 'ganze bibel': 'Gen–Offb', 'die ganze bibel': 'Gen–Offb',
  ot: 'Gen–Mal', 'old testament': 'Gen–Mal', 'new testament': 'Mt–Offb', bible: 'Gen–Offb', 'whole bible': 'Gen–Offb', 'the whole bible': 'Gen–Offb', gospels: 'Mt–Joh', 'the gospels': 'Mt–Joh', torah: 'Gen–Dtn',
  evangelien: 'Mt–Joh', paulusbriefe: 'Röm–Phlm', 'mosebücher': 'Gen–Dtn', 'bücher mose': 'Gen–Dtn', 'fünf bücher mose': 'Gen–Dtn', tora: 'Gen–Dtn', pentateuch: 'Gen–Dtn' };
const VORNE = /^(\d{1,3})\s*(?:×|x|mal|times)\s+(.+)$/i;
const HINTEN = /^(.*?\D)(\d{1,3})\s*(?:×|x|mal|times)\.?$/i;
const STRICHE = /^(.+?)(?:\s+\|\s+|\s*[:=]\s*|\s+)((?:[I|/✓✔☑x×+l]\s*)+)$/i;
const ZAHL = /^(.+?)(\s*[:=|→\t]\s*|;|\s+[–—-]\s+)(\d{1,3})$/;

/** Trennt die Anzahl ab. Ohne Angabe heißt eine Stelle auf der Liste: einmal gelesen. `null`: noch nichts eingetragen. */
function trenne(z: string): { was: string; mal: number } | null {
  if (/[:=|]\s*$/.test(z) && !/\s\|+$/.test(z)) return null;
  let m = VORNE.exec(z);
  if (m) return { was: m[2]!, mal: Number(m[1]) };
  if ((m = HINTEN.exec(z))) return { was: m[1]!.replace(/\s*[:=|;,→–-]?\s*$/, ''), mal: Number(m[2]) };
  if ((m = STRICHE.exec(z))) return { was: m[1]!, mal: m[2]!.replace(/\s/g, '').length };
  // „Joh 3:16“ und „Röm 3 – 5“ sind Stellen, „Joh: 3“ und „Röm – 5“ sind Zahlen dazu.
  if ((m = ZAHL.exec(z)) && !(/\d$/.test(m[1]!) && (m[2] === ':' || /[–—-]/.test(m[2]!)))) return { was: m[1]!, mal: Number(m[3]) };
  return { was: z, mal: 1 };
}

/** Eine Zeile je Stelle: „Röm 5x“, „Ps 23 ||||“, „3x Gal“, „NT: 2“, auch als Tabelle oder Liste. Gleiche Stellen werden zusammengezählt. */
export function liesStrichliste(text: string): { striche: Strich[]; unklar: string[] } {
  const je = new Map<string, Strich>(), unklar: string[] = [];
  for (const roh of text.replace(/\u00a0/g, ' ').split(/\r?\n/)) {
    let z = roh.trim();
    // Überschriften, Tabellenkopf und offene Aufgaben
    if (!z || z.startsWith('#') || /^[|\s:-]*-[|\s:-]*$/.test(z) || /^[-*+]\s+\[ \]/.test(z) || /^\|?\s*(?:Buch|Bibelbuch|Stelle|Bibelstelle|Book|Passage)\s*[|;,\t]/i.test(z)) continue;
    z = z.replace(/^[-*+•]\s+(?:\[[^\]]\]\s+)?/, '').replace(/^\|(.*?)\|?$/, '$1').replace(/"/g, '').replace(/~~([I|l/]{4})~~/g, '$1|').trim();
    const t = trenne(z);
    if (!t || !t.mal) continue;
    const was = t.was.trim().replace(/[:=|]$/, '').trim();
    const { stellen, unklar: fehlt } = liesStellen(SAMMEL[was.toLowerCase()] ?? was.replace(/,\s+(?=(?:[1-5]\.?\s?)?\p{L})/gu, '; '));
    if (!stellen.length || fehlt.length || t.mal > MAL_HOECHSTENS) { unklar.push(roh.trim()); continue; }
    const name = stellenText(stellen), da = je.get(name);
    if (da) da.mal = Math.min(MAL_HOECHSTENS, da.mal + t.mal);
    else je.set(name, { stellen, mal: t.mal });
  }
  return { striche: [...je.values()], unklar };
}

/** Vorlage zum Ausfüllen. Zeilen ohne Zahl werden übersprungen. */
export const alleBuecher = () => GRUPPEN.map((g) => `# ${tr(g.name)}\n${g.buecher().map((x) => `${buchKuerzel(x)}: `).join('\n')}`).join('\n');
/** Für die Anzeige: „Ganze Bibel“ statt einer langen Reihe */
export function strichName(s: Strich): string {
  const name = stellenText(s.stellen), sammel = ([['Gen–Offb', 'Ganze Bibel'], ['Gen–Mal', 'Altes Testament'], ['Mt–Offb', 'Neues Testament']] as const).find(([x]) => stellenText(liesStellen(x).stellen) === name)?.[1];
  return sammel ? tr(sammel) : zeigeStellen(name);
}
