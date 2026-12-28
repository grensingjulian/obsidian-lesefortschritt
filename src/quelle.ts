// Quellenangaben und BibTeX, reine Logik.

import { bereich, HOECHSTE, liesZahl, stellenangabe, zahlText } from './kern.ts';
import { englisch, tr } from './sprache.ts';

/** Leer heißt Buch. „Aufsatz“ steht in einer Zeitschrift, „Beitrag“ in einem Sammelband. */
export type Werkart = '' | 'Aufsatz' | 'Beitrag';
export const WERKARTEN: [Werkart, string][] = [['', 'Buch'], ['Aufsatz', 'Aufsatz in einer Zeitschrift'], ['Beitrag', 'Beitrag in einem Sammelband']];
export interface Verlagsangaben { untertitel?: string; auflage: string; ort: string; verlag: string; jahr: string; zeitschrift: string; jahrgang: string; heft: string; sammelband: string; herausgeber: string; seitenspanne: string }
/** Reihenfolge wie in den Dialogen, mit den Werkarten, für die das Feld gilt. */
export const VERLAGSFELDER: [keyof Verlagsangaben, string, Werkart[]][] = [
  ['untertitel', 'Untertitel', ['', 'Aufsatz', 'Beitrag']],
  ['zeitschrift', 'Zeitschrift', ['Aufsatz']], ['jahrgang', 'Jahrgang', ['Aufsatz']], ['heft', 'Heft', ['Aufsatz']],
  ['sammelband', 'Titel des Sammelbands', ['Beitrag']], ['herausgeber', 'Herausgeber', ['Beitrag']],
  ['seitenspanne', 'Seiten (von–bis)', ['Aufsatz', 'Beitrag']],
  ['auflage', 'Auflage', ['', 'Beitrag']], ['ort', 'Ort', ['', 'Beitrag']], ['verlag', 'Verlag', ['', 'Beitrag']], ['jahr', 'Jahr', ['', 'Aufsatz', 'Beitrag']],
];
export const OHNE_ANGABEN = Object.fromEntries(VERLAGSFELDER.map(([x]) => [x, ''])) as unknown as Verlagsangaben;
/** Was die ISBN eines Sammelbands über einen Beitrag darin sagt */
export const BANDFELDER: (keyof Verlagsangaben)[] = ['sammelband', 'herausgeber', 'auflage', 'ort', 'verlag', 'jahr'];
export interface Quelle extends Verlagsangaben { titel: string; autor: string; isbn: string; doi: string; werkart: Werkart }

/** Aus den Eigenschaften der Notiz. Wer nur „zeitschrift“ einträgt, meint einen Aufsatz. */
export const liesWerkart = (art: string, q: Verlagsangaben): Werkart =>
  WERKARTEN.find(([x]) => x && x === art)?.[0] ?? (q.zeitschrift ? 'Aufsatz' : q.sammelband ? 'Beitrag' : '');


// ---------- Titel ----------

export const dateiname = (titel: string) => titel.replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+/, '').trim().slice(0, 120).trim();
const glatt = (s: string) => s.replace(/\s+/g, ' ').trim();
/** Eigenschaft „titel“: nur nötig, wenn der Dateiname etwas weglässt, etwa bei „Was ist der Mensch?“. */
export const titelfeld = (titel: string) => (glatt(titel) === dateiname(titel) ? '' : glatt(titel));
/**
 * Die Eigenschaft gilt nur, solange sie zum Dateinamen passt. Wer die Datei außerhalb des Plugins umbenennt,
 * meint den neuen Namen, und ein veralteter Titel stünde sonst unbemerkt in jeder Quellenangabe.
 */
export const buchtitel = (basename: string, feld: string) => (feld && dateiname(feld) === basename ? glatt(feld) : basename);

/** Was nach einer ISBN-Suche im Feld steht: das Gefundene; sonst bleibt nur, was nicht aus der vorigen Suche stammt. */
export const nachSuche = (jetzt: string, gefunden: string, vorige: string, start: string) => gefunden || (vorige && jetzt === vorige ? start : jetzt);

// ---------- Quellenangabe ----------

/** „Einführung. Ein Lehrbuch“, nach „?“ und „!“ ohne Punkt. Steht der Untertitel schon im Titel, kommt er nicht noch einmal. */
export const mitUntertitel = (q: { titel: string; untertitel?: string }, trenner = '.') =>
  (q.untertitel && !q.titel.toLowerCase().endsWith(q.untertitel.toLowerCase()) ? `${q.titel}${/[?!.:]$/.test(q.titel) ? '' : trenner} ${q.untertitel}` : q.titel);

