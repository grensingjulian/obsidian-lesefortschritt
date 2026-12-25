// Kleine Helfer für die Oberfläche.
import { Notice, Setting, setIcon } from 'obsidian';
import { dauer, liesThemen } from './kern.ts';

/** Eine Liste in den Eigenschaften wird zu „Eva Muster; Max Beispiel“. */
export const text = (v: unknown): string => (Array.isArray(v) ? v.map(text).filter(Boolean).join('; ') : typeof v === 'string' || typeof v === 'number' ? String(v) : '');
export const linkziel = (v: unknown) => text(v).replace(/^!?\[\[|(\|.*)?\]\]$/g, '');
export const meldung = (e: unknown) => new Notice(e instanceof Error ? e.message : String(e), 8000);
export const kopiere = (text: string, hinweis = 'Kopiert.') => void navigator.clipboard.writeText(text).then(() => new Notice(hinweis)).catch(meldung);
export const prozent = (n: number) => `${Math.round(n * 100)} %`;
export const komma = (n: number) => n.toLocaleString('de-AT', { maximumFractionDigits: 1 });

export function abschnittKarte(el: HTMLElement, titel: string, rechts?: (el: HTMLElement) => void) {
  const karte = el.createDiv({ cls: 'lf-karte' });
  const kopf = karte.createDiv({ cls: 'lf-karte-kopf' });
  kopf.createEl('h3', { text: titel });
  rechts?.(kopf);
  return karte;
}
export function auswahl(el: HTMLElement, name: string, werte: [string, string][], wert: string, neu: (v: string) => void) {
  const s = el.createEl('select', { cls: 'dropdown', attr: { 'aria-label': name } });
  for (const [v, text] of werte) s.createEl('option', { text, value: v });
  s.value = wert;
  s.addEventListener('change', () => neu(s.value));
}
export function knopf(el: HTMLElement, text: string, tut: () => void, wichtig = false) {
  const b = el.createEl('button', { text, cls: wichtig ? 'mod-cta' : '' });
  b.addEventListener('click', tut);
  return b;
}
export function symbol(el: HTMLElement, bild: string, name: string, tut: () => void) {
  const b = el.createEl('button', { cls: 'lf-symbol', attr: { 'aria-label': name } });
  setIcon(b, bild);
  b.addEventListener('click', tut);
}
/** Knopf mit Symbol und Text */
export function bildknopf(el: HTMLElement, bild: string, text: string, tut: () => void, cls = '') {
  const b = el.createEl('button', { cls: `lf-bildknopf ${cls}`.trim() });
  setIcon(b.createSpan({ cls: 'lf-icon', attr: { 'aria-hidden': 'true' } }), bild);
  b.createSpan({ text });
  b.addEventListener('click', tut);
  return b;
}
export function reiter<T extends string>(el: HTMLElement, name: string, eintraege: [T, string, string][], aktiv: T, tut: (id: T) => void) {
  const reihe = el.createEl('nav', { cls: 'lf-reiter', attr: { 'aria-label': name } });
  for (const [id, text, bild] of eintraege) {
    const b = bildknopf(reihe, bild, text, () => tut(id));
    if (id === aktiv) b.setAttribute('aria-current', 'true');
  }
}
export function titelbild(el: HTMLElement, bild: string | null, name: string) {
  const d = el.createDiv({ cls: 'lf-bild' });
  if (bild) d.createEl('img', { attr: { src: bild, alt: '', loading: 'lazy' } });
  else d.createDiv({ cls: 'lf-bild-ersatz', text: name });
  return d;
}
export function balken(el: HTMLElement, wert: number) {
  el.createDiv({ cls: 'lf-balken' }).createDiv().style.width = `${wert * 100}%`;
}
/** Zeile unter dem Diagramm statt Tooltip: funktioniert auch beim Antippen am iPhone. */
export function ablesung(karte: HTMLElement, standard: string) {
  const zeile = karte.createDiv({ cls: 'lf-ablesung', text: standard });
  return (el: HTMLElement, text: string) => {
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', text);
    // Obsidian zeigt aria-label sonst zusätzlich als eigenen Tooltip.
    el.setAttribute('data-tooltip-delay', '100000');
    el.tabIndex = 0;
    for (const e of ['pointerenter', 'focus', 'click']) el.addEventListener(e, () => zeile.setText(text));
  };
}

