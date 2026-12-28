// Felder, die beim Anlegen und Bearbeiten eines Buchs gleich sind.
import { Modal, Notice, type App } from 'obsidian';
import * as k from './kern.ts';
import { liesInhalt } from './inhalt.ts';
import { mobilseiten, mobilText } from './mobil.ts';
import * as isbn from './isbn.ts';
import * as scan from './scan.ts';
import * as doi from './doi.ts';
import type Lesefortschritt from './main.ts';
import { knopf, meldung, Zeile } from './bausteine.ts';
import { FotoLesen } from './foto.ts';
import { mitUntertitel, nachSuche, ohneHg, VERLAGSFELDER, type Verlagsangaben, type Werkart } from './quelle.ts';
import { sucheIsbn, sucheDoi } from './buchdienst.ts';
import { tr } from './sprache.ts';

/** Zeile mit Eingabe und „Suchen“. Zurück kommt, was gerade im Feld steht, und das Ein- und Ausblenden. */
function suchfeld<T extends { titel: string; autor: string; verlag: string; jahr: string }>(el: HTMLElement, name: string, platzhalter: string, wert: string, pruefe: (text: string) => string | null, suche: (nummer: string) => Promise<T[]>, gefunden: (nummer: string, info: T) => void) {
  let eingabe = wert, laeuft = false;
  const zeile = new Zeile(el).setName(name).addText((t) => {
    t.inputEl.autocomplete = 'off';
    t.inputEl.addClass('lf-isbn');
    t.setPlaceholder(platzhalter).setValue(wert).onChange((v) => { eingabe = v; });
  }).addButton((b) => b.setButtonText(tr('Suchen')).onClick(async () => {
    if (laeuft) return;
    const nummer = pruefe(eingabe);
    if (!nummer) return void new Notice(tr`Diese ${name} stimmt nicht. Bitte noch einmal prüfen.`);
    laeuft = true;
    b.setButtonText(tr('Sucht …'));
    wahl.empty();
    try {
      const werke = await suche(nummer);
      if (werke.length === 1) gefunden(nummer, werke[0]!);
      else {
        wahl.createDiv({ cls: 'lf-leise', text: tr`Zu dieser ${name} gibt es mehrere Bücher. Welches ist es?` });
        for (const x of werke) {
          const z = knopf(wahl, '', () => { wahl.empty(); gefunden(nummer, x); });
          z.createDiv({ text: x.titel });
          z.createDiv({ cls: 'lf-leise', text: [x.autor, [x.verlag, x.jahr].filter(Boolean).join(' ')].filter(Boolean).join(' · ') });
        }
      }
    } catch (e) { meldung(e); }
    laeuft = false;
    b.setButtonText(tr('Suchen'));
  })).settingEl;
  const wahl = el.createDiv({ cls: 'lf-isbnwahl', attr: { role: 'status' } });
  return { zeige: (an: boolean) => { zeile.hidden = wahl.hidden = !an; }, wert: () => eingabe };
}
export const isbnFeld = (el: HTMLElement, gefunden: (nummer: string, info: isbn.BuchInfo) => void, wert = '') => suchfeld(el, 'ISBN', '978-3-…', wert, isbn.isbn13, sucheIsbn, gefunden);
export const doiFeld = (el: HTMLElement, gefunden: (nummer: string, info: doi.DoiInfo) => void, wert = '') => suchfeld(el, 'DOI', '10.…', wert, doi.liesDoi, sucheDoi, gefunden);
/** Zur ISBN gehört der Sammelband, nicht der Beitrag darin. */
export const alsBand = (info: isbn.BuchInfo): Partial<Verlagsangaben> => ({ ...info, sammelband: mitUntertitel(info), herausgeber: ohneHg(info.autor) });