/** „123-145“, „S. 123–145“ oder „123“; null, wenn es keine Seiten sind („e0123“). */
export function liesSpanne(text: string): { von: number; bis: number } | null {
  const m = /^(?:S\.|pp?\.)?\s*(\d+|[ivxlcdm]+)(?:\s*[–—-]+\s*(\d+|[ivxlcdm]+))?$/i.exec(text.trim());
  const von = m ? liesZahl(m[1]!) : NaN, bis = m?.[2] ? liesZahl(m[2]) : von;
  return Number.isNaN(von) || Number.isNaN(bis) || bis > HOECHSTE ? null : bereich(von, bis, '');
}
const spanneText = (text: string) => { const s = liesSpanne(text); return s ? stellenangabe(s) : text && tr`S. ${text}`; };

/**
 * „Popper, Karl R.: Logik der Forschung, 11. Aufl., Tübingen: Mohr Siebeck 2005“
 * „Muster, Eva: Gnade, in: ZThK 102 (2005), Heft 3, S. 123–145“
 * „Muster, Eva: Gnade, in: Beispiel, Max (Hg.): Gott und Mensch, Tübingen: Mohr Siebeck 2005, S. 123–145“
 */
export function zitation(q: Quelle): string {
  const verlag = [[q.ort, q.verlag].filter(Boolean).join(': '), q.jahr].filter(Boolean).join(' ');
  const autor = englisch() && istHerausgeber(q.autor) ? alsHg(ohneHg(q.autor)) : q.autor;
  const mitAutor = [autor, mitUntertitel(q)].filter(Boolean).join(': '), seiten = spanneText(q.seitenspanne);
  if (q.werkart === 'Aufsatz') {
    const wo = [q.zeitschrift, q.jahrgang, q.jahr && `(${q.jahr})`].filter(Boolean).join(' ');
    return [mitAutor, wo && `in: ${wo}`, q.heft && tr`Heft ${q.heft}`, seiten].filter(Boolean).join(', ');
  }
  if (q.werkart === 'Beitrag') {
    const hg = q.herausgeber && alsHg(ohneHg(q.herausgeber)), wo = [hg, q.sammelband].filter(Boolean).join(': ');
    return [mitAutor, wo && `in: ${wo}`, q.auflage, verlag, seiten].filter(Boolean).join(', ');
  }
  return [mitAutor, q.auflage, verlag].filter(Boolean).join(', ');
}

/** Was für eine brauchbare Angabe mindestens fehlt. */
export const fehlendes = (q: Quelle): string => (q.jahr || (q.werkart === 'Aufsatz' ? q.zeitschrift : q.werkart ? q.sammelband : q.verlag) ? ''
  : tr`${q.werkart === 'Aufsatz' ? tr('Zeitschrift') : q.werkart ? tr('Sammelband') : tr('Verlag')} und Jahr fehlen`);

/** „3 Bücher, 1 Aufsatz“ */
export function werkzahl(werke: { quelle: { werkart: Werkart } }[]): string {
  const a = werke.filter((x) => x.quelle.werkart).length, b = werke.length - a;
  return [b || !a ? (b === 1 ? tr('1 Buch') : tr`${b} Bücher`) : '', a ? (a === 1 ? tr('1 Aufsatz') : tr`${a} Aufsätze`) : ''].filter(Boolean).join(', ');
}

/** Hängt die zitierte Seite an. Bei Aufsätzen steht davor schon, wo sie zu finden sind: „S. 123–145, hier S. 130“. */
export const mitSeite = (q: Quelle, seite: string) => [zitation(q), seite && `${q.werkart && q.seitenspanne ? tr('hier ') : ''}${seite}`].filter(Boolean).join(', ');

// ---------- Namen ----------

