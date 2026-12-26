// Dialoge zum Bibellesen: Gelesenes eintragen, Leseplan anlegen und ändern.
import { Modal, Notice } from 'obsidian';
import * as b from './bibellesen.ts';
import * as k from './kern.ts';
import { tageBis } from './lernen.ts';
import type Lesefortschritt from './main.ts';
import { bildknopf, knopf, loeschknopf, meldung, Zeile } from './bausteine.ts';
import type { Uhr } from './typen.ts';
import { alleBuecher, liesStrichliste, strichName } from './strichliste.ts';
import { FotoLesen } from './foto.ts';
import { liesStriche, strichauftrag } from './scan.ts';
import { beruehrt, zeigeStellen, zumSpeichern } from './bibel.ts';
import { bibelauswahl } from './bibelauswahl.ts';
import { gebiet, tr } from './sprache.ts';

const anzahl = (n: number) => (n === 1 ? tr('1\u00a0Kapitel') : tr`${n.toLocaleString(gebiet())}\u00a0Kapitel`);
const beispiel = () => zeigeStellen('Röm 3–5; Ps 23; Joh 1,1–18');

/** Mit `alt` wird ein Eintrag geändert, mit `uhr` die laufende Lesezeit beendet. */
export class BibelEintrag extends Modal {
  private plugin: Lesefortschritt;
  private start: { text?: string; uhr?: Uhr; alt?: b.Lesung };
  constructor(plugin: Lesefortschritt, start: { text?: string; uhr?: Uhr; alt?: b.Lesung } = {}) { super(plugin.app); this.plugin = plugin; this.start = start; }

  override onOpen() {
    const { plugin, contentEl: el } = this, { uhr, alt } = this.start;
    this.titleEl.setText(uhr ? tr('Lesezeit beenden') : alt ? tr('Eintrag ändern') : tr('Bibellesen eintragen'));
    el.addClass('lf-dialog');
    const ms = uhr ? k.gelaufen(uhr, Date.now()) : 0;
    const verstellt = !!uhr && !uhr.pause && Date.now() < uhr.start, fraglich = verstellt || (!!uhr && k.zuLang(uhr, Date.now()));
    const versehen = !!uhr && !verstellt && ms < 60000;
    let text = alt ? b.stellenAnzeige(alt.stellen) : this.start.text ?? '';
    let datum = alt?.datum ?? k.lokal(new Date(uhr?.start ?? Date.now()), uhr?.versatz).datum;
    let minuten = alt ? String(alt.minuten || '') : uhr && !fraglich ? String(Math.max(1, Math.round(ms / 60000))) : '';
    if (versehen) el.createEl('p', { cls: 'lf-hinweis', text: tr('Das war weniger als eine Minute. Aus Versehen gestartet?') });
    if (fraglich) el.createEl('p', { cls: 'lf-hinweis', text: tr`${verstellt ? tr('Die Uhrzeit des Geräts wurde inzwischen zurückgestellt.') : tr`Die Uhr lief ${k.dauer(ms / 60000)}.`} Wie lange hast du wirklich gelesen?` });
    let feld!: HTMLInputElement;
    new Zeile(el).setName(tr('Was')).addText((t) => { feld = t.inputEl; t.setPlaceholder(beispiel()).setValue(text).onChange((v) => { text = v; zeige(); }); });
    const erkannt = el.createDiv({ cls: 'lf-leise', attr: { role: 'status' } });
    new Zeile(el).setName(tr('Datum')).addText((t) => { t.inputEl.type = 'date'; t.setValue(datum).onChange((v) => { datum = v; }); });
    new Zeile(el).setName(tr('Minuten')).addText((t) => { t.inputEl.type = 'number'; t.inputEl.inputMode = 'numeric'; t.setPlaceholder(fraglich ? tr('ungefähr') : tr('optional')).setValue(minuten).onChange((v) => { minuten = v; }); });
    const zeige = () => {
      const { stellen, unklar } = b.liesStellen(text);
      erkannt.setText(unklar.length ? tr`Nicht erkannt: ${unklar.join('; ')}` : stellen.length ? `${b.stellenAnzeige(stellen)} · ${anzahl(b.kapitelIn(stellen).length)}` : tr('Mehrere Stellen mit Strichpunkt trennen. Ein Buchname allein meint das ganze Buch.'));
    };
    zeige();
    let laeuft = false;
    const sichern = async () => {
      if (laeuft) return;
      const { stellen, unklar } = b.liesStellen(text), m = minuten.trim() ? Number(minuten) : 0;
      if (!stellen.length || unklar.length) return void new Notice(unklar.length ? tr`Nicht erkannt: ${unklar.join('; ')}. Zum Beispiel: ${beispiel()}` : tr('Bitte angeben, was du gelesen hast.'));
      if (!k.istDatum(datum)) return void new Notice(tr('Bitte ein Datum angeben.'));
      if (datum > k.lokal(new Date()).datum && datum !== alt?.datum) return void new Notice(tr('Das Datum liegt in der Zukunft.'));
      if (!Number.isInteger(m) || m < 0 || m > 1440) return void new Notice(tr('Bitte höchstens 1440 Minuten angeben oder das Feld leer lassen.'));
      laeuft = true;
      try {
        const neu: b.Lesung = { datum, stellen, minuten: m };
        await plugin.aendereBibel((t, erste) => (alt ? b.aendereLesung(t, alt, neu) : erste ? b.trageLesungEin(t, neu) : t), !alt);
        if (uhr) await plugin.stoppe();
        this.close();
      } catch (e) { meldung(e); } finally { laeuft = false; }
    };
    const unten = new Zeile(el.createDiv({ cls: 'lf-fuss' }));
    const verwirf = () => { void plugin.stoppe().catch(meldung); this.close(); };
    if (alt) loeschknopf(unten.controlEl, tr('Löschen'), () => void plugin.aendereBibel((t) => b.aendereLesung(t, alt, null), false).then(() => this.close()).catch(meldung));
    if (versehen) knopf(unten.controlEl, tr('Verwerfen'), verwirf, true);
    else if (uhr) loeschknopf(unten.controlEl, tr('Verwerfen'), verwirf, tr('Wirklich verwerfen?'));
    unten.addButton((x) => { x.setButtonText(tr('Speichern')).onClick(() => void sichern()); if (!versehen) x.setCta(); });
    if (!text) feld.focus();
  }
  override onClose() { this.contentEl.empty(); }
}

