// Quellenangaben und BibTeX, reine Logik.

export interface Verlagsangaben { auflage: string; ort: string; verlag: string; jahr: string }
export const VERLAGSFELDER: [keyof Verlagsangaben, string][] = [['auflage', 'Auflage'], ['ort', 'Ort'], ['verlag', 'Verlag'], ['jahr', 'Jahr']];
export interface Quelle extends Verlagsangaben { titel: string; autor: string; isbn: string }

/** „Popper, Karl R.: Logik der Forschung, 11. Aufl., Tübingen: Mohr Siebeck 2005“ */
export function zitation(q: Quelle): string {
  const verlag = [[q.ort, q.verlag].filter(Boolean).join(': '), q.jahr].filter(Boolean).join(' ');
  return [q.autor ? `${q.autor}: ${q.titel}` : q.titel, q.auflage, verlag].filter(Boolean).join(', ');
}

/** Namen für BibTeX. „Muster, Eva“ ist eine Person, „Eva Muster, Max Beispiel“ sind zwei. */
export function personen(autor: string): string[] {
  if (autor.includes(';')) return autor.split(';').map((x) => x.trim()).filter(Boolean);
  const teile = autor.split(',').map((x) => x.trim()).filter(Boolean);
  const mehrere = teile.length > 1 && teile.every((x) => /^\p{Lu}\S*\s+\S/u.test(x));
  return mehrere ? teile : teile.length ? [teile.join(', ')] : [];
}

/** „Muster, Eva“ und „Eva Muster“ → „Muster“ */
export const nachname = (name: string) => (name.includes(',') ? name.split(',')[0]! : name.split(/\s+/).at(-1)!);

const ascii = (s: string) => s.replace(/[äÄ]/g, 'ae').replace(/[öÖ]/g, 'oe').replace(/[üÜ]/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
const maskiert = (s: string) => s.replace(/[\\{}]/g, '').replace(/[&%$#_]/g, '\\$&');

export function bibtex(quellen: Quelle[]): string {
  const vergeben = new Map<string, number>();
  return quellen.map((q) => {
    const namen = personen(q.autor);
    const basis = ascii((namen[0] ? nachname(namen[0]) : '') || q.titel.split(/\s+/)[0]!) + (/\d{4}/.exec(q.jahr)?.[0] ?? '') || 'buch';
    const n = vergeben.get(basis) ?? 0;
    vergeben.set(basis, n + 1);
    // „11. Aufl.“ → 11, aber „3., durchgesehene Auflage“ bleibt Text.
    const auflage = /^(\d+)\.?\s*(?:Aufl\.?|Auflage)?$/i.exec(q.auflage)?.[1] ?? q.auflage;
    const felder = { author: namen.join(' and '), title: q.titel, edition: auflage, address: q.ort, publisher: q.verlag, year: q.jahr, isbn: q.isbn };
    return `@book{${basis}${n ? String.fromCharCode(96 + Math.min(n, 26)) : ''},\n${Object.entries(felder).filter(([, v]) => v).map(([f, v]) => `  ${f} = {${maskiert(v)}}`).join(',\n')}\n}\n`;
  }).join('\n');
}
