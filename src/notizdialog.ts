// Dialog zum Schreiben einer Lesenotiz, mit Bildern und Zitat aus dem Foto.
import { Modal, Notice, Setting, debounce } from 'obsidian';
import { begriffe, knopf, meldung } from './bausteine.ts';
import { alsJpeg, fotoknopf, FotoLesen } from './foto.ts';
import * as k from './kern.ts';
import type Lesefortschritt from './main.ts';
import type { Geladen } from './main.ts';
import * as n from './notizen.ts';
import { mitSeite } from './quelle.ts';
import * as scan from './scan.ts';

const HINWEISE: Record<n.Art, string> = {
  Gedanke: 'Was fällt dir auf?', Zitat: 'Wortlaut abtippen oder einfügen', Frage: 'Was ist dir unklar?', These: 'Was behauptet der Autor hier?',
  Definition: 'Erste Zeile: der Begriff\nDarunter: die Erklärung',
};

export class NotizSchreiben extends Modal {
  private plugin: Lesefortschritt;
  private g: Geladen;
  private start: { art?: n.Art; foto?: boolean };
  /** `foto` öffnet gleich die Bildauswahl. */
  constructor(plugin: Lesefortschritt, g: Geladen, start: { art?: n.Art; foto?: boolean } = {}) { super(plugin.app); this.plugin = plugin; this.g = g; this.start = start; }