const EIGENE = 'eigene';
export class BibelplanDialog extends Modal {
  private plugin: Lesefortschritt;
  private alt: b.Bibelplan | null;
  constructor(plugin: Lesefortschritt, alt: b.Bibelplan | null) { super(plugin.app); this.plugin = plugin; this.alt = alt; }

  override onOpen() {
    const { plugin, alt, contentEl: el } = this, heute = k.lokal(new Date()).datum;
    this.titleEl.setText(alt ? tr('Leseplan ändern') : tr('Neuer Leseplan'));
    el.addClass('lf-dialog');
    const vorlagen = b.VORLAGEN.map((v) => ({ ...v, name: tr(v.name), text: zeigeStellen(v.text) })), erste = vorlagen[0]!;
    const p: b.Bibelplan = alt ? { ...alt, text: zeigeStellen(alt.text) } : { name: erste.name, von: heute, bis: b.endeNach(heute, erste.tage), text: erste.text, neuAb: '' };
    const felder: Partial<Record<'name' | 'text' | 'von' | 'bis', { setValue(v: string): unknown }>> = {};
    /** Bei eigener Auswahl folgen Name und Ende dem Umfang, bis man sie selbst ändert. */
    let eigene = !!alt, nameVorschlag = '', endeVorschlag = p.bis;
    const passe = () => {
      if (alt || !eigene) return;
      if (!p.name.trim() || p.name === nameVorschlag) felder.name!.setValue(p.name = nameVorschlag = b.planName(p.text));
      if (p.bis === endeVorschlag && k.istDatum(p.von) && b.reihen(p.text).length) felder.bis!.setValue(p.bis = endeVorschlag = b.endeNach(p.von, b.vorschlagTage(p.text)));
    };
    const waehle = (v: string) => {
      const vorlage = vorlagen[Number(v)];
      eigene = !vorlage;
      nameVorschlag = '';
      Object.assign(p, vorlage ? { name: vorlage.name, text: vorlage.text, bis: endeVorschlag = b.endeNach(p.von, vorlage.tage) } : { name: '', text: '' });
      for (const f of ['name', 'text', 'bis'] as const) felder[f]!.setValue(p[f]);
      zeige();
    };
    let vorlagenfeld: { setValue(v: string): unknown } | null = null;
    if (!alt) new Zeile(el).setName(tr('Vorlage')).addDropdown((d) => {
      vorlagenfeld = d.addOptions({ ...Object.fromEntries(vorlagen.map((v, i) => [String(i), v.name])), [EIGENE]: tr('Eigene Auswahl') }).setValue('0').onChange(waehle);
    });
    const feld = (name: string, f: 'name' | 'text' | 'von' | 'bis', hinweis = '') => new Zeile(el).setName(name).addText((t) => {
      felder[f] = t;
      if (f === 'von' || f === 'bis') t.inputEl.type = 'date';
      t.setPlaceholder(hinweis).setValue(p[f]).onChange((v) => {
        // Ein späterer Beginn verschiebt den ganzen Plan.
        if (f === 'von' && k.istDatum(v) && k.istDatum(p.von) && k.istDatum(p.bis) && !alt) {
          const vorgeschlagen = p.bis === endeVorschlag;
          felder.bis!.setValue(p.bis = b.endeNach(v, tageBis(p.von, p.bis) + 1));
          if (vorgeschlagen) endeVorschlag = p.bis;
        }
        p[f] = v;
        if (f === 'text') passe();
        zeige();
      });
    });
    feld(tr('Name'), 'name', tr('Fastenzeit, Hauskreis …'));
    feld(tr('Was'), 'text', tr('Mk; Röm 1–8 + Ps'));
    const teile = el.createDiv(), zurAuswahl = bildknopf(teile, 'list', tr('Teile der Bibel wählen'), () => {
      vorlagenfeld?.setValue(EIGENE);
      waehle(EIGENE);
      wahlfeld.querySelector('button')?.focus();
    }, 'lf-zurauswahl');
    const wahlfeld = teile.createDiv(), zeigeWahl = bibelauswahl(wahlfeld, () => p.text, (text) => {
      felder.text!.setValue(p.text = zeigeStellen(text));
      passe();
      zeige();
    });
    const hilfe = el.createDiv({ cls: 'lf-leise', text: tr('Strichpunkt heißt nacheinander, Plus heißt nebeneinander: „Gen–Mal + Mt–Offb“ gibt jeden Tag etwas aus beiden Testamenten.') });
    hilfe.addClass('lf-planhilfe');
    feld(tr('Beginn'), 'von');
    feld(tr('Ende'), 'bis');
    const schau = el.createDiv({ cls: 'lf-vorschau', attr: { role: 'status' } });
    /** Fehlertext oder '' */
    const fehler = () => {
      const unklar = p.text.split('+').flatMap((x) => b.liesStellen(x).unklar);
      if (unklar.length) return tr`Nicht erkannt: ${unklar.join('; ')}`;
      if (!b.reihen(p.text).length) return tr('Bitte angeben, was gelesen werden soll.');
      if (!k.istDatum(p.von) || !k.istDatum(p.bis)) return tr('Bitte Beginn und Ende angeben.');
      const tage = tageBis(p.von, p.bis) + 1;
      return tage < 1 ? tr('Das Ende liegt vor dem Beginn.') : tage > b.HOECHSTENS ? tr('Ein Plan darf höchstens fünf Jahre dauern.') : '';
    };
    const zeige = () => {
      zurAuswahl.hidden = eigene;
      wahlfeld.hidden = !eigene;
      if (eigene) zeigeWahl();
      schau.empty();
      const f = fehler();
      if (f) return void schau.createDiv({ cls: 'lf-leise', text: f });
      const { tage, gesamt } = b.planstand({ ...p, neuAb: '' }, [], p.von), mit = tage.filter((t) => t.kapitel.length);
      const [min, max] = [Math.min(...mit.map((t) => t.kapitel.length)), Math.max(...mit.map((t) => t.kapitel.length))];
      schau.createDiv({ text: tr`${anzahl(gesamt)} in ${tage.length === 1 ? tr('1 Tag') : tr`${tage.length} Tagen`}${mit.length < tage.length ? tr`, davon ${tage.length - mit.length} ohne Lesung` : ''}, ${min === max ? min : tr`${min} bis ${max}`} am Tag, ähnlich lang nach Versen` });
      for (const t of mit.slice(0, 3)) schau.createDiv({ cls: 'lf-leise', text: `${k.datumKurz(t.datum)} ${b.kapitelFest(t.kapitel)}` });
    };
    zeige();
    let laeuft = false;
    const schreibe = async (neu: b.Bibelplan | null) => {
      if (laeuft) return;
      laeuft = true;
      const weg = [alt, neu].flatMap((x) => x?.name ?? []);
      try {
        await plugin.aendereBibel((t, erste) => b.setzeBibelplan(t, weg, erste ? neu : null), !!neu);
        this.close();
      } catch (e) { meldung(e); } finally { laeuft = false; }
    };
    const unten = new Zeile(el.createDiv({ cls: 'lf-fuss' }));
    if (alt) loeschknopf(unten.controlEl, tr('Löschen'), () => void schreibe(null));
    unten.addButton((x) => x.setButtonText(tr('Speichern')).setCta().onClick(() => {
      const name = p.name.replace(/\s*\|\s*/g, ' ').trim(), f = fehler();
      if (!name) return void new Notice(tr('Bitte einen Namen angeben.'));
      if (f) return void new Notice(f);
      const gleich = (y: string) => y.toLowerCase() === name.toLowerCase();
      if (!(alt && gleich(alt.name)) && plugin.bibel.plaene.some((y) => gleich(y.name))) return void new Notice(tr`Einen Plan „${name}“ gibt es schon.`);
      // Ein anderer Umfang oder Beginn verteilt von vorne, ein anderes Ende nur den Rest.
      const umfang = zumSpeichern(p.text.trim()), gleichgeblieben = !!alt && alt.text === umfang && alt.von === p.von && p.neuAb <= p.bis;
      void schreibe({ ...p, name, text: umfang, neuAb: gleichgeblieben ? p.neuAb : '' });
    }));
  }
  override onClose() { this.contentEl.empty(); }
}

