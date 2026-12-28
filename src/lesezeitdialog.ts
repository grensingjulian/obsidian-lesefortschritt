// Lesezeit eintragen, ändern oder beenden.
import { Modal, Notice, type App } from 'obsidian';
import * as k from './kern.ts';
import type Lesefortschritt from './main.ts';
import { knopf, loeschknopf, meldung, Zeile } from './bausteine.ts';
import { geraeteversatz, nachZeit, versatz, zonenname } from './zeit.ts';
import { zeigeStellen } from './bibel.ts';
import { originalseiten } from './mobil.ts';
import { BIBEL, type Geladen, type Uhr } from './typen.ts';
import { tr } from './sprache.ts';

export class Eintrag extends Modal {
  private plugin: Lesefortschritt;
  private g: Geladen;
  private abschnitt: string;
  private uhr: Uhr | null;
  private seite: number | null;
  private alt: k.Sitzung | null;

  /** Mit `alt` wird eine vorhandene Lesezeit geändert statt eine neue eingetragen. */
  constructor(app: App, plugin: Lesefortschritt, g: Geladen, abschnitt: string, uhr: Uhr | null, seite: number | null, alt: k.Sitzung | null = null) {
    super(app);
    this.plugin = plugin; this.g = g; this.abschnitt = abschnitt; this.uhr = uhr; this.seite = seite; this.alt = alt;
  }