  override onOpen() {
    const { g, plugin, contentEl: el } = this;
    const { uhr, entwurf } = plugin.daten;
    const { einheit, roemisch } = g.buch;
    this.titleEl.setText('Lesenotiz');
    let art: n.Art = this.start.art ?? 'Gedanke', laeuft = false;
    const start = (uhr?.pfad === g.datei.path ? uhr.seite : null) ?? k.lesezeichen(g.buch);
    let seite = start ? k.zahlText(start) : '', bibel = '';
    let stichworte: string[] = [], bilder: string[] = [];

    const reihe = el.createDiv({ cls: 'lf-arten', attr: { role: 'group', 'aria-label': 'Art' } });
    const knoepfe = n.ARTEN.map((a) => knopf(reihe, a, () => { art = a; zeige(); feld.focus(); }));
    const kapitel = () => k.abschnittZuSeite(g.buch, k.liesZahl(seite))?.titel ?? '';
    let seitenfeld!: HTMLInputElement;
    new Setting(el).setName(k.WORT[einheit].eins).addText((t) => {
      seitenfeld = t.inputEl;
      if (!roemisch) { t.inputEl.type = 'number'; t.inputEl.inputMode = 'numeric'; }
      t.setPlaceholder('optional').setValue(seite).onChange((v) => { seite = v.trim(); zeige(); });
    });
    const ort = el.createDiv({ cls: 'lf-leise' });
    const feld = el.createEl('textarea', { cls: 'lf-gliederung', attr: { rows: '6', 'aria-label': 'Notiz' } });
    // Entwurf sichern: iOS kann Obsidian mitten im Schreiben beenden, und ein Tipp daneben schließt den Dialog.
    if (entwurf?.pfad === g.datei.path) feld.value = entwurf.text;
    const sichere = debounce(() => void plugin.sichere(), 500);
    const merke = () => {
      plugin.daten.entwurf = feld.value ? { pfad: g.datei.path, text: feld.value } : null;
      sichere();
    };
    feld.addEventListener('input', merke);
    const zeige = () => {
      knoepfe.forEach((b, i) => b.setAttribute('aria-pressed', String(n.ARTEN[i] === art)));
      ort.setText(kapitel());
      feld.placeholder = HINWEISE[art];
    };
    zeige();
    /** „Seite 123“ am Ende einer Abschrift gehört ins Seitenfeld. */
    const uebernimm = (roh: string) => {
      const a = scan.liesAbschrift(roh);
      if (a.seite && !einheit) {
        // In einem Zahlenfeld verschwände „IX“.
        if (k.liesZahl(a.seite) < 0) seitenfeld.type = 'text';
        seitenfeld.value = seite = a.seite;
      }
      return a.text;
    };

    const fotos = el.createDiv({ cls: 'lf-fotos' });
    knopf(fotos, 'Zitat aus Foto', () => new FotoLesen(plugin.app, plugin.schluessel(), {
      titel: 'Zitat aus Foto', hoechstens: 4, dauer: 'Liest das Foto. Das dauert ein paar Sekunden.',
      aufnahme: 'Fotografiere die Seite aufrecht und bei gutem Licht. Ist eine Stelle angestrichen, wird nur sie abgeschrieben, sonst die ganze Seite.',
      kopf: (x) => x.createEl('p', { cls: 'lf-leise', text: 'Am iPhone meist auch kostenlos: lange ins Notizfeld tippen und „Text scannen“ wählen, je nach iOS-Version unter „Autom. ausfüllen“.' }),
      auftrag: () => scan.ABSCHRIFT,
      schritte: ['In der Claude-App einfügen, das Foto der Seite anhängen und senden.', 'Die Antwort kopieren und ins Notizfeld einfügen.'],
      lies: (schluessel, b, abbruch) => scan.schreibAb(schluessel, b, abbruch),
      fertig: (text) => {
        art = 'Zitat';
        feld.value = [feld.value.trim(), uebernimm(text)].filter(Boolean).join('\n');
        merke();
        zeige();
      },
    }).open());
    const anhaengen = fotoknopf(fotos, 'Bild anhängen', 'Bilder', async (dateien) => {
      try { for (const d of dateien) bilder.push(await alsJpeg(d)); } catch (e) { meldung(e); }
      zeigeBilder();
    });
    const liste = el.createDiv({ cls: 'lf-bilder' });
    const zeigeBilder = () => {
      liste.empty();
      bilder.forEach((b, i) => {
        const x = liste.createEl('button', { attr: { 'aria-label': `Bild ${i + 1} entfernen` } });
        x.createEl('img', { attr: { src: `data:image/jpeg;base64,${b}`, alt: '' } });
        x.createSpan({ text: '✕' });
        x.addEventListener('click', () => { bilder.splice(i, 1); zeigeBilder(); });
      });
    };

    // In einem Biologiebuch wäre das Feld nur im Weg.
    const biblisch = !g.themen.length || g.themen.some((x) => /theolog|bibel|relig|dogmati|exege|predigt/i.test(x)) || g.notizen.some((e) => e.bibel.length);
    let bibelfeld: HTMLInputElement | null = null;
    if (biblisch) new Setting(el).setName('Bibelstelle').addText((t) => { bibelfeld = t.inputEl; t.setPlaceholder('Röm 3,28').onChange((v) => { bibel = v; }); });
    // Auf die häufigsten beschränken, sonst schieben die Vorschläge den Knopf aus dem Bild.
    begriffe(el, 'Stichworte', 'Gnade, Freier Wille', plugin.stichworte.slice(0, 8), [], (v) => { stichworte = v; });

    const speichern = async (weiter: boolean) => {
      if (laeuft) return;
      const text = uebernimm(feld.value);
      if (!text.trim() && !bilder.length) return void new Notice('Die Notiz ist leer.');
      const stelle = seite ? k.liesZahl(seite) : null;
      if (Number.isNaN(stelle) || (einheit && stelle && stelle < 0)) return void new Notice('Die Seite passt nicht.');
      laeuft = true;
      try {
        await plugin.speichereNotiz(g.datei, { seite: stelle, art, kapitel: kapitel(), text, einheit, stichworte, bibel, datum: k.lokal(new Date()).datum, quelle: mitSeite(g.quelle, stelle ? k.ort(stelle, einheit) : '') }, bilder);
        plugin.daten.entwurf = null;
        await plugin.sichere();
        if (!weiter) return this.close();
        feld.value = '';
        // Die Bibelstelle gehört zur gespeicherten Notiz, Seite und Stichworte passen oft weiter.
        bibel = '';
        if (bibelfeld) bibelfeld.value = '';
        bilder = [];
        zeigeBilder();
        zeige();
        feld.focus();
        new Notice('Gespeichert.');
      } catch (e) { meldung(e); } finally { laeuft = false; }
    };
    new Setting(el.createDiv({ cls: 'lf-fuss' }))
      .addButton((b) => b.setButtonText('Speichern und nächste').onClick(() => void speichern(true)))
      .addButton((b) => b.setButtonText('Speichern').setCta().onClick(() => void speichern(false)));
    if (this.start.foto) anhaengen.click(); else feld.focus();
  }
  override onClose() { this.contentEl.empty(); }
}
