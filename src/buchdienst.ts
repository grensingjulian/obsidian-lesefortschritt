// Abfragen im Netz, nur nach einem Tipp auf „Suchen“.
import { requestUrl } from 'obsidian';
import * as isbn from './isbn.ts';
import * as doi from './doi.ts';
import { tr } from './sprache.ts';

export async function hole(url: string, kopf?: Record<string, string>) {
  // requestUrl statt fetch: Die Dienste erlauben keine Anfragen aus fremden Webseiten (CORS).
  const antwort = await Promise.race([
    requestUrl({ url, throw: false, ...(kopf ? { headers: kopf } : {}) }),
    new Promise<never>((_, nein) => window.setTimeout(() => nein(new Error(tr('Zeitüberschreitung'))), 15000)),
  ]);
  if (antwort.status !== 200) throw new Error(tr`Antwort ${antwort.status}`);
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
  let grund = '';
  for (const lies of [() => hole(crossref), () => hole(direkt, { Accept: doi.CSL })]) {
    try {
      const info = doi.liesAntwort((await lies()).text);
      grund = '';
      if (info) return [info];
    } catch (e) { grund = e instanceof Error ? e.message : ''; }
  }
  // 429 heißt nur: gerade zu viele Anfragen.
  throw new Error(/^Antwort 4(?!29)/.test(grund) || !grund ? tr('Zu dieser DOI wurde nichts gefunden. Du kannst die Angaben händisch eintragen.') : tr('Die Suche ist nicht erreichbar. Besteht eine Internetverbindung?'));
}
