// Kleine Helfer für die Oberfläche.
import { Notice, Setting, setIcon } from 'obsidian';
import { englisch, gebiet, tr } from './sprache.ts';
import * as k from './kern.ts';
import { mobilseiten, mobilText } from './mobil.ts';
import { alsUebersetzung, jeUebersetzung, UEBERSETZUNGEN } from './bibellesen.ts';
import type Lesefortschritt from './main.ts';
import type { Geladen } from './typen.ts';

/** Eine Liste in den Eigenschaften wird zu „Eva Muster; Max Beispiel“. */
export const text = (v: unknown): string => (Array.isArray(v) ? v.map(text).filter(Boolean).join('; ') : typeof v === 'string' || typeof v === 'number' ? String(v) : '');
export const linkziel = (v: unknown) => text(v).replace(/^!?\[\[|(\|.*)?\]\]$/g, '');
export const meldung = (e: unknown) => new Notice(e instanceof Error ? e.message : String(e), 8000);
export const kopiere = (text: string, hinweis = tr('Kopiert.')) => void navigator.clipboard.writeText(text).then(() => new Notice(hinweis)).catch(meldung);
export const prozent = (n: number) => `${Math.round(n * 100)}${englisch() ? '' : '\u00a0'}%`;
export const komma = (n: number) => n.toLocaleString(gebiet(), { maximumFractionDigits: 1 });

export function abschnittKarte(el: HTMLElement, titel: string, rechts?: (el: HTMLElement) => void) {
  const karte = el.createDiv({ cls: 'lf-karte' });
  const kopf = karte.createDiv({ cls: 'lf-karte-kopf' });
  kopf.createEl('h3', { text: titel });
  rechts?.(kopf);
  return karte;
}
/** Karte zum Aufklappen. `offen` merkt sich über das Neuzeichnen hinweg, was aufgeklappt ist. */
export function klappkarte(el: HTMLElement, titel: string, name: string, offen: Set<string>) {
  const karte = el.createEl('details', { cls: 'lf-karte lf-klappkarte' });
  karte.open = offen.has(name);
  karte.addEventListener('toggle', () => { if (karte.open) offen.add(name); else offen.delete(name); });
  karte.createEl('summary', { text: titel });
  return karte;
}
export function auswahl(el: HTMLElement, name: string, werte: [string, string][], wert: string, neu: (v: string) => void) {
  const s = el.createEl('select', { cls: 'dropdown', attr: { 'aria-label': name } });
  for (const [v, text] of werte) s.createEl('option', { text, value: v });
  s.value = wert;
  s.addEventListener('change', () => neu(s.value));
  return s;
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
  else d.createDiv({ cls: 'lf-bild-ersatz', attr: { 'aria-hidden': 'true' } }).createSpan({ text: name });
  return d;
}
/** Mit `name` wird der Balken vorgelesen, ohne steht der Wert schon daneben. */
export function balken(el: HTMLElement, wert: number, name = '') {
  const b = el.createDiv({ cls: 'lf-balken', attr: name ? { role: 'progressbar', 'aria-label': name, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(wert * 100)) } : { 'aria-hidden': 'true' } });
  b.createDiv().style.width = `${wert * 100}%`;
}
/**
 * Zeile unter dem Diagramm statt Tooltip: funktioniert auch beim Antippen und Wischen am iPhone.
 * Das Diagramm ist ein einziger Halt für die Tabulatortaste, darin geht es mit den Pfeiltasten weiter.
 */