/** Was in den Feldern steht, auch in gerade verborgenen, und was davon aus der letzten Suche stammt. */
export interface Quellenstand { w: Record<keyof Verlagsangaben, string>; gesucht: Partial<Verlagsangaben> }
/** Eingeklappte Felder für die Quellenangabe, passend zur Art des Werks. `oben` füllt den Anfang der Klappe. */
export function quellenfelder(el: HTMLElement, start: Verlagsangaben, { stand, geaendert = () => {}, oben }: { stand?: Quellenstand; geaendert?: () => void; oben?: (el: HTMLElement) => void } = {}) {
  const w = { ...Object.fromEntries(VERLAGSFELDER.map(([x]) => [x, start[x] ?? ''])), ...stand?.w } as Quellenstand['w'];
  const gesucht = { ...stand?.gesucht };
  let werkart: Werkart = '';
  const box = el.createEl('details', { cls: 'lf-quellenfelder' });
  box.createEl('summary', { text: tr('Quellenangabe') });
  oben?.(box);
  const felder = VERLAGSFELDER.map(([art, name, arten]) => {
    let feld!: HTMLInputElement;
    const zeile = new Zeile(box).setName(tr(name)).addText((t) => { feld = t.inputEl; t.setValue(w[art]).onChange((v) => { w[art] = v; geaendert(); }); }).settingEl;
    return { art, feld, zeile, arten };
  });
  return {
    zeige: (art: Werkart) => {
      werkart = art;
      // Bei Aufsätzen gehören Zeitschrift und Seiten zum Nötigsten.
      if (art) box.open = true;
      for (const x of felder) x.zeile.hidden = !x.arten.includes(art);
    },
    /** `nur`: Felder, über die diese Suche etwas aussagt. In ihnen bleibt nichts vom vorigen Fund stehen. */
    setze: (info: Partial<Verlagsangaben>, nur: (keyof Verlagsangaben)[] = VERLAGSFELDER.map(([x]) => x)) => {
      for (const { art, feld } of felder) {
        if (!nur.includes(art)) continue;
        feld.value = w[art] = nachSuche(w[art], info[art] ?? '', gesucht[art] ?? '', start[art] ?? '');
        gesucht[art] = info[art];
      }
      geaendert();
    },
    stand: (): Quellenstand => ({ w, gesucht }),
    werte: () => Object.fromEntries(felder.map(({ art, arten }) => [art, arten.includes(werkart) ? w[art].trim() : ''])) as unknown as Verlagsangaben,
  };
}
export const AUTOR = 'Muster, Eva; Beispiel, Max'; // wird erst beim Anzeigen übersetzt
export const VORSCHLAEGE = ['Theologie', 'Biografie', 'Geschichte', 'Philosophie', 'Roman', 'Sachbuch'];

