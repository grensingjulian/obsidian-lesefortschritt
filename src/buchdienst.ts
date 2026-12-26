// Abfragen im Netz, nur nach einem Tipp auf „Suchen“.
import { requestUrl } from 'obsidian';
import * as isbn from './isbn.ts';
import * as doi from './doi.ts';
import { tr } from './sprache.ts';

/** Der Dienst hat geantwortet, aber nicht mit dem Gesuchten. Ohne Netz gibt es keinen Status. */
class Antwortfehler extends Error {
  status: number;
  constructor(status: number) { super(tr`Antwort ${status}`); this.status = status; }
}

export async function hole(url: string, kopf?: Record<string, string>) {
  // requestUrl statt fetch: Die Dienste erlauben keine Anfragen aus fremden Webseiten (CORS).
  const antwort = await Promise.race([
    requestUrl({ url, throw: false, ...(kopf ? { headers: kopf } : {}) }),
    new Promise<never>((_, nein) => window.setTimeout(() => nein(new Error(tr('Zeitüberschreitung'))), 15000)),
  ]);
  if (antwort.status !== 200) throw new Antwortfehler(antwort.status);
  return antwort;
}

export async function sucheIsbn(nummer: string): Promise<isbn.BuchInfo[]> {
  const { dnb, openLibrary } = isbn.adressen(nummer);
  const [a, b] = await Promise.allSettled([
    hole(dnb).then((r) => isbn.alleDnb(r.text)),
    hole(openLibrary).then((r) => isbn.liesOpenLibrary(r.json, nummer)),
  ]);
  const buecher = isbn.treffer(nummer, a.status === 'fulfilled' ? a.value : [], b.status === 'fulfilled' ? b.value : null);
  if (buecher.length) return buecher;
  if (a.status === 'rejected' && b.status === 'rejected') throw new Error(tr('Die Buchdienste sind nicht erreichbar. Besteht eine Internetverbindung?'));
  if (a.status === 'rejected' || b.status === 'rejected') throw new Error(tr('Nicht gefunden, aber ein Buchdienst war nicht erreichbar. Versuch es später noch einmal.'));
  throw new Error(tr('Zu dieser ISBN wurde nichts gefunden. Du kannst das Buch händisch anlegen.'));
}

/** Erst Crossref, dann der Dienst, bei dem die DOI eingetragen ist. */
export async function sucheDoi(nummer: string): Promise<doi.DoiInfo[]> {
  const { crossref, doi: direkt } = doi.adressen(nummer);
  let gestoert = false;
  for (const lies of [() => hole(crossref), () => hole(direkt, { Accept: doi.CSL })]) {
    try {
      const info = doi.liesAntwort((await lies()).text);
      gestoert = false;
      if (info) return [info];
    // Nur 4xx heißt: unbekannt. 429 heißt bloß: gerade zu viele Anfragen.
    } catch (e) { gestoert = !(e instanceof Antwortfehler && e.status >= 400 && e.status < 500 && e.status !== 429); }
  }
  throw new Error(gestoert ? tr('Die Suche ist nicht erreichbar. Besteht eine Internetverbindung?') : tr('Zu dieser DOI wurde nichts gefunden. Du kannst die Angaben händisch eintragen.'));
}
