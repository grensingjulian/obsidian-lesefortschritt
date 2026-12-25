// Quellenangaben und BibTeX, reine Logik.

export interface Verlagsangaben { untertitel?: string; auflage: string; ort: string; verlag: string; jahr: string }
export const VERLAGSFELDER: [keyof Verlagsangaben, string][] = [['untertitel', 'Untertitel'], ['auflage', 'Auflage'], ['ort', 'Ort'], ['verlag', 'Verlag'], ['jahr', 'Jahr']];
export interface Quelle extends Verlagsangaben { titel: string; autor: string; isbn: string }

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

/** „Einführung. Ein Lehrbuch“, nach „?“ und „!“ ohne Punkt */
const mitUntertitel = (q: Quelle, trenner: string) => (q.untertitel ? `${q.titel}${/[?!.:]$/.test(q.titel) ? '' : trenner} ${q.untertitel}` : q.titel);

/** „Popper, Karl R.: Logik der Forschung, 11. Aufl., Tübingen: Mohr Siebeck 2005“ */
export function zitation(q: Quelle): string {
  const verlag = [[q.ort, q.verlag].filter(Boolean).join(': '), q.jahr].filter(Boolean).join(' ');
  return [q.autor ? `${q.autor}: ${mitUntertitel(q, '.')}` : mitUntertitel(q, '.'), q.auflage, verlag].filter(Boolean).join(', ');
}

// ---------- Namen ----------

const HERAUSGEBER = /\s*(?:\((?:Hg|Hgg|Hrsg|Hrg|eds?)\.?\)|,?\s(?:Hg|Hgg|Hrsg|Hrg)\.?(?=\s*(?:;|$)))/gi;
export const istHerausgeber = (autor: string) => autor.search(HERAUSGEBER) >= 0;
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
  const text = autor.replace(HERAUSGEBER, '').replace(WEITERE, '');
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
    const wer = namen.map((x) => (istEigenname(x) ? `{${maskiert(x)}}` : maskiert(x))).join(' and ');
    const felder = { title: mitUntertitel(q, ':'), edition: auflage, address: q.ort, publisher: q.verlag, year: q.jahr, isbn: q.isbn };
    const zeilen = Object.entries(felder).filter(([, v]) => v).map(([f, v]) => `  ${f} = {${maskiert(v)}}`);
    if (wer) zeilen.unshift(`  ${istHerausgeber(q.autor) ? 'editor' : 'author'} = {${wer}}`);
    return `@book{${schluessel},\n${zeilen.join(',\n')}\n}\n`;
  }).join('\n');
}
