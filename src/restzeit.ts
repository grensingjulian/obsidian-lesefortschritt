// Wie lange ein Buch noch dauert, reine Logik.
import { seitenzahl, type Buch, type Sitzung, type Wert } from './kern.ts';
import { minutenJeTag, summe, letzteTage } from './auswertung.ts';
import { plusTage, tageBis } from './lernen.ts';
import { gebiet, tr } from './sprache.ts';

/** `fertig` ist '', wenn sich kein Tag schätzen lässt. */
export interface Rest { minuten: number; fertig: string }

/** Minuten je Seite. Eine einzelne oder sehr kurze Lesezeit sagt noch nichts. */
function tempo(sitzungen: Sitzung[]): number | null {
  const mit = sitzungen.filter((s) => s.seiten), minuten = mit.reduce((n, s) => n + s.minuten, 0);
  return mit.length >= 2 && minuten >= 30 ? minuten / mit.reduce((n, s) => n + seitenzahl(s.seiten), 0) : null;
}

/** Offene Seiten mal eigenes Tempo in diesem Buch, der Tag aus der Lesezeit der letzten vier Wochen. null heißt: zu wenige Daten. */
export function restzeit(buch: Buch, werte: Wert[], heute: string): Rest | null {
  if (buch.endeOffen || !buch.abschnitte.some((a) => a.seiten)) return null;
  // Beim zweiten Lesen ist man meist schneller, darum zählt zuerst der laufende Durchgang.
  const je = tempo(buch.jetzt) ?? tempo(buch.sitzungen);
  const minuten = (je ?? 0) * werte.reduce((n, w) => n + w.gewicht - w.gelesen, 0);
  if (minuten < 1) return null;
  const beginn = buch.sitzungen.reduce((m, s) => (s.datum < m ? s.datum : m), heute);
  // Wer erst vor drei Tagen begonnen hat, liest nicht zwingend jeden Tag so weiter.
  const tage = Math.min(28, Math.max(7, tageBis(beginn, heute) + 1));
  const gelesen = summe(minutenJeTag(buch.sitzungen), letzteTage(heute, tage));
  const noch = gelesen ? Math.ceil((minuten * tage) / gelesen) : Infinity;
  return { minuten, fertig: noch <= 365 ? plusTage(heute, noch) : '' };
}

export function restText(r: Rest): string {
  const zeit = r.minuten < 90 ? tr`${Math.max(5, Math.round(r.minuten / 5) * 5)} Minuten` : tr`${Math.round(r.minuten / 60)} Stunden`;
  const tag = r.fertig && new Date(`${r.fertig}T12:00:00Z`).toLocaleDateString(gebiet(), { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return tr`Noch etwa ${zeit}${tag ? tr`, bei deinem Tempo fertig um den ${tag}` : ''}`;
}