export function ablesung(karte: HTMLElement, flaeche: HTMLElement, name: string, felder: [HTMLElement, string][], jeZeile: number, standard: string) {
  const zeile = karte.createDiv({ cls: 'lf-ablesung', text: standard });
  for (const [k, v] of Object.entries({ role: 'slider', 'aria-label': name, 'data-tooltip-delay': '100000', 'aria-valuemin': 0, 'aria-valuemax': felder.length - 1, 'aria-valuenow': 0, 'aria-valuetext': standard })) flaeche.setAttribute(k, String(v));
  flaeche.tabIndex = 0;
  flaeche.classList.add('lf-ablesbar');
  let hier = -1;
  const zeige = (i: number) => {
    if (i === hier || !felder[i]) return;
    felder[hier]?.[0].classList.remove('lf-gewaehlt');
    hier = i;
    const [feld, text] = felder[i];
    feld.classList.add('lf-gewaehlt');
    zeile.setText(text);
    flaeche.setAttribute('aria-valuenow', String(i));
    flaeche.setAttribute('aria-valuetext', text);
  };
  const vonZeiger = (e: PointerEvent) => {
    // Das nächstgelegene Feld: Die Säulen sind schmaler als ein Finger.
    let bestes = -1, abstand = Infinity;
    felder.forEach(([f], i) => {
      const r = f.getBoundingClientRect(), a = Math.hypot(e.clientX - (r.left + r.right) / 2, e.clientY - (r.top + r.bottom) / 2);
      if (a < abstand) { abstand = a; bestes = i; }
    });
    zeige(bestes);
  };
  flaeche.addEventListener('pointerdown', vonZeiger);
  flaeche.addEventListener('pointermove', vonZeiger);
  // Wischen über das Diagramm soll nicht die Seitenleiste von Obsidian öffnen.
  for (const art of ['touchstart', 'touchmove']) flaeche.addEventListener(art, (e) => e.stopPropagation(), { passive: true });
  flaeche.addEventListener('keydown', (e) => {
    const schritt = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: jeZeile, ArrowUp: -jeZeile }[e.key];
    if (!schritt) return;
    e.preventDefault();
    zeige(hier < 0 ? (jeZeile === 1 ? felder.length - 1 : 0) : Math.min(felder.length - 1, Math.max(0, hier + schritt)));
  });
}

export function kacheln(el: HTMLElement) {
  const reihe = el.createDiv({ cls: 'lf-kacheln' });
  return (name: string, wert: string, dazu = '') => {
    const d = reihe.createDiv({ cls: 'lf-kachel' });
    d.createDiv({ cls: 'lf-leise', text: name });
    d.createDiv({ cls: 'lf-wert', text: wert });
    if (dazu) d.createDiv({ cls: 'lf-leise', text: dazu });
  };
}
export function saeulen(karte: HTMLElement, titel: string, werte: { name: string; wert: number }[], achsentexte: string[], text: (n: number) => string, standard: string) {
  const max = Math.max(0, ...werte.map((x) => x.wert));
  const flaeche = karte.createDiv({ cls: 'lf-saeulen' });
  flaeche.createDiv({ cls: 'lf-max lf-leise', text: max ? text(max) : '' });
  const achse = karte.createDiv({ cls: 'lf-achse lf-leise' });
  for (const x of achsentexte) achse.createSpan({ text: x });
  const felder = werte.map(({ name, wert }): [HTMLElement, string] => {
    const spalte = flaeche.createDiv({ cls: 'lf-spalte' });
    spalte.createDiv({ cls: 'lf-saeule' }).style.height = `${max ? (wert / max) * 100 : 0}%`;
    return [spalte, `${name}: ${text(wert)}`];
  });
  ablesung(karte, flaeche, titel, felder, 1, standard);
}
/** Absteigend sortierte Einträge mit Balken im Verhältnis zum ersten. */
export function rang(karte: HTMLElement, eintraege: { name: string; minuten: number; tut?: () => void }[], hoechstens = Infinity) {
  for (const { name, minuten, tut } of eintraege.slice(0, hoechstens)) {
    const z = karte.createEl(tut ? 'button' : 'div', { cls: 'lf-rang' });
    z.createSpan({ cls: 'lf-rang-name', text: name });
    z.createSpan({ cls: 'lf-leise', text: k.dauer(minuten) });
    balken(z, minuten / eintraege[0]!.minuten);
    if (tut) z.addEventListener('click', tut);
  }
}

const gleich = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Zeile in einem Dialog. Obsidian verbindet Name und Feld nicht, VoiceOver sagte sonst nur „Textfeld“. */
export class Zeile extends Setting {
  constructor(el: HTMLElement) { super(el); this.settingEl.addClass('lf-feldzeile'); }
  override setName(name: string) { super.setName(name); return this.beschrifte(); }
  override addText(f: Parameters<Setting['addText']>[0]) { super.addText(f); return this.beschrifte(); }
  override addDropdown(f: Parameters<Setting['addDropdown']>[0]) { super.addDropdown(f); return this.beschrifte(); }
  private beschrifte() { this.controlEl.querySelector('input, select')?.setAttribute('aria-label', this.nameEl.textContent ?? ''); return this; }
}