  override onOpen() {
    const { uhr, g, alt } = this;
    const { einheit, roemisch, ausgabe } = g.buch;
    const { eins, viele } = k.WORT[einheit];
    this.titleEl.setText(uhr ? tr('Lesezeit beenden') : alt ? tr('Lesezeit ändern') : tr('Lesezeit nachtragen'));
    const jetzt = k.lokal(new Date(uhr?.start ?? Date.now()), uhr?.versatz);
    const a = g.buch.abschnitte.find((x) => x.id === this.abschnitt);
    const ms = uhr ? k.gelaufen(uhr, Date.now()) : 0;
    // Unglaubwürdig lange Zeiten nicht vorschlagen, sonst landen sie aus Versehen im Protokoll.
    const verstellt = !!uhr && !uhr.pause && Date.now() < uhr.start;
    const fraglich = verstellt || (!!uhr && k.zuLang(uhr, Date.now()));
    // Unter einer Minute war es fast immer ein falscher Tipp, da ist nichts zu verlieren.
    const versehen = !!uhr && !verstellt && ms < 60000;
    const zahl = (n: number | null | undefined) => (n ? k.zahlText(n) : '');
    // Mit zwei Ausgaben trägt man die Seiten der Ausgabe ein, die man in der Hand hat. Ins Protokoll kommen beide.
    const davor = nachZeit(g.buch.jetzt.filter((s) => s.seiten || s.mobil)).at(-1);
    let inMobil = !!ausgabe && (alt ? !!alt.mobil || !alt.seiten : !davor || !!davor.mobil);
    const start = () => (inMobil ? { von: zahl(alt ? alt.mobil?.von : k.mobilStelle(g.buch, this.seite, a)), bis: zahl(alt?.mobil?.bis) } : { von: zahl(alt ? alt.seiten?.von : this.seite), bis: zahl(alt?.seiten?.bis) });
    const w = {
      datum: alt?.datum ?? jetzt.datum, zeit: alt?.zeit ?? jetzt.zeit,
      ...start(),
      minuten: alt ? String(alt.minuten) : uhr && !fraglich ? String(Math.max(1, Math.round(ms / 60000))) : '',
      wahl: null as k.Status | null,
    };
    const el = this.contentEl;
    el.addClass('lf-dialog');
    if (alt) {
      const namen = g.buch.abschnitte.map((x) => x.id);
      const alle = namen.includes(alt.abschnitt) ? namen : [alt.abschnitt, ...namen];
      new Zeile(el).setName(tr('Kapitel¦eins')).addDropdown((d) => d.addOptions(Object.fromEntries(alle.map((x) => [x, k.kapitelwort(x)])))
        .setValue(alt.abschnitt).onChange((v) => { this.abschnitt = v; zeigeVerteilung(); }));
    } else el.createEl('p', { text: k.kapitelwort(this.abschnitt) });
    // Beim Beenden genügt meist die letzte Seite, alles andere ist eingeklappt.
    const stand = uhr && !fraglich ? el.createEl('p', { cls: 'lf-leise' }) : null;
    if (versehen) el.createEl('p', { cls: 'lf-hinweis', text: tr('Das war weniger als eine Minute. Aus Versehen gestartet?') });
    if (fraglich) el.createEl('p', { cls: 'lf-hinweis', text: tr`${verstellt ? tr('Die Uhrzeit des Geräts wurde inzwischen zurückgestellt.') : tr`Die Uhr lief ${k.dauer(ms / 60000)}.`} Wie lange hast du wirklich gelesen?` });
    let vorschlag = w.von;
    // Kapitel mit fester Seitenangabe dürfen hinter der Seitenzahl des Buchs liegen, etwa das Register.
    const ende = einheit === '%' ? 100 : g.buch.gesamt ? g.buch.abschnitte.reduce((m, x) => Math.max(m, x.seiten?.bis ?? 0), g.buch.gesamt) : k.HOECHSTE;
    const ganz = (x: string) => (/^\d+$/.test(x.trim()) ? Number(x) : NaN);
    /** Was in den Feldern steht. null = ohne Seiten, undefined = ungültig */
    const eingetragen = (): k.Seiten | null | undefined => {
      const vonLeer = !w.von.trim(), bisLeer = !w.bis.trim();
      // Nur der unveränderte Vorschlag steht da: Es wurde keine Seite angegeben.
      if (bisLeer && (vonLeer || (!alt && w.von === vorschlag))) return null;
      const von = k.liesZahl(vonLeer ? w.bis : w.von), bis = k.liesZahl(bisLeer ? w.von : w.bis);
      if (Number.isNaN(von) || Number.isNaN(bis) || ((einheit || inMobil) && von < 0) || (einheit === '%' && bis > 100)) return undefined;
      return k.bereich(von, bis, einheit) ?? undefined;
    };
    /** Dasselbe in Originalseiten */
    const stelle = (): { seiten: k.Seiten | null; mobil?: k.Seiten } | undefined => {
      const s = eingetragen();
      if (!s || !inMobil) return s === undefined ? s : { seiten: s };
      const seiten = originalseiten(ausgabe!, s);
      return seiten === undefined ? seiten : { seiten, mobil: s };
    };
    const zone = () => (alt ? alt.zone : uhr?.versatz ?? geraeteversatz(w));
    const sitzung = (s: { seiten: k.Seiten | null; mobil?: k.Seiten }): k.Sitzung =>
      ({ datum: w.datum, zeit: w.zeit, zone: zone(), minuten: ganz(w.minuten), ...s, abschnitt: this.abschnitt });
    let eingabe: HTMLInputElement | null = null;
    // Ohne Seite bleibt der Fortschritt stehen, darum erst beim zweiten Tipp.
    let ohneSeite = false, speichern: { setButtonText(text: string): unknown } | null = null;
    const feld = (ziel: HTMLElement, name: string, typ: string, wert: string, setze: (v: string) => void, hinweis = '') =>
      new Zeile(ziel).setName(name).addText((t) => {
        eingabe ??= t.inputEl;
        t.inputEl.type = typ;
        if (typ === 'number') t.inputEl.inputMode = 'numeric';
        t.setPlaceholder(hinweis).setValue(wert).onChange((v) => { setze(v); zeigeVerteilung(); });
      });
    // Für römische Seiten braucht es die Buchstabentastatur.
    const art = roemisch ? 'text' : 'number';
    const minuten = (ziel: HTMLElement) => feld(ziel, tr('Minuten'), 'number', w.minuten, (v) => { w.minuten = v; }, fraglich ? tr('ungefähr') : '');
    const bis = (ziel: HTMLElement) => {
      bisFeld = feld(ziel, tr`Bis ${eins}`, art, w.bis, (v) => { w.bis = v; ohneSeite = false; speichern?.setButtonText(tr('Speichern')); }, alt ? tr('optional') : tr('zuletzt gelesen')).controlEl.querySelector('input');
    };
    let bisFeld: HTMLInputElement | null = null, vonFeld: HTMLInputElement | null = null;
    if (fraglich) minuten(el);
    const zeigeAusgabe = () => {
      const name = inMobil ? `${eins} (${ausgabe!.name})` : eins;
      for (const [f, text] of [[vonFeld, tr`Von ${name}`], [bisFeld, tr`Bis ${name}`]] as const) {
        f?.setAttribute('aria-label', text);
        f?.closest('.setting-item')?.querySelector('.setting-item-name')?.setText(text);
      }
    };
    if (uhr) bis(el);
    const verteilung = el.createDiv({ cls: 'lf-verteilung' });
    const mehr = uhr ? el.createEl('details', { cls: 'lf-quellenfelder' }) : el;
    if (uhr) mehr.createEl('summary', { text: tr('Mehr angeben') });
    feld(mehr, tr('Datum'), 'date', w.datum, (v) => { w.datum = v; });
    feld(mehr, tr('Beginn'), 'time', w.zeit, (v) => { w.zeit = v; });
    const dort = versatz({ ...w, zone: zone() });
    if (dort !== geraeteversatz(w)) mehr.createEl('p', { cls: 'lf-leise', text: tr`Datum und Beginn in der Ortszeit, in der du gelesen hast (${zonenname(dort)}).` });
    if (!fraglich) minuten(mehr);
    if (ausgabe) {
      new Zeile(mehr).setName(tr('Gelesen in')).addDropdown((d) => d.addOptions({ mobil: ausgabe.name, original: 'Original' }).setValue(inMobil ? 'mobil' : 'original').onChange((v) => {
        inMobil = v === 'mobil';
        Object.assign(w, start());
        vorschlag = w.von;
        if (vonFeld) vonFeld.value = w.von;
        if (bisFeld) bisFeld.value = w.bis;
        zeigeAusgabe();
        zeigeVerteilung();
      }));
    }
    vonFeld = feld(mehr, tr`Von ${eins}`, art, w.von, (v) => { w.von = v; }, (!ausgabe && zahl(a?.seiten?.von)) || tr('optional')).controlEl.querySelector('input');
    if (!uhr) { bis(mehr); el.append(verteilung); }
    zeigeAusgabe();
    const zeigeVerteilung = () => {
      stand?.setText([ganz(w.minuten) >= 1 ? k.dauer(ganz(w.minuten)) : '', w.von.trim() ? tr`ab ${inMobil ? `${ausgabe!.name}\u00a0${w.von.trim()}` : k.ortFest(k.liesZahl(w.von) || 0, einheit)}` : ''].filter(Boolean).join(' · '));
      const s = stelle();
      const auf = s?.seiten && ganz(w.minuten) >= 1 ? [...k.verteile(g.buch, sitzung(s))] : [];
      verteilung.empty();
      if (s?.mobil) verteilung.createDiv({ text: s.seiten ? tr`Im Original ${k.seitenFest(s.seiten)}` : tr('Im Original noch keine ganze Seite') });
      if (auf.length < 2) return;
      verteilung.createDiv({ text: tr`Wird nach ${viele} aufgeteilt:` });
      for (const [id, x] of auf) {
        verteilung.createDiv({ cls: 'lf-leise', text: `${k.kapitelname(g.buch.abschnitte.find((y) => y.id === id)!)}: ${k.mitWort(x.seiten, einheit)}, ${k.dauer(x.minuten)}` });
      }
    };
    if (a && !alt) new Zeile(mehr).setName(tr('Status')).addDropdown((d) => d
      .addOptions({ auto: tr('automatisch'), '/': k.STATUS['/'], x: k.STATUS.x, '>': k.STATUS['>'] })
      .setValue('auto').onChange((v) => { w.wahl = v === 'auto' ? null : (v as k.Status); }));

    let laeuft = false, versuch: k.Sitzung | null = null;
    const sichern = async () => {
      if (laeuft) return;
      const minuten = ganz(w.minuten);
      if (Number.isNaN(k.zeitpunkt(w.datum, w.zeit))) return void new Notice(tr('Bitte Datum und Beginn angeben.'));
      if (!(minuten >= 1 && minuten <= 1440)) return void new Notice(tr('Bitte 1 bis 1440 Minuten angeben.'));
      const s = stelle();
      if (!s) {
        const gemischt = !!eingetragen() || (!einheit && k.liesZahl(w.von) < 0 && k.liesZahl(w.bis) > 0);
        return void new Notice(gemischt ? tr('Römische und normale Seiten bitte als zwei Lesezeiten eintragen.') : tr('Die Seitenangabe passt nicht.'));
      }
      if (s.mobil && ausgabe!.letzte && s.mobil.bis > ausgabe!.letzte) return void new Notice(tr`„${ausgabe!.name}“ endet auf Seite ${ausgabe!.letzte}. Stimmt „Bis ${eins}“?`, 8000);
      if (s.seiten && s.seiten.bis > ende && s.seiten.bis !== alt?.seiten?.bis) {
        return void new Notice(g.buch.gesamt ? tr`Das Buch endet bei ${k.ortText(ende, einheit)}. Stimmt „Bis ${eins}“? Eine falsche Seitenzahl des Buchs änderst du unter „Bearbeiten“.` : tr`${k.ortText(s.seiten.bis, einheit)} ist zu hoch. Bitte „Bis ${eins}“ prüfen.`, 8000);
      }
      if (!s.seiten && !s.mobil && !alt && !w.wahl && a?.seiten && !ohneSeite) {
        ohneSeite = true;
        speichern?.setButtonText(einheit ? tr('Ohne Angabe speichern') : tr('Ohne Seite speichern'));
        bisFeld?.focus();
        return void new Notice(tr`Bis ${einheit === '%' ? tr('zu wie viel Prozent') : tr`zu welcher ${eins}`} hast du gelesen? Ohne Angabe bleibt dein Fortschritt stehen.`);
      }
      laeuft = true;
      try {
        // Scheitert erst ein späterer Schritt, darf der zweite Versuch nicht doppelt eintragen.
        const neu = sitzung(s), gestoppt = !!uhr && w.datum === jetzt.datum && w.zeit === jetzt.zeit, schon = versuch;
        versuch = neu;
        await this.plugin.buche(g.datei, w.datum, (t) => {
          const da = schon && k.steht(t, schon) ? schon : alt;
          return da ? k.aendereSitzung(t, da, neu) : k.bucheSitzung(t, neu, w.wahl, gestoppt);
        }, alt?.datum);
        // Wer weiterliest, hat das Buch nicht mehr weggelegt.
        if (uhr && g.standVonHand && (g.stand === 'Pausiert' || g.stand === 'Abgebrochen')) await this.plugin.setzeStand(g.datei, '');
        if (uhr) await this.plugin.stoppe();
        this.close();
      } catch (e) { meldung(e); } finally { laeuft = false; }
    };
    const unten = new Zeile(el.createDiv({ cls: 'lf-fuss' }));
    if (alt) loeschknopf(unten.controlEl, tr('Löschen'), () => void this.plugin.loescheSitzung(g.datei, alt).then(() => this.close()).catch(meldung));
    const verwirf = () => { void this.plugin.stoppe().catch(meldung); this.close(); };
    if (versehen) knopf(unten.controlEl, tr('Verwerfen'), verwirf, true);
    else if (uhr) loeschknopf(unten.controlEl, tr('Verwerfen'), verwirf, tr('Wirklich verwerfen?'));
    unten.addButton((b) => { speichern = b.setButtonText(tr('Speichern')).onClick(() => void sichern()); if (!versehen) b.setCta(); });
    zeigeVerteilung();
    if (uhr) (eingabe as HTMLInputElement | null)?.focus();
  }
  override onClose() { this.contentEl.empty(); }
}

export class LiestDuNoch extends Modal {
  private plugin: Lesefortschritt;
  private uhr: Uhr;
  private zu: () => void;
  constructor(app: App, plugin: Lesefortschritt, uhr: Uhr, zu: () => void) { super(app); this.plugin = plugin; this.uhr = uhr; this.zu = zu; }

  override onOpen() {
    this.titleEl.setText(tr('Liest du noch?'));
    this.contentEl.createEl('p', { text: tr`Deine Lesezeit läuft seit ${k.dauer(k.gelaufen(this.uhr, Date.now()) / 60000)}: ${this.uhr.pfad === BIBEL ? zeigeStellen(this.uhr.abschnitt) || tr('Bibel') : k.kapitelwort(this.uhr.abschnitt)}` });
    const antwort = (tut: () => Promise<void>) => () => { this.close(); void tut().catch(meldung); };
    new Zeile(this.contentEl)
      .addButton((b) => b.setButtonText(tr('Nein, beenden')).onClick(antwort(() => this.plugin.beende())))
      .addButton((b) => b.setButtonText(tr('Ja, weiter')).setCta().onClick(antwort(() => this.plugin.bestaetige())));
  }
  override onClose() { this.contentEl.empty(); this.zu(); }
}
