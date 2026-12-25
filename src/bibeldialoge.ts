// Dialoge zum Bibellesen: Gelesenes eintragen, Leseplan anlegen und ändern.
import { Modal, Notice } from 'obsidian';
import * as b from './bibellesen.ts';
import * as k from './kern.ts';
import { tageBis } from './lernen.ts';
import type Lesefortschritt from './main.ts';
import { knopf, loeschknopf, meldung, Zeile } from './bausteine.ts';
import type { Uhr } from './typen.ts';
import { alleBuecher, liesStrichliste, strichName } from './strichliste.ts';
import { FotoLesen } from './foto.ts';
import { liesStriche, STRICHAUFTRAG } from './scan.ts';
import { beruehrt } from './bibel.ts';

const anzahl = (n: number) => (n === 1 ? '1\u00a0Kapitel' : `${n.toLocaleString('de-AT')}\u00a0Kapitel`);
const BEISPIEL = 'Röm 3–5; Ps 23; Joh 1,1–18';

/** Mit `alt` wird ein Eintrag geändert, mit `uhr` die laufende Lesezeit beendet. */
export class BibelEintrag extends Modal {
  private plugin: Lesefortschritt;
  private start: { text?: string; uhr?: Uhr; alt?: b.Lesung };
  constructor(plugin: Lesefortschritt, start: { text?: string; uhr?: Uhr; alt?: b.Lesung } = {}) { super(plugin.app); this.plugin = plugin; this.start = start; }

