// Teile der Bibel für einen Leseplan antippen: Testamente, Gruppen, einzelne Bücher und Kapitel.
import * as b from './bibellesen.ts';
import { buchName, kapitelzahl } from './bibel.ts';
import { auswahl, knopf } from './bausteine.ts';
import { tr } from './sprache.ts';

/** Das Textfeld bleibt maßgeblich: `lies` gibt seinen Inhalt, `schreibe` bekommt den neuen. Zurück kommt, was nach jeder Änderung am Text aufzurufen ist. */
export function bibelauswahl(el: HTMLElement, lies: () => string, schreibe: (text: string) => void): () => void {
  const neu: ((wahl: ReturnType<typeof b.buchwahl>) => void)[] = [];
  const druecke = (k: HTMLElement, stand: b.Buchwahl['stand']) => k.setAttribute('aria-pressed', { ganz: 'true', teils: 'mixed', nicht: 'false' }[stand]);
  /** Zuletzt angetipptes Buch, darunter stehen seine Kapitel */
  let aktiv: number | null = null;

  const teile = el.createDiv({ cls: 'lf-themen', attr: { role: 'group', 'aria-label': tr('Teile der Bibel') } });
  for (const t of b.TEILE) {
    const buecher = t.buecher();
    const stand = (wahl: ReturnType<typeof b.buchwahl>) => { const s = new Set(buecher.map((x) => wahl(x).stand)); return s.size > 1 ? 'teils' : [...s][0]!; };
    const k = knopf(teile, tr(t.name), () => { aktiv = null; schreibe(b.setzeBuecher(lies(), buecher, stand(b.buchwahl(lies())) !== 'ganz')); });
    neu.push((wahl) => druecke(k, stand(wahl)));
  }

  const einzeln = el.createEl('details', { cls: 'lf-buchwahl' });
  einzeln.createEl('summary', { text: tr('Einzelne Bücher und Kapitel') });
  for (const g of b.GRUPPEN) {
    const buecher = g.buecher();
    einzeln.createDiv({ cls: 'lf-bibelgruppe', text: tr(g.name) });
    const reihe = einzeln.createDiv({ cls: 'lf-themen', attr: { role: 'group', 'aria-label': tr(g.name) } });
    for (const x of buecher) {
      const k = knopf(reihe, '', () => {
        const an = b.buchwahl(lies())(x).stand === 'nicht';
        aktiv = an ? x : null;
        schreibe(b.setzeBuecher(lies(), [x], an));
      });
      neu.push((wahl) => { const w = wahl(x); druecke(k, w.stand); k.setText(w.text); k.setAttribute('aria-label', w.stand === 'teils' ? `${buchName(x)}: ${w.text}` : buchName(x)); });
    }
    const zeile = einzeln.createDiv({ cls: 'lf-kapitelspanne' });
    let gezeigt: number | null = null, felder: HTMLSelectElement[] = [];
    neu.push((wahl) => {
      const x = aktiv !== null && buecher.includes(aktiv) && kapitelzahl(aktiv) > 1 && wahl(aktiv).kapitel.length ? aktiv : null;
      if (x !== gezeigt) {
        gezeigt = x;
        zeile.empty();
        if (x === null) return;
        const zahlen = b.kapitelVon(x).map((_, i): [string, string] => [String(i + 1), String(i + 1)]);
        // Wird der Anfang hinter das Ende gestellt, wandert das andere Feld mit.
        const setze = (i: number) => {
          const [von, bis] = felder.map((f) => Number(f.value)) as [number, number];
          schreibe(b.setzeBuecher(lies(), [x], von <= bis ? [von, bis] : i ? [bis, bis] : [von, von]));
        };
        zeile.createSpan({ text: tr`${buchName(x)}, Kapitel` });
        const erstes = auswahl(zeile, tr('Erstes Kapitel'), zahlen, '1', () => setze(0));
        zeile.createSpan({ text: tr('bis') });
        felder = [erstes, auswahl(zeile, tr('Letztes Kapitel'), zahlen, '1', () => setze(1))];
      }
      if (x === null) return;
      const nummern = wahl(x).kapitel.map((y) => y % 1000);
      felder[0]!.value = String(Math.min(...nummern));
      felder[1]!.value = String(Math.max(...nummern));
    });
  }
  return () => { const wahl = b.buchwahl(lies()); for (const f of neu) f(wahl); };
}
