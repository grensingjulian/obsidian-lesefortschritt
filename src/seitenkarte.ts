// Karte eines Buchs: je Seite die Lesezeit als Farbe, darunter die Kapitelgrenzen.
import * as k from './kern.ts';
import * as aw from './auswertung.ts';
import type { Geladen } from './typen.ts';
import { komma } from './bausteine.ts';
import { tr } from './sprache.ts';

/** `schmal`: nur der Streifen mit den Kapitelgrenzen, die Ablesung erscheint beim Antippen. */
export function zeigeSeitenkarte(karte: HTMLElement, g: Geladen, s: aw.Seitenkarte, schmal: boolean) {
  const { buch } = g;
  const { eins } = k.WORT[buch.einheit];
  const je = `min/${eins}`;
  const anzahl = s.minuten.length;
  const ort = (platz: number) => `${(platz / anzahl) * 100}%`;
  const laeufe = aw.laeufe(s.minuten);
  const mitSeite = g.notizen.filter((e) => e.seite && aw.kartenplatz(s, e.seite) >= 0);
  if (mitSeite.length && !schmal) {
    const reihe = karte.createDiv({ cls: 'lf-notizmarken' });
    for (const seite of new Set(mitSeite.map((e) => e.seite!))) reihe.createDiv({ cls: 'lf-notizmarke' }).style.left = ort(aw.kartenplatz(s, seite) + 0.5);
  }
  const flaeche = karte.createDiv({ cls: `lf-karte-flaeche${schmal ? ' lf-schmal' : ''}` });
  for (const l of laeufe) {
    if (!l.wert) continue;
    const d = flaeche.createDiv({ cls: `lf-lauf lf-stufe-${aw.stufe(l.wert, s.max)}` });
    d.style.left = ort(l.ab);
    d.style.width = `${(l.laenge / anzahl) * 100}%`;
  }
  const marken = karte.createDiv({ cls: 'lf-marken lf-leise' });
  marken.hidden = schmal;
  let teil: string | null = null, letzte = -Infinity;
  for (const a of buch.abschnitte) {
    const platz = a.seiten ? aw.kartenplatz(s, a.seiten.von) : -1;
    if (platz < 0) continue;
    const neuerTeil = a.teil !== teil;
    teil = a.teil;
    if (platz) flaeche.createDiv({ cls: `lf-grenze${neuerTeil ? ' lf-grenze-teil' : ''}` }).style.left = ort(platz);
    const m = marken.createDiv({ cls: neuerTeil ? 'lf-tick lf-tick-teil' : 'lf-tick' });
    m.style.left = ort(platz);
    const stelle = platz / anzahl;
    const kurz = /^(?:§\s*)?[\dIVX]+\b/.exec(a.teil)?.[0];
    // Beschriftung nur, wo sie Platz hat; der volle Name steht in der Ablesezeile.
    if (neuerTeil && kurz && stelle - letzte > 0.09 && stelle < 0.95) { m.createSpan({ text: kurz }); letzte = stelle; }
  }
  const zeiger = flaeche.createDiv({ cls: 'lf-zeiger' });
  zeiger.hidden = true;

  const spitze = laeufe.reduce((a, b) => (b.wert > a.wert ? b : a));
  const von = aw.kartenseite(s, spitze.ab), bis = aw.kartenseite(s, spitze.ab + spitze.laenge - 1);
  const spitzeText = von === bis || von < 0 !== bis < 0 ? k.ortFest(von, buch.einheit) : k.seitenFest(k.bereich(von, bis, buch.einheit));
  const name = (seite: number) => { const a = k.abschnittZuSeite(buch, seite); return a ? k.kapitelname(a) : tr('kein Kapitel'); };
  const zeile = karte.createDiv({
    cls: 'lf-ablesung',
    text: schmal ? '' : spitze.wert ? tr`Am intensivsten: ${spitzeText}, ${name(von)}, ${komma(spitze.wert)}\u00a0${je}` : tr('Noch keine Lesezeit erfasst'),
  });
  let platz = spitze.wert ? spitze.ab : 0;
  const zeige = (neu: number) => {
    platz = Math.min(anzahl - 1, Math.max(0, neu));
    const seite = aw.kartenseite(s, platz), m = s.minuten[platz]!;
    const notizen = mitSeite.filter((e) => e.seite === seite).length;
    const text = `${k.ortFest(seite, buch.einheit)}, ${name(seite)}: ${m ? `${komma(m)}\u00a0min` : tr('nicht gelesen')}${notizen ? `, ${notizen === 1 ? tr('1 Notiz') : tr`${notizen} Notizen`}` : ''}`;
    zeile.setText(text);
    zeiger.hidden = false;
    zeiger.style.left = ort(platz + 0.5);
    flaeche.setAttribute('aria-valuenow', String(platz));
    flaeche.setAttribute('aria-valuetext', text);
  };
  for (const [name, wert] of Object.entries({ role: 'slider', 'aria-label': tr`Intensität je ${eins}`, 'data-tooltip-delay': '100000', 'aria-valuemin': 0, 'aria-valuemax': anzahl - 1, 'aria-valuenow': platz })) flaeche.setAttribute(name, String(wert));
  flaeche.tabIndex = 0;
  const vonZeiger = (e: PointerEvent) => {
    const r = flaeche.getBoundingClientRect();
    zeige(Math.floor(((e.clientX - r.left) / r.width) * anzahl));
  };
  flaeche.addEventListener('pointerdown', vonZeiger);
  flaeche.addEventListener('pointermove', vonZeiger);
  // Wischen über die Karte soll nicht die Seitenleiste von Obsidian öffnen.
  for (const art of ['touchstart', 'touchmove']) flaeche.addEventListener(art, (e) => e.stopPropagation(), { passive: true });
  flaeche.addEventListener('keydown', (e) => {
    const schritt = { ArrowRight: 1, ArrowLeft: -1, PageDown: 10, PageUp: -10 }[e.key];
    if (!schritt) return;
    e.preventDefault();
    zeige(platz + schritt);
  });

  if (schmal) return;
  const legende = karte.createDiv({ cls: 'lf-legende lf-leise' });
  legende.createSpan({ text: tr('nicht gelesen') });
  for (let i = 0; i <= 4; i++) legende.createSpan({ cls: `lf-feld lf-stufe-${i}` });
  legende.createSpan({ text: s.max ? tr`ab ${komma(s.max * 0.75)} ${je}` : tr('am intensivsten') });
  if (mitSeite.length) karte.createDiv({ cls: 'lf-leise', text: tr('▾ Lesenotiz auf dieser Seite') });
  if (s.geschaetzt) karte.createDiv({ cls: 'lf-leise', text: tr`${s.geschaetzt === 1 ? tr('1 Lesezeit ohne Seitenangabe ist') : tr`${s.geschaetzt} Lesezeiten ohne Seitenangabe sind`} gleichmäßig auf das Kapitel verteilt.` });
  if (s.ohne) karte.createDiv({ cls: 'lf-leise', text: tr`${k.dauer(s.ohne)} ohne passende Seite sind nicht in der Karte.` });
}