/** Früher Gelesenes angeben oder eine Strichliste einfügen, auch von einem Foto. */
export class StrichDialog extends Modal {
  private plugin: Lesefortschritt;
  private start: string;
  constructor(plugin: Lesefortschritt, start = '') { super(plugin.app); this.plugin = plugin; this.start = start; }

  override onOpen() {
    const { plugin, contentEl: el } = this, name = (s: b.Strich) => b.stellenText(s.stellen);
    this.titleEl.setText(tr('Schon früher gelesen'));
    el.addClass('lf-dialog');
    el.createEl('p', { cls: 'lf-leise', text: tr('Eine Zeile je Buch, Kapitel oder Stelle, dahinter wie oft: als Zahl oder mit Strichen. Du kannst auch eine fertige Liste oder Tabelle einfügen.') });
    const feld = el.createEl('textarea', { cls: 'lf-gliederung', attr: { rows: '8', 'aria-label': tr('Strichliste'), placeholder: tr('Röm: 5\nPs 23 ||||\nJoh 3,16 12x\nNT: 2') } });
    feld.value = this.start;
    const hilfen = el.createDiv({ cls: 'lf-fotos' });
    const dazu = (text: string) => { feld.value = [feld.value.trim(), text].filter(Boolean).join('\n'); zeige(); };
    knopf(hilfen, tr('Alle Bücher zum Ausfüllen'), () => { dazu(alleBuecher()); feld.focus(); feld.setSelectionRange(0, 0); feld.scrollTop = 0; });
    knopf(hilfen, tr('Liste vom Foto'), () => new FotoLesen(plugin.app, plugin.schluessel(), {
      titel: tr('Strichliste vom Foto'), hoechstens: 6, dauer: tr('Zählt die Striche. Das dauert ein paar Sekunden.'),
      aufnahme: tr('Fotografiere die Liste gerade und bei gutem Licht, bei mehreren Seiten jede einzeln.'),
      auftrag: strichauftrag, schritte: [tr('In der Claude-App einfügen, die Fotos der Strichliste anhängen und senden.'), tr('Die Antwort kopieren und hier ins Feld einfügen.')],
      lies: (schluessel, bilder, abbruch) => liesStriche(schluessel, bilder, abbruch), fertig: dazu,
    }).open());
    const schau = el.createDiv({ cls: 'lf-vorschau', attr: { role: 'status' } });
    let ersetzen = true;
    const frage = el.createDiv();
    new Zeile(frage).setName(tr('Schon in der Strichliste')).addDropdown((d) => d.addOptions({ ersetzen: tr('Zahl ersetzen'), dazu: tr('Dazuzählen') }).onChange((v) => { ersetzen = v === 'ersetzen'; zeige(); }));
    const da = new Map(plugin.bibel.striche.map((s) => [name(s), s]));
    const zeige = () => {
      const { striche, unklar } = liesStrichliste(feld.value), bekannt = striche.filter((s) => da.has(name(s)));
      schau.empty();
      frage.hidden = !bekannt.length;
      if (striche.length) schau.createDiv({ text: `${striche.length === 1 ? tr('1 Eintrag') : tr`${striche.length} Einträge`}: ${striche.slice(0, 12).map((s) => `${strichName(s)} ${ersetzen ? s.mal : s.mal + (da.get(name(s))?.mal ?? 0)}×`).join(', ')}${striche.length > 12 ? ' …' : ''}` });
      const auch = striche.flatMap((s) => [...da].filter(([n, y]) => n !== name(s) && y.stellen.some((u) => s.stellen.some((v) => beruehrt(u, v)))).map(([, y]) => strichName(y)));
      if (auch.length) schau.createDiv({ cls: 'lf-leise', text: tr`Zählt zusätzlich zu dem, was in der Strichliste schon steht: ${[...new Set(auch)].slice(0, 5).join(', ')}` });
      if (unklar.length) schau.createDiv({ cls: 'lf-hinweis', text: tr`Nicht erkannt: ${unklar.slice(0, 8).join(' · ')}${unklar.length > 8 ? tr` und ${unklar.length - 8} weitere` : ''}` });
      if (!striche.length && !unklar.length) schau.createDiv({ cls: 'lf-leise', text: tr('Striche haben kein Datum und zählen zusätzlich zum Leseprotokoll.') });
    };
    feld.addEventListener('input', zeige);
    zeige();
    let laeuft = false;
    new Zeile(el.createDiv({ cls: 'lf-fuss' })).addButton((x) => x.setButtonText(tr('Speichern')).setCta().onClick(async () => {
      const { striche, unklar } = liesStrichliste(feld.value);
      if (laeuft || !striche.length) return void (laeuft || new Notice(tr('Bitte angeben, was du gelesen hast, zum Beispiel „Röm: 5“.')));
      laeuft = true;
      try {
        await plugin.aendereStriche(striche.map((s) => ({ stellen: s.stellen, neu: (alt) => (ersetzen ? s.mal : alt + s.mal) })));
        if (!unklar.length) return this.close();
        // Was nicht erkannt wurde, bleibt zum Verbessern stehen.
        new Notice(tr`Gespeichert: ${striche.length === 1 ? tr('1 Eintrag') : tr`${striche.length} Einträge`}. Nicht erkannt: ${unklar.length === 1 ? tr('1 Zeile') : tr`${unklar.length} Zeilen`}, bitte verbessern.`);
        da.clear();
        for (const s of plugin.bibel.striche) da.set(name(s), s);
        feld.value = unklar.join('\n');
        zeige();
      } catch (e) { meldung(e); } finally { laeuft = false; }
    }));
    if (!this.start) feld.focus();
  }
  override onClose() { this.contentEl.empty(); }
}
