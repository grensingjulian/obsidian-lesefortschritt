// Bücher finden, die vermutlich zweimal im Vault liegen, etwa durch eine Sync-Kopie. Entschieden wird im Dialog.
import { Modal, Notice } from 'obsidian';
import { knopf, meldung } from './bausteine.ts';
import { datumKurz, lesezeitzahl, lokal } from './kern.ts';
import type Lesefortschritt from './main.ts';
import type { Geladen } from './typen.ts';
import { fehlende } from './zwilling.ts';
import { tr } from './sprache.ts';

export class Vergleichen extends Modal {
  private plugin: Lesefortschritt;
  private paar: [Geladen, Geladen];
  constructor(plugin: Lesefortschritt, paar: [Geladen, Geladen]) { super(plugin.app); this.plugin = plugin; this.paar = paar; }

  override onOpen() {
    const { plugin, paar, contentEl: el } = this;
    this.titleEl.setText(tr('Doppeltes Buch?'));
    el.addClass('lf-dialog');
    el.createEl('p', { text: tr('Diese beiden Notizen gehören vermutlich zum selben Buch. Solange beide zählen, sind gemeinsame Lesezeiten in der Statistik doppelt.') });
    paar.forEach((g, i) => {
      const andere = paar[1 - i]!;
      const box = el.createDiv({ cls: 'lf-karte' });
      box.createDiv({ cls: 'lf-quelle', text: g.datei.path });
      const nurHier = fehlende(andere.buch, g.buch).length;
      const geaendert = lokal(new Date(g.datei.stat.mtime));
      box.createDiv({ cls: 'lf-leise', text: [`${lesezeitzahl(g.buch.sitzungen.length)}${nurHier ? tr`, ${nurHier} davon nur hier` : ''}`,
        tr`${g.buch.abschnitte.filter((a) => a.status === 'x' || a.status === '>').length} von ${g.buch.abschnitte.length} Kapiteln gelesen`,
        tr`geändert ${datumKurz(geaendert.datum)} ${geaendert.zeit}`].join(' · ') });
      const reihe = box.createDiv({ cls: 'lf-kopf' });
      knopf(reihe, tr('Öffnen'), () => { this.close(); void plugin.app.workspace.getLeaf('tab').openFile(g.datei).catch(meldung); });
      knopf(reihe, tr('Diese behalten'), () => void plugin.behalte(g, andere).then((hinweis) => { this.close(); new Notice(hinweis, 8000); }).catch(meldung), true);
    });
    el.createEl('p', { cls: 'lf-leise', text: tr('Beim Behalten kommen Lesezeiten dazu, die nur in der anderen Notiz stehen. Status, Bewertung und eigener Text werden nicht übertragen. Die andere Notiz bleibt im Vault, zählt aber nicht mehr mit.') });
    knopf(el, tr('Es sind zwei verschiedene Bücher'), () => { plugin.trenne(paar[0].datei.path, paar[1].datei.path); this.close(); });
  }
  override onClose() { this.contentEl.empty(); }
}
