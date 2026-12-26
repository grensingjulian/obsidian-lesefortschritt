// Lesenotizen zum Weitergeben: Zusammenfassung und Karteikarten, reine Logik.
import { kapitelwort, ortText, zahlText, type Buch, type Einheit } from './kern.ts';
import { ARTEN, MEHRZAHL, type Art, type Eintrag } from './notizen.ts';
import { ohneMarkdown } from './zitate.ts';
import { vermerk, versatz, wann, zonenname } from './zeit.ts';
import { englisch, tr } from './sprache.ts';

export interface Buchnotizen { titel: string; quelle: string; fazit: string; bewertung: number; einheit: Einheit; notizen: Eintrag[] }
const REIHENFOLGE: Art[] = ['These', 'Definition', 'Zitat', 'Gedanke', 'Frage'];

/** `bilder` nur für Notizen im Vault: Anderswo wären die Verweise leer. */
export function zusammenfassung(buecher: Buchnotizen[], arten: Art[] = ARTEN, bilder = false): string {
  return buecher.map((b) => {
    const stelle = (e: Eintrag) => (e.seite ? ` (${ortText(e.seite, b.einheit)})` : '');
    const teile = [`# ${b.titel}`];
    if (b.quelle && b.quelle !== b.titel) teile.push(b.quelle);
    if (b.bewertung) teile.push('★'.repeat(b.bewertung) + '☆'.repeat(5 - b.bewertung));
    if (b.fazit) teile.push(b.fazit);
    for (const art of REIHENFOLGE.filter((a) => arten.includes(a))) {
      const eintraege = b.notizen.filter((e) => e.art === art && (e.voll || (bilder && e.bilder.length)));
      if (!eintraege.length) continue;
      teile.push(`## ${tr(MEHRZAHL[art])}`);
      const texte = eintraege.map((e) => {
        const dazu = bilder ? e.bilder.map((x) => `\n  ![[${x}]]`).join('') : '';
        if (art === 'Zitat') return `${e.voll.split('\n').map((z) => `> ${z}`.trimEnd()).join('\n')}${stelle(e)}${dazu.replace(/\n {2}/g, '\n\n')}${e.eigenes ? `\n\n${e.eigenes}` : ''}`;
        const [erste = '', ...rest] = e.voll.split('\n');
        const karte = art === 'Definition' ? begriff(e) : null;
        const text = karte ? `**${karte.vorne}**: ${karte.hinten.replace(/\n/g, '\n  ')}` : [erste, ...rest.map((z) => `  ${z}`)].join('\n');
        return `- ${text}${stelle(e)}${dazu}`;
      });
      teile.push(texte.join(art === 'Zitat' ? '\n\n' : '\n'));
    }
    return teile.join('\n\n');
  }).join('\n\n') + '\n';
}

/** Begriff und Erklärung stehen in getrennten Zeilen oder in einer mit Doppelpunkt. */
function begriff(e: Eintrag): { vorne: string; hinten: string } | null {
  const [erste = '', ...rest] = e.voll.split('\n');
  if (rest.length) return { vorne: erste.replace(/:$/, ''), hinten: rest.join('\n') };
  const m = /^(.+?)(?::|\s[–—=-])\s+(.+)$/.exec(erste);
  return m ? { vorne: m[1]!, hinten: m[2]! } : null;
}

export interface Karte { vorne: string; hinten: string; schlagworte: string[] }
/** Definitionen mit Erklärung und abgehakte Fragen, unter denen eine Antwort steht. */
export function karten(buecher: Buchnotizen[]): Karte[] {
  return buecher.flatMap((b) => b.notizen.flatMap((e) => {
    const [frage = '', ...antwort] = e.voll.split('\n');
    const k = e.art === 'Definition' ? begriff(e) : e.art === 'Frage' && !e.offen && antwort.length ? { vorne: frage, hinten: antwort.join('\n') } : null;
    if (!k) return [];
    return [{ vorne: ohneMarkdown(k.vorne), hinten: `${ohneMarkdown(k.hinten)}\n${[b.titel, e.seite ? ortText(e.seite, b.einheit) : ''].filter(Boolean).join(', ')}`,
      schlagworte: [b.titel, ...e.stichworte].map((x) => x.replace(/\s+/g, '_')) }];
  }));
}

/** Definitionen, aus denen keine Karte wird, weil nur der Begriff dasteht. */
export const ohneErklaerung = (buecher: Buchnotizen[]) => buecher.reduce((n, b) => n + b.notizen.filter((e) => e.art === 'Definition' && e.voll && !begriff(e)).length, 0);

/** Textdatei, die Anki ohne weitere Einstellungen liest: Vorderseite, Rückseite, Schlagworte. */
export function anki(k: Karte[]): string {
  const feld = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\t/g, ' ').replace(/\n/g, '<br>').replace(/^#/, '&#35;'); // eine Zeile mit # am Anfang hält Anki für einen Kommentar
  return ['#separator:tab', '#html:true', '#tags column:3', ...k.map((x) => [feld(x.vorne), feld(x.hinten), feld(x.schlagworte.join(' '))].join('\t'))].join('\n') + '\n';
}

/** Alle Lesezeiten als Tabelle. Strichpunkt und BOM, damit ein deutsches Excel sie ohne Umwege öffnet, auf Englisch Beistrich. */
export function lesezeiten(buecher: { titel: string; autor: string; themen: string[]; buch: Buch }[]): string {
  // Ein Kapitel „=1+1“ würde Excel als Formel ausführen.
  const roh = (s: string | number) => (typeof s === 'string' && /^[=+@\t-]/.test(s) ? `'${s}` : String(s));
  const feld = (s: string | number) => ((englisch() ? /[",\r\n]/ : /[";\r\n]/).test(String(s)) ? `"${roh(s).replace(/"/g, '""')}"` : roh(s));
  const alle = buecher.flatMap((b) => b.buch.sitzungen.map((s) => ({ b, s }))).sort((x, y) => wann(x.s) - wann(y.s));
  // Eine eigene Spalte nur für alle, die unterwegs gelesen haben.
  const reise = alle.some(({ s }) => vermerk(s));
  const zeilen = alle.map(({ b, s }) => [s.datum, s.zeit, s.minuten, b.titel, b.autor, b.themen.join(', '), kapitelwort(s.abschnitt),
    s.seiten ? zahlText(s.seiten.von) : '', s.seiten ? zahlText(s.seiten.bis) : '', !s.seiten ? '' : s.seiten.einheit === '%' ? tr('Prozent') : s.seiten.einheit ? tr('Randnummer') : tr('Seite'), ...(reise ? [zonenname(versatz(s))] : [])]);
  return `\ufeff${[[tr('Datum'), tr('Beginn'), tr('Minuten'), tr('Buch'), tr('Autor'), tr('Themen'), tr('Kapitel¦eins'), tr('Von'), tr('Bis'), tr('Einheit'), ...(reise ? [tr('Zeitzone')] : [])], ...zeilen].map((z) => z.map(feld).join(englisch() ? ',' : ';')).join('\r\n')}\r\n`;
}