const HERAUSGEBER = /\s*(?:\((?:Hg|Hgg|Hrsg|Hrg|eds?)\.?\)|,?\s(?:Hg|Hgg|Hrsg|Hrg)\.?(?=\s*(?:;|$)))/gi;
/** Im Feld „Herausgeber“ steht „(Hg.)“ manchmal schon, manchmal nicht. */
export const ohneHg = (namen: string) => namen.replace(HERAUSGEBER, '').replace(/^\s*(?:hg|hrsg|herausgegeben)\.?\s+(?:v\.|von)\s+/i, '').trim();
export const istHerausgeber = (autor: string) => autor.search(HERAUSGEBER) >= 0;
/** „Muster, Eva (Hg.)“, auf Englisch „(ed.)“ oder bei mehreren „(eds.)“ */
export const alsHg = (namen: string) => (englisch() && (personen(namen).length > 1 || mitWeiteren(namen)) ? `${namen} (eds.)` : tr`${namen} (Hg.)`);
const WEITERE = /,?\s+(?:u\.\s?a\.|et\s+al\.?)\s*$/i;
export const mitWeiteren = (autor: string) => WEITERE.test(autor.replace(HERAUSGEBER, ''));

// Ohne Vornamen lässt sich „García Márquez, Gabriel José“ nicht von „Eva Muster, Max Beispiel“ unterscheiden.
const VORNAMEN = new Set(`Adolf Albert Albrecht Alexander Alfred Andreas Anna Anne Annette Anton Antonio Arthur August Barbara Benedikt Bernd Bernhard Birgit Bruno Carl Carlos Charles Christian Christina Christine Christoph Claudia Claus Daniel David Dieter Dietrich Dirk Dorothea Eberhard Eduard Elisabeth Emil Erich Erika Ernst Eva Felix Ferdinand Francisco Frank Franz Friedrich Fritz Gabriel Gabriele Georg George Gerd Gerhard Gertrud Gottfried Gottlieb Gunther Günter Günther Gustav Hanna Hannah Hans Harald Heinrich Heinz Helga Helmut Henri Herbert Hermann Horst Hubert Hugo Ingrid Jakob James Jan Jean Joachim Johann Johanna Johannes John Jorge Josef Joseph José Juan Julia Jürgen Karin Karl Katharina Klaus Konrad Kurt Leo Leonardo Lothar Louis Ludwig Luis Manfred Manuel Margarete Maria Marie Markus Martin Mary Matthias Max Michael Miguel Monika Nikolaus Norbert Oskar Oswald Otto Paul Paulo Pedro Peter Petra Philipp Pierre Rainer Ralf Reinhard Reinhold Renate Richard Robert Rolf Rudolf Ruth Sabine Sebastian Siegfried Simone Stefan Stephan Susanne Theodor Thomas Tobias Ulrich Ulrike Ursula Uwe Viktor Walter Werner Wilfried Wilhelm William Wolfgang Wolfhart`.split(' '));
const istVorname = (wort: string) => wort.split('-').every((x) => VORNAMEN.has(x)) || /^(?:\p{Lu}\.-?)+$/u.test(wort);

/** Päpste und Körperschaften haben keinen Nachnamen: „Benedikt XVI.“, „Evangelische Kirche in Deutschland“. */
const istEigenname = (name: string) => !name.includes(',') && (/\s[IVXL]+\.?$/.test(name) || /\s(?:in|für|des|zur|zum|of|the|for|and|und)\s/i.test(name) || /(?:Kirche|Church|Konferenz|Conference|Institut\p{L}*|Verlag|Gesellschaft|Society|Universität|University)$/iu.test(name));

/** „A und B“, „A & B“, „A / B“ */
function getrennt(text: string): string[] {
  const teile = text.split(/\s*[/&]\s*|\s+(?:und|and)\s+/).map((x) => x.trim()).filter(Boolean);
  // Nicht „Rat für Kirche und Diakonie“: Jeder Teil muss für sich ein Name sein.
  return teile.length > 1 && teile.every((x) => /^\p{L}/u.test(x) && !istEigenname(x)) ? teile : [text];
}

/** Namen einzeln, ohne „(Hg.)“. „Muster, Eva“ ist eine Person, „Eva Muster, Max Beispiel“ sind zwei. */
export function personen(autor: string): string[] {
  const text = ohneHg(autor).replace(WEITERE, '');
  if (text.includes(';')) return text.split(';').map((x) => x.trim()).filter(Boolean).flatMap(getrennt);
  return getrennt(text).flatMap((x) => {
    const teile = x.split(',').map((y) => y.trim()).filter(Boolean);
    const worte = teile.map((y) => y.split(/\s+/));
    if (teile.length > 1 && teile.every((y) => /^\p{Lu}\S*\s+\S/u.test(y))) {
      return teile.length === 2 && !istVorname(worte[0]![0]!) && worte[1]!.every(istVorname) ? [teile.join(', ')] : teile;
    }
    // „Pannenberg, Wolfhart, Moltmann, Jürgen“
    if (teile.length > 3 && teile.length % 2 === 0 && worte.every((w, i) => i % 2 === 0 || istVorname(w[0]!))) return teile.flatMap((y, i) => (i % 2 ? [] : [`${y}, ${teile[i + 1]}`]));
    return teile.length ? [teile.join(', ')] : [];
  });
}