export function kacheln(el: HTMLElement) {
  const reihe = el.createDiv({ cls: 'lf-kacheln' });
  return (name: string, wert: string) => {
    const d = reihe.createDiv({ cls: 'lf-kachel' });
    d.createDiv({ cls: 'lf-leise', text: name });
    d.createDiv({ cls: 'lf-wert', text: wert });
  };
}
export function saeulen(karte: HTMLElement, werte: { name: string; wert: number }[], achsentexte: string[], text: (n: number) => string, standard: string) {
  const max = Math.max(0, ...werte.map((x) => x.wert));
  const flaeche = karte.createDiv({ cls: 'lf-saeulen' });
  flaeche.createDiv({ cls: 'lf-max lf-leise', text: max ? text(max) : '' });
  const achse = karte.createDiv({ cls: 'lf-achse lf-leise' });
  for (const x of achsentexte) achse.createSpan({ text: x });
  const anzeige = ablesung(karte, standard);
  for (const { name, wert } of werte) {
    const spalte = flaeche.createDiv({ cls: 'lf-spalte' });
    spalte.createDiv({ cls: 'lf-saeule' }).style.height = `${max ? (wert / max) * 100 : 0}%`;
    anzeige(spalte, `${name}: ${text(wert)}`);
  }
}
/** Absteigend sortierte Einträge mit Balken im Verhältnis zum ersten. */
export function rang(karte: HTMLElement, eintraege: { name: string; minuten: number; tut?: () => void }[]) {
  for (const { name, minuten, tut } of eintraege) {
    const z = karte.createEl(tut ? 'button' : 'div', { cls: 'lf-rang' });
    z.createSpan({ cls: 'lf-rang-name', text: name });
    z.createSpan({ cls: 'lf-leise', text: dauer(minuten) });
    balken(z, minuten / eintraege[0]!.minuten);
    if (tut) z.addEventListener('click', tut);
  }
}

const gleich = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Mehrere Begriffe antippen oder mit Komma getrennt eintippen. */
export function begriffe(el: HTMLElement, name: string, hinweis: string, vorschlaege: string[], start: string[], setze: (v: string[]) => void) {
  let feld!: HTMLInputElement;
  new Setting(el).setName(name).addText((t) => {
    feld = t.inputEl;
    t.setPlaceholder(hinweis).setValue(start.join(', ')).onChange(() => neu());
  });
  const reihe = el.createDiv({ cls: 'lf-themen' });
  const chips = liesThemen(vorschlaege).map((v) => {
    const b = knopf(reihe, v, () => {
      const jetzt = liesThemen(feld.value);
      feld.value = (jetzt.some((x) => gleich(x, v)) ? jetzt.filter((x) => !gleich(x, v)) : [...jetzt, v]).join(', ');
      neu();
    });
    return { v, b };
  });
  const neu = () => {
    const jetzt = liesThemen(feld.value);
    setze(jetzt);
    for (const { v, b } of chips) b.setAttribute('aria-pressed', String(jetzt.some((x) => gleich(x, v))));
  };
  neu();
}

/** Löschen braucht zwei Tipps, dafür keinen eigenen Dialog. */
export function loeschknopf(el: HTMLElement, text: string, tut: () => void, frage = 'Wirklich löschen?') {
  let sicher = false;
  const b = knopf(el, text, () => {
    if (sicher) return tut();
    sicher = true;
    b.setText(frage);
    window.setTimeout(() => { sicher = false; b.setText(text); }, 4000);
  });
  b.classList.add('mod-warning');
  return b;
}

/** Neuzeichnen ersetzt alle Knöpfe. Danach bekommt derselbe Knopf den Tastaturfokus wieder, auch wenn sich seine Beschriftung geändert hat. */
export function merkeFokus(el: HTMLElement): () => void {
  const alt = el.ownerDocument.activeElement;
  // instanceOf statt instanceof: Im ausgekoppelten Fenster gibt es eigene Klassen.
  if (!alt?.instanceOf(HTMLElement) || !el.contains(alt) || alt === el) return () => {};
  const name = (x: Element) => x.getAttribute('aria-label') ?? x.textContent;
  const gleiche = () => Array.from(el.querySelectorAll<HTMLElement>(alt.tagName)).filter((x) => x.className === alt.className);
  const stelle = gleiche().indexOf(alt), hiess = name(alt);
  const auswahl = alt.instanceOf(HTMLInputElement) && alt.type === 'search' ? [alt.selectionStart, alt.selectionEnd] as const : null;
  return () => {
    const da = gleiche();
    const neu = da[stelle] && name(da[stelle]) === hiess ? da[stelle] : da.find((x) => name(x) === hiess) ?? da[stelle];
    neu?.focus({ preventScroll: true });
    if (auswahl && neu?.instanceOf(HTMLInputElement)) neu.setSelectionRange(...auswahl);
  };
}