/** Eingabe wie im gedruckten Inhaltsverzeichnis, darunter was daraus wird. */
export function inhaltsfeld(plugin: Lesefortschritt, el: HTMLElement, setze: (v: string) => void, ergebnis: () => string, einheit: () => k.Einheit = () => '', gesamt: () => number | null = () => null, start = '') {
  el.createEl('p', { cls: 'lf-leise', text: tr('Kapitel (freiwillig): je Zeile Titel und Anfangsseite, wie im Inhaltsverzeichnis. Hauptkapitel genügen, das Ende wird berechnet. Zeilen mit # fassen Kapitel zu Teilen zusammen. Soll das Register nicht mitzählen, schreib als letzte Zeile „Ende 690“. Römische Seiten gehen auch: „Vorwort IX–XVIII“.') });
  const scannen = el.createEl('button', { cls: 'lf-scannen', text: tr('Inhaltsverzeichnis scannen') });
  const feld = el.createEl('textarea', {
    cls: 'lf-gliederung', attr: { rows: '7', 'aria-label': tr('Kapitel'), placeholder: tr('Einleitung 9\nGotteslehre 33\nChristologie 121') },
  });
  feld.value = start;
  const vorschau = el.createDiv({ cls: 'lf-vorschau lf-leise' });
  const zeige = () => {
    vorschau.empty();
    if (!feld.value.trim()) return;
    const inhalt = liesInhalt(feld.value, einheit(), gesamt());
    for (const h of inhalt.hinweise) vorschau.createDiv({ cls: 'lf-hinweis', text: h });
    const roh = ergebnis();
    const buch = k.parseBuch(inhalt.ende && einheit() !== '%' ? roh.replace(/^---\n/, `---\nseiten: ${inhalt.ende}\n`) : roh);
    const { ausgabe } = buch;
    if (inhalt.tabelle && !einheit() && !ausgabe) vorschau.createDiv({ cls: 'lf-hinweis', text: tr('Zum Umrechnen braucht die Tabelle mindestens zwei Zeilen mit verschiedenen Seiten.') });
    if (inhalt.tabelle && ausgabe?.letzte === null) vorschau.createDiv({ cls: 'lf-hinweis', text: tr('Schreib als letzte Zeile „Ende“ mit der letzten Seite beider Ausgaben, dann stimmt die Umrechnung auch im letzten Kapitel.') });
    const letztes = buch.abschnitte.filter((a) => a.seiten).sort((a, b) => a.seiten!.von - b.seiten!.von).at(-1);
    // Lange Verzeichnisse einklappen, sonst rutscht der Knopf zum Anlegen weit aus dem Bild.
    const liste = vorschau.createEl('details');
    liste.open = buch.abschnitte.length <= 8;
    liste.createEl('summary', { text: tr`${k.kapitelText(buch.abschnitte.length)} erkannt${buch.endeOffen ? (einheit() ? tr(', letzte Nummer fehlt') : tr(', Seitenzahl des Buchs fehlt')) : ''}` });
    for (const a of buch.abschnitte) {
      const mobil = ausgabe && mobilseiten(ausgabe, a), offen = a === letztes && buch.endeOffen;
      liste.createDiv({ text: `${k.kapitelname(a)}: ${!a.seiten ? (einheit() ? tr('ohne Angabe') : tr('ohne Seite')) : offen ? tr`ab ${k.ortFest(a.seiten.von, einheit())}, Ende unklar` : k.seitenFest(a.seiten)}${mobil ? ` · ${mobilText(ausgabe.name, offen ? { von: mobil.von, bis: mobil.von } : mobil)}` : ''}` });
    }
  };
  const neu = () => { setze(feld.value); zeige(); };
  feld.addEventListener('input', neu);
  scannen.addEventListener('click', () => new FotoLesen(plugin.app, plugin.schluessel(), {
    titel: tr('Inhaltsverzeichnis scannen'), hoechstens: 12, dauer: tr('Liest die Fotos. Das dauert etwa eine Minute, lass Obsidian solange offen.'),
    aufnahme: tr('Fotografiere die Seiten aufrecht, möglichst flach und bei gutem Licht.'),
    kopf: (x) => new Zeile(x).setName(tr('Umfang')).addDropdown((d) => d.addOptions({ alles: tr('Alle Ebenen'), haupt: tr('Nur Hauptkapitel') }).setValue(plugin.daten.tiefe)
      .onChange((v) => { plugin.daten.tiefe = v as scan.Tiefe; void plugin.sichere().catch(meldung); })),
    auftrag: () => scan.auftrag(plugin.daten.tiefe),
    schritte: [tr('In der Claude-App einfügen, Fotos des Inhaltsverzeichnisses anhängen und senden.'), tr('Die Antwort kopieren und hier ins Kapitelfeld einfügen.')],
    lies: (schluessel, bilder, abbruch, stand) => scan.scanne(schluessel, bilder, plugin.daten.tiefe, abbruch, (n) => stand(tr`Schreibt ab: ${n === 1 ? tr('1 Zeile') : tr`${n} Zeilen`} …`)),
    fertig: (text) => {
      // Anhängen, damit lange Verzeichnisse in mehreren Durchgängen gehen.
      feld.value = [feld.value.trim(), text].filter(Boolean).join('\n');
      neu();
    },
  }).open());
  return zeige;
}

/** Entwürfe überleben den Tipp daneben und auch, wenn iOS Obsidian beendet. Sie bleiben auf diesem Gerät. */
export const ENTWURF_BUCH = 'lesefortschritt-entwurf-buch', ENTWURF_KAPITEL = 'lesefortschritt-entwurf-kapitel';
/** Sichert nach jeder Eingabe, was `lies` liefert; null heißt leer. */
export function entwurf<T>(app: App, el: HTMLElement, schluessel: string, lies: () => T | null) {
  let fertig = false;
  const sichere = () => { if (!fertig) app.saveLocalStorage(schluessel, lies()); };
  for (const art of ['input', 'change', 'click']) el.addEventListener(art, sichere);
  return { sichere, verwirf: () => { fertig = true; app.saveLocalStorage(schluessel, null); } };
}
export function entwurfZeile(el: HTMLElement, neu: () => void) {
  const z = el.createDiv({ cls: 'lf-entwurf' });
  z.createSpan({ cls: 'lf-leise', text: tr('Dein Entwurf vom letzten Mal.') });
  knopf(z, tr('Leeren'), neu);
}

/** Fragt nach, bevor Änderungen verloren gehen. */
export class Verwerfen extends Modal {
  private ja: () => void;
  constructor(app: App, ja: () => void) { super(app); this.ja = ja; }
  override onOpen() {
    this.titleEl.setText(tr('Änderungen verwerfen?'));
    this.contentEl.createEl('p', { text: tr('Du hast etwas geändert und noch nicht gespeichert.') });
    new Zeile(this.contentEl)
      .addButton((b) => b.setButtonText(tr('Verwerfen')).setWarning().onClick(() => { this.close(); this.ja(); }))
      .addButton((b) => b.setButtonText(tr('Weiter bearbeiten')).setCta().onClick(() => this.close()));
  }
  override onClose() { this.contentEl.empty(); }
}