const ZUSATZ = /,?\s+(?:Jr|Sr|jun|sen)\.?$/i;
/** „Muster, Eva“ und „Eva Muster“ → „Muster“ */
export const nachname = (name: string) => (name.includes(',') && !ZUSATZ.test(name) ? name.split(',')[0]! : istEigenname(name) ? name : name.replace(ZUSATZ, '').split(',')[0]!.split(/\s+/).at(-1)!);

/** Open Library nennt Vornamen zuerst, die DNB Nachnamen: „Gerhard von Rad“ → „Rad, Gerhard von“. */
export function umgedreht(name: string): string {
  if (name.includes(',') || !/\s/.test(name) || istEigenname(name) || ZUSATZ.test(name)) return name;
  const w = name.split(/\s+/);
  let ab = w.length - 1;
  while (ab > 1 && /^(?:Le|La|De|Du|Van|Von|Mac|St\.)$/.test(w[ab - 1]!)) ab--;
  return `${w.slice(ab).join(' ')}, ${w.slice(0, ab).join(' ')}`;
}

// ---------- BibTeX ----------

const ascii = (s: string) => s.replace(/[äÄ]/g, 'ae').replace(/[öÖ]/g, 'oe').replace(/[üÜ]/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
const maskiert = (s: string) => s.replace(/[\\{}]/g, '').replace(/[&%$#_]/g, '\\$&').replace(/~/g, '\\textasciitilde{}').replace(/\^/g, '\\textasciicircum{}');
/** a, b, …, z, aa, ab */
const buchstaben = (n: number): string => (n > 26 ? buchstaben(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(97 + ((n - 1) % 26));

export function bibtex(quellen: Quelle[]): string {
  const vergeben = new Set<string>();
  return quellen.map((q) => {
    const namen = personen(q.autor);
    const basis = ascii((namen[0] ? nachname(namen[0]) : '') || q.titel.split(/\s+/)[0]!) + (/\d{4}/.exec(q.jahr)?.[0] ?? '') || 'buch';
    let schluessel = basis;
    // Auch „bartha“ kann schon ein eigener Name sein.
    for (let n = 1; vergeben.has(schluessel); n++) schluessel = basis + buchstaben(n);
    vergeben.add(schluessel);
    // „11. Aufl.“ → 11, aber „3., durchgesehene Auflage“ bleibt Text.
    const auflage = /^(\d+)\.?\s*(?:Aufl\.?|Auflage)?$/i.exec(q.auflage)?.[1] ?? q.auflage;
    // Doppelte Klammern: Sonst zerlegt BibTeX „Benedikt XVI.“ in Vor- und Nachnamen.
    const wer = (x: string[]) => x.map((y) => (istEigenname(y) ? `{${maskiert(y)}}` : maskiert(y))).join(' and ');
    const s = liesSpanne(q.seitenspanne), pages = s ? (s.von === s.bis ? zahlText(s.von) : `${zahlText(s.von)}--${zahlText(s.bis)}`) : q.seitenspanne;
    const title = mitUntertitel(q, ':'), verlag = { edition: auflage, address: q.ort, publisher: q.verlag, year: q.jahr };
    const [typ, felder]: [string, Record<string, string>] = q.werkart === 'Aufsatz' ? ['article', { title, journal: q.zeitschrift, volume: q.jahrgang, number: q.heft, pages, year: q.jahr, doi: q.doi }]
      : q.werkart ? ['incollection', { title, editor: wer(personen(q.herausgeber)), booktitle: q.sammelband, pages, ...verlag, isbn: q.isbn, doi: q.doi }]
      : ['book', { title, ...verlag, isbn: q.isbn, doi: q.doi }];
    const zeilen = Object.entries(felder).filter(([, v]) => v).map(([f, v]) => `  ${f} = {${f === 'editor' ? v : maskiert(v)}}`);
    if (namen.length) zeilen.unshift(`  ${!q.werkart && istHerausgeber(q.autor) ? 'editor' : 'author'} = {${wer(namen)}}`);
    return `@${typ}{${schluessel},\n${zeilen.join(',\n')}\n}\n`;
  }).join('\n');
}