  override onOpen() {
    const { plugin, contentEl: el } = this, { uhr, alt } = this.start;
    this.titleEl.setText(uhr ? 'Lesezeit beenden' : alt ? 'Eintrag ändern' : 'Bibellesen eintragen');
    el.addClass('lf-dialog');
    const ms = uhr ? k.gelaufen(uhr, Date.now()) : 0;
    const verstellt = !!uhr && !uhr.pause && Date.now() < uhr.start, fraglich = verstellt || (!!uhr && k.zuLang(uhr, Date.now()));
    const versehen = !!uhr && !verstellt && ms < 60000;
    let text = alt ? b.stellenText(alt.stellen) : this.start.text ?? '';
    let datum = alt?.datum ?? k.lokal(new Date(uhr?.start ?? Date.now()), uhr?.versatz).datum;
    let minuten = alt ? String(alt.minuten || '') : uhr && !fraglich ? String(Math.max(1, Math.round(ms / 60000))) : '';
    if (versehen) el.createEl('p', { cls: 'lf-hinweis', text: 'Das war weniger als eine Minute. Aus Versehen gestartet?' });
    if (fraglich) el.createEl('p', { cls: 'lf-hinweis', text: `${verstellt ? 'Die Uhrzeit des Geräts wurde inzwischen zurückgestellt.' : `Die Uhr lief ${k.dauer(ms / 60000)}.`} Wie lange hast du wirklich gelesen?` });
    let feld!: HTMLInputElement;
    new Zeile(el).setName('Was').addText((t) => { feld = t.inputEl; t.setPlaceholder(BEISPIEL).setValue(text).onChange((v) => { text = v; zeige(); }); });
    const erkannt = el.createDiv({ cls: 'lf-leise', attr: { role: 'status' } });
    new Zeile(el).setName('Datum').addText((t) => { t.inputEl.type = 'date'; t.setValue(datum).onChange((v) => { datum = v; }); });
    new Zeile(el).setName('Minuten').addText((t) => { t.inputEl.type = 'number'; t.inputEl.inputMode = 'numeric'; t.setPlaceholder(fraglich ? 'ungefähr' : 'optional').setValue(minuten).onChange((v) => { minuten = v; }); });
    const zeige = () => {
      const { stellen, unklar } = b.liesStellen(text);
      erkannt.setText(unklar.length ? `Nicht erkannt: ${unklar.join('; ')}` : stellen.length ? `${b.stellenText(stellen)} · ${anzahl(b.kapitelIn(stellen).length)}` : 'Mehrere Stellen mit Strichpunkt trennen. Ein Buchname allein meint das ganze Buch.');
    };
    zeige();
    let laeuft = false;
    const sichern = async () => {
      if (laeuft) return;
      const { stellen, unklar } = b.liesStellen(text), m = minuten.trim() ? Number(minuten) : 0;
      if (!stellen.length || unklar.length) return void new Notice(unklar.length ? `Nicht erkannt: ${unklar.join('; ')}. Zum Beispiel: ${BEISPIEL}` : 'Bitte angeben, was du gelesen hast.');
      if (!k.istDatum(datum)) return void new Notice('Bitte ein Datum angeben.');
      if (datum > k.lokal(new Date()).datum && datum !== alt?.datum) return void new Notice('Das Datum liegt in der Zukunft.');
      if (!Number.isInteger(m) || m < 0 || m > 1440) return void new Notice('Bitte höchstens 1440 Minuten angeben oder das Feld leer lassen.');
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
    if (alt) loeschknopf(unten.controlEl, 'Löschen', () => void plugin.aendereBibel((t) => b.aendereLesung(t, alt, null), false).then(() => this.close()).catch(meldung));
    if (versehen) knopf(unten.controlEl, 'Verwerfen', verwirf, true);
    else if (uhr) loeschknopf(unten.controlEl, 'Verwerfen', verwirf, 'Wirklich verwerfen?');
    unten.addButton((x) => { x.setButtonText('Speichern').onClick(() => void sichern()); if (!versehen) x.setCta(); });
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
    this.titleEl.setText(alt ? 'Leseplan ändern' : 'Neuer Leseplan');
    el.addClass('lf-dialog');
    const erste = b.VORLAGEN[0]!;
    const p: b.Bibelplan = alt ? { ...alt } : { name: erste.name, von: heute, bis: b.endeNach(heute, erste.tage), text: erste.text, neuAb: '' };
    const felder: Partial<Record<'name' | 'text' | 'von' | 'bis', { setValue(v: string): unknown }>> = {};
    if (!alt) new Zeile(el).setName('Vorlage').addDropdown((d) => d
      .addOptions({ ...Object.fromEntries(b.VORLAGEN.map((v, i) => [String(i), v.name])), [EIGENE]: 'Eigene Auswahl' }).setValue('0').onChange((v) => {
        const vorlage = b.VORLAGEN[Number(v)];
        Object.assign(p, vorlage ? { name: vorlage.name, text: vorlage.text, bis: b.endeNach(p.von, vorlage.tage) } : { name: '', text: '' });
        for (const f of ['name', 'text', 'bis'] as const) felder[f]!.setValue(p[f]);
        zeige();
      }));
    const feld = (name: string, f: 'name' | 'text' | 'von' | 'bis', hinweis = '') => new Zeile(el).setName(name).addText((t) => {
      felder[f] = t;
      if (f === 'von' || f === 'bis') t.inputEl.type = 'date';
      t.setPlaceholder(hinweis).setValue(p[f]).onChange((v) => {
        // Ein späterer Beginn verschiebt den ganzen Plan.
        if (f === 'von' && k.istDatum(v) && k.istDatum(p.von) && k.istDatum(p.bis) && !alt) { p.bis = b.endeNach(v, tageBis(p.von, p.bis) + 1); felder.bis!.setValue(p.bis); }
        p[f] = v;
        zeige();
      });
    });
    feld('Name', 'name', 'Fastenzeit, Hauskreis …');
    feld('Was', 'text', 'Mk; Röm 1–8 + Ps');
    const hilfe = el.createDiv({ cls: 'lf-leise', text: 'Strichpunkt heißt nacheinander, Plus heißt nebeneinander: „Gen–Mal + Mt–Offb“ gibt jeden Tag etwas aus beiden Testamenten.' });
    hilfe.addClass('lf-planhilfe');
    feld('Beginn', 'von');
    feld('Ende', 'bis');
    const schau = el.createDiv({ cls: 'lf-vorschau', attr: { role: 'status' } });
    /** Fehlertext oder '' */
    const fehler = () => {
      const unklar = p.text.split('+').flatMap((x) => b.liesStellen(x).unklar);
      if (unklar.length) return `Nicht erkannt: ${unklar.join('; ')}`;
      if (!b.reihen(p.text).length) return 'Bitte angeben, was gelesen werden soll.';
      if (!k.istDatum(p.von) || !k.istDatum(p.bis)) return 'Bitte Beginn und Ende angeben.';
      const tage = tageBis(p.von, p.bis) + 1;
      return tage < 1 ? 'Das Ende liegt vor dem Beginn.' : tage > b.HOECHSTENS ? 'Ein Plan darf höchstens fünf Jahre dauern.' : '';
    };
    const zeige = () => {
      schau.empty();
      const f = fehler();
      if (f) return void schau.createDiv({ cls: 'lf-leise', text: f });
      const { tage, gesamt } = b.planstand({ ...p, neuAb: '' }, [], p.von), mit = tage.filter((t) => t.kapitel.length);
      const [min, max] = [Math.min(...mit.map((t) => t.kapitel.length)), Math.max(...mit.map((t) => t.kapitel.length))];
      schau.createDiv({ text: `${anzahl(gesamt)} in ${tage.length === 1 ? '1 Tag' : `${tage.length} Tagen`}${mit.length < tage.length ? `, davon ${tage.length - mit.length} ohne Lesung` : ''}, ${min === max ? min : `${min} bis ${max}`} am Tag, ähnlich lang nach Versen` });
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
    if (alt) loeschknopf(unten.controlEl, 'Löschen', () => void schreibe(null));
    unten.addButton((x) => x.setButtonText('Speichern').setCta().onClick(() => {
      const name = p.name.replace(/\s*\|\s*/g, ' ').trim(), f = fehler();
      if (!name) return void new Notice('Bitte einen Namen angeben.');
      if (f) return void new Notice(f);
      const gleich = (y: string) => y.toLowerCase() === name.toLowerCase();
      if (!(alt && gleich(alt.name)) && plugin.bibel.plaene.some((y) => gleich(y.name))) return void new Notice(`Einen Plan „${name}“ gibt es schon.`);
      // Ein anderer Umfang oder Beginn verteilt von vorne, ein anderes Ende nur den Rest.
      const gleichgeblieben = !!alt && alt.text === p.text.trim() && alt.von === p.von && p.neuAb <= p.bis;
      void schreibe({ ...p, name, text: p.text.trim(), neuAb: gleichgeblieben ? p.neuAb : '' });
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
    this.titleEl.setText('Schon früher gelesen');
    el.addClass('lf-dialog');
    el.createEl('p', { cls: 'lf-leise', text: 'Eine Zeile je Buch, Kapitel oder Stelle, dahinter wie oft: als Zahl oder mit Strichen. Du kannst auch eine fertige Liste oder Tabelle einfügen.' });
    const feld = el.createEl('textarea', { cls: 'lf-gliederung', attr: { rows: '8', 'aria-label': 'Strichliste', placeholder: 'Röm: 5\nPs 23 ||||\nJoh 3,16 12x\nNT: 2' } });
    feld.value = this.start;
    const hilfen = el.createDiv({ cls: 'lf-fotos' });
    const dazu = (text: string) => { feld.value = [feld.value.trim(), text].filter(Boolean).join('\n'); zeige(); };
    knopf(hilfen, 'Alle Bücher zum Ausfüllen', () => { dazu(alleBuecher()); feld.focus(); feld.setSelectionRange(0, 0); feld.scrollTop = 0; });
    knopf(hilfen, 'Liste vom Foto', () => new FotoLesen(plugin.app, plugin.schluessel(), {
      titel: 'Strichliste vom Foto', hoechstens: 6, dauer: 'Zählt die Striche. Das dauert ein paar Sekunden.',
      aufnahme: 'Fotografiere die Liste gerade und bei gutem Licht, bei mehreren Seiten jede einzeln.',
      auftrag: () => STRICHAUFTRAG, schritte: ['In der Claude-App einfügen, die Fotos der Strichliste anhängen und senden.', 'Die Antwort kopieren und hier ins Feld einfügen.'],
      lies: (schluessel, bilder, abbruch) => liesStriche(schluessel, bilder, abbruch), fertig: dazu,
    }).open());
    const schau = el.createDiv({ cls: 'lf-vorschau', attr: { role: 'status' } });
    let ersetzen = true;
    const frage = el.createDiv();
    new Zeile(frage).setName('Schon in der Strichliste').addDropdown((d) => d.addOptions({ ersetzen: 'Zahl ersetzen', dazu: 'Dazuzählen' }).onChange((v) => { ersetzen = v === 'ersetzen'; zeige(); }));
    const da = new Map(plugin.bibel.striche.map((s) => [name(s), s]));
    const zeige = () => {
      const { striche, unklar } = liesStrichliste(feld.value), bekannt = striche.filter((s) => da.has(name(s)));
      schau.empty();
      frage.hidden = !bekannt.length;
      if (striche.length) schau.createDiv({ text: `${striche.length === 1 ? '1 Eintrag' : `${striche.length} Einträge`}: ${striche.slice(0, 12).map((s) => `${strichName(s)} ${ersetzen ? s.mal : s.mal + (da.get(name(s))?.mal ?? 0)}×`).join(', ')}${striche.length > 12 ? ' …' : ''}` });
      const auch = striche.flatMap((s) => [...da].filter(([n, y]) => n !== name(s) && y.stellen.some((u) => s.stellen.some((v) => beruehrt(u, v)))).map(([, y]) => strichName(y)));
      if (auch.length) schau.createDiv({ cls: 'lf-leise', text: `Zählt zusätzlich zu dem, was in der Strichliste schon steht: ${[...new Set(auch)].slice(0, 5).join(', ')}` });
      if (unklar.length) schau.createDiv({ cls: 'lf-hinweis', text: `Nicht erkannt: ${unklar.slice(0, 8).join(' · ')}${unklar.length > 8 ? ` und ${unklar.length - 8} weitere` : ''}` });
      if (!striche.length && !unklar.length) schau.createDiv({ cls: 'lf-leise', text: 'Striche haben kein Datum und zählen zusätzlich zum Leseprotokoll.' });
    };
    feld.addEventListener('input', zeige);
    zeige();
    let laeuft = false;
    new Zeile(el.createDiv({ cls: 'lf-fuss' })).addButton((x) => x.setButtonText('Speichern').setCta().onClick(async () => {
      const { striche, unklar } = liesStrichliste(feld.value);
      if (laeuft || !striche.length) return void (laeuft || new Notice('Bitte angeben, was du gelesen hast, zum Beispiel „Röm: 5“.'));
      laeuft = true;
      try {
        await plugin.aendereStriche(striche.map((s) => ({ stellen: s.stellen, neu: (alt) => (ersetzen ? s.mal : alt + s.mal) })));
        if (!unklar.length) return this.close();
        // Was nicht erkannt wurde, bleibt zum Verbessern stehen.
        new Notice(`Gespeichert: ${striche.length === 1 ? '1 Eintrag' : `${striche.length} Einträge`}. Nicht erkannt: ${unklar.length === 1 ? '1 Zeile' : `${unklar.length} Zeilen`}, bitte verbessern.`);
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
