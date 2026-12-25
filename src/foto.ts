// Fotos auswählen, verkleinern und von Claude lesen lassen.
import { Modal, Notice, type App } from 'obsidian';
import { knopf, meldung } from './bausteine.ts';
import * as scan from './scan.ts';
import { tr } from './sprache.ts';

/** JPEG in Base64, so klein, wie das Modell es ohnehin verarbeitet. */
export async function alsJpeg(datei: File): Promise<string> {
  const url = URL.createObjectURL(datei);
  try {
    const bild = new Image();
    bild.src = url;
    await bild.decode().catch(() => { throw new Error(tr`„${datei.name}“ lässt sich nicht als Bild öffnen.`); });
    const { breite, hoehe } = scan.groesse(bild.naturalWidth, bild.naturalHeight);
    const flaeche = document.createElement('canvas');
    flaeche.width = breite;
    flaeche.height = hoehe;
    flaeche.getContext('2d')!.drawImage(bild, 0, 0, breite, hoehe);
    return flaeche.toDataURL('image/jpeg', 0.88).split(',')[1]!;
  } finally { URL.revokeObjectURL(url); }
}

/** Unsichtbares Auswahlfeld für Fotos, dazu der Knopf. */
export function fotoknopf(el: HTMLElement, text: string, name: string, tut: (dateien: File[]) => void | Promise<void>, wichtig = false) {
  const wahl = el.createEl('input', { attr: { type: 'file', accept: 'image/*', multiple: '', 'aria-label': name, hidden: '' } });
  wahl.addEventListener('change', () => {
    const dateien = [...(wahl.files ?? [])];
    wahl.value = ''; // sonst löst dieselbe Auswahl kein zweites Mal aus
    if (dateien.length) void tut(dateien);
  });
  return knopf(el, text, () => wahl.click(), wichtig);
}

export interface Fotoauftrag {
  titel: string;
  /** Zusätzliche Einstellungen ganz oben */
  kopf?: (el: HTMLElement) => void;
  aufnahme: string; dauer: string; hoechstens: number;
  /** Für den Weg über die Claude-App */
  auftrag: () => string; schritte: string[];
  lies: (schluessel: string, bilder: string[], abbruch: AbortSignal, stand: (text: string) => void) => Promise<string>;
  fertig: (text: string) => void;
}

export class FotoLesen extends Modal {
  private schluessel: string;
  private a: Fotoauftrag;
  private abbruch = new AbortController();
  constructor(app: App, schluessel: string, a: Fotoauftrag) { super(app); this.schluessel = schluessel; this.a = a; }

  override onOpen() {
    const { a, schluessel, contentEl: el } = this;
    this.titleEl.setText(a.titel);
    el.addClass('lf-dialog');
    a.kopf?.(el);
    if (schluessel) this.direkt(el);
    el.createEl('h4', { text: schluessel ? tr('Oder über die Claude-App') : tr('Über die Claude-App') });
    const schritte = el.createEl('ol');
    for (const text of [tr('Auftrag kopieren.'), ...a.schritte]) schritte.createEl('li', { text });
    knopf(el, tr('Auftrag kopieren'), () => void navigator.clipboard.writeText(a.auftrag())
      .then(() => new Notice(tr('Kopiert. Jetzt in der Claude-App einfügen.'))).catch(meldung), !schluessel);
    if (!schluessel) el.createEl('p', { cls: 'lf-leise', text: tr('Direkt hier scannen geht mit einem eigenen Claude-API-Schlüssel, einzutragen in den Einstellungen dieses Plugins. Er kostet extra, auch mit Claude-Abo.') });
  }

  private direkt(el: HTMLElement) {
    const { a, schluessel, abbruch } = this;
    el.createEl('p', { cls: 'lf-leise', text: tr`${a.aufnahme} Die Fotos gehen an Claude (Anthropic) und kosten API-Guthaben.` });
    const start = fotoknopf(el, tr('Fotos auswählen'), tr('Fotos'), async (dateien) => {
      if (dateien.length > a.hoechstens) return stand.setText(tr`Bitte höchstens ${a.hoechstens} Fotos auf einmal.`);
      start.disabled = true;
      stand.setText(a.dauer);
      try {
        const bilder: string[] = [];
        for (const d of dateien) bilder.push(await alsJpeg(d)); // nacheinander, das iPhone hat wenig Speicher
        const text = await a.lies(schluessel, bilder, abbruch.signal, (t) => stand.setText(t));
        if (abbruch.signal.aborted) return;
        a.fertig(text);
        this.close();
        new Notice(tr('Fertig. Bitte kurz mit dem Buch vergleichen.'));
      } catch (e) {
        if (!abbruch.signal.aborted) stand.setText(scan.fehlertext(e));
      } finally { start.disabled = false; }
    }, true);
    const stand = el.createEl('p', { cls: 'lf-leise', attr: { role: 'status' } });
  }
  override onClose() { this.abbruch.abort(); this.contentEl.empty(); }
}
