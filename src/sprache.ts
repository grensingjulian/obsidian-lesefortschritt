// Sprache der Oberfläche. Deutsch steht im Code, Englisch in englisch.ts. In den Notizen bleibt alles, wie es ist.
import { EN } from './englisch.ts';

export type Sprache = 'de' | 'en';
let sprache: Sprache = 'de';
export const setzeSprache = (s: Sprache) => { sprache = s === 'en' ? 'en' : 'de'; };
export const englisch = () => sprache === 'en';
/** Für Zahlen und Datum */
export const gebiet = () => (englisch() ? 'en-GB' : 'de-AT');

/**
 * tr`Noch ${n} Seiten` oder tr('Speichern'). Im Wörterbuch steht „Noch {0} Seiten“.
 * Was hinter „¦“ steht, sieht niemand: Es unterscheidet gleiche deutsche Wörter, die auf Englisch verschieden heißen.
 * Nie am Anfang eines Moduls aufrufen: Dort steht die Sprache noch nicht fest.
 */
export function tr(text: string | TemplateStringsArray, ...werte: unknown[]): string {
  if (typeof text === 'string') return (englisch() ? EN[text] : undefined) ?? text.replace(/¦.*$/, '');
  const muster = englisch() ? EN[text.reduce((r, x, i) => `${r}{${i - 1}}${x}`)] : undefined;
  return muster === undefined ? text.reduce((r, x, i) => `${r}${String(werte[i - 1])}${x}`) : muster.replace(/\{(\d+)\}/g, (_, i: string) => String(werte[Number(i)]));
}