/** Auswahl der Bibelübersetzung: zuerst, womit schon gelesen wurde. „Andere“ öffnet ein Feld zum Eintippen, dort ist `fertig` erst beim Verlassen wahr. */
export function uebersetzungswahl(el: HTMLElement, plugin: Lesefortschritt, wert: string, neu: (v: string, fertig: boolean) => void) {
  const ANDERE = '#andere', da = [wert, plugin.daten.uebersetzung, ...jeUebersetzung(plugin.bibel.lesungen).map((x) => x.name), ...UEBERSETZUNGEN[englisch() ? 'en' : 'de']].filter(Boolean);
  const namen = [...new Map([...da].reverse().map((x) => [x.toLowerCase(), x])).values()].reverse();
  const s = auswahl(el, tr('Übersetzung'), [['', tr('Übersetzung wählen')], ...namen.map((x): [string, string] => [x, x]), [ANDERE, tr('Andere …')]], wert, (v) => {
    feld.hidden = v !== ANDERE;
    if (v === ANDERE) feld.focus(); else neu(v, true);
  });
  s.addClass('lf-uebersetzung');
  const feld = el.createEl('input', { cls: 'lf-uebersetzung', attr: { type: 'text', placeholder: tr('Name oder Kürzel'), 'aria-label': tr('Andere Übersetzung') } });
  feld.hidden = true;
  feld.addEventListener('input', () => neu(alsUebersetzung(feld.value), false));
  feld.addEventListener('change', () => neu(alsUebersetzung(feld.value), true));
}

/** Mehrere Begriffe antippen oder mit Komma getrennt eintippen. */
export function begriffe(el: HTMLElement, name: string, hinweis: string, vorschlaege: string[], start: string[], setze: (v: string[]) => void) {
  let feld!: HTMLInputElement;
  new Zeile(el).setName(name).addText((t) => {
    feld = t.inputEl;
    t.setPlaceholder(hinweis).setValue(start.join(', ')).onChange(() => neu());
  });
  const reihe = el.createDiv({ cls: 'lf-themen' });
  const chips = k.liesThemen(vorschlaege).map((v) => {
    const b = knopf(reihe, v, () => {
      const jetzt = k.liesThemen(feld.value);
      feld.value = (jetzt.some((x) => gleich(x, v)) ? jetzt.filter((x) => !gleich(x, v)) : [...jetzt, v]).join(', ');
      neu();
    });
    return { v, b };
  });
  const neu = () => {
    const jetzt = k.liesThemen(feld.value);
    setze(jetzt);
    for (const { v, b } of chips) b.setAttribute('aria-pressed', String(jetzt.some((x) => gleich(x, v))));
  };
  neu();
}

/** Löschen braucht zwei Tipps, dafür keinen eigenen Dialog. */
export function loeschknopf(el: HTMLElement, text: string, tut: () => void, frage = tr('Wirklich löschen?')) {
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

// ---------- Kapitel ----------

export const SYMBOLE: Record<k.Status, string> = { ' ': 'circle', '/': 'circle-dot', x: 'circle-check', '>': 'rotate-ccw' };
/** Ohne Seitenzahl des Buchs ist das Ende des letzten Kapitels nur geschätzt, eine Prozentzahl wäre erfunden. */
export const endeUnklar = (g: Geladen, a: k.Abschnitt) => g.buch.endeOffen && !!a.seiten && g.buch.abschnitte.every((x) => !x.seiten || x.seiten.von <= a.seiten!.von);
export function kapitelSeiten(g: Geladen, a: k.Abschnitt): string {
  if (!a.seiten) return '';
  const unklar = endeUnklar(g, a), { ausgabe } = g.buch, m = ausgabe && mobilseiten(ausgabe, a);
  return [unklar ? tr`ab ${k.ortFest(a.seiten.von, g.buch.einheit)}` : k.seitenFest(a.seiten), m && mobilText(ausgabe.name, unklar ? { von: m.von, bis: m.von } : m)].filter(Boolean).join(' · ');
}
/** „Mobil 10087“: wo es in der anderen Ausgabe weitergeht, leer ohne eine. */
export function mobilAb(g: Geladen, seite: number | null, a?: k.Abschnitt): string {
  const von = k.mobilStelle(g.buch, seite, a);
  return von ? mobilText(g.buch.ausgabe!.name, { von, bis: von }) : '';
}
