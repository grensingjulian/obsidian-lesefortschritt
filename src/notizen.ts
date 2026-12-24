// Lesenotizen: eine eigenständige Notiz je Buch, Einträge nach Seite geordnet.

export type Art = 'Gedanke' | 'Zitat' | 'Frage' | 'These';
export const ARTEN: Art[] = ['Gedanke', 'Zitat', 'Frage', 'These'];
export interface Eintrag { seite: number | null; art: Art; text: string; offen: boolean; zeile: number }
export interface NeuerEintrag { seite: number | null; art: Art; kapitel: string; text: string; datum: string; quelle: string }

const KOPF = /^## (?:S\. (\d+)|Ohne Seite) · (Gedanke|Zitat|Frage|These)(?: · .*)?$/;

export function parseNotizen(text: string): Eintrag[] {
  const r: Eintrag[] = [];
  text.split(/\r?\n/).forEach((z, zeile) => {
    const k = KOPF.exec(z);
    if (k) { r.push({ seite: k[1] ? Number(k[1]) : null, art: k[2] as Art, text: '', offen: false, zeile }); return; }
    const e = r.at(-1);
    if (!e || !z.trim()) return;
    if (e.art === 'Frage' && /^- \[ \] /.test(z)) e.offen = true;
    // Für die Vorschau genügt die erste Zeile mit Inhalt.
    if (!e.text) e.text = z.replace(/^(?:- \[.\] |> ?)/, '').replace(/^\\#/, '#').trim();
  });
  return r;
}

export function neueNotizdatei(buchLink: string, name: string): string {
  return `---\nbuch: ${JSON.stringify(`[[${buchLink}]]`)}\n---\n# Lesenotizen zu [[${buchLink}|${name}]]\n`;
}

export function fuegeNotizEin(text: string, n: NeuerEintrag): string {
  // Überschriften im Text würden die Einträge zerteilen.
  const zeilen = n.text.trim().split(/\r?\n/).map((z) => z.replace(/^(#{1,6}\s)/, '\\$1'));
  const inhalt = n.art === 'Zitat' ? [...zeilen.map((z) => `> ${z}`.trimEnd()), '', `(${n.quelle}${n.seite ? `, S. ${n.seite}` : ''})`]
    : n.art === 'Frage' ? zeilen.map((z, i) => (i ? `  ${z}`.trimEnd() : `- [ ] ${z}`)) : zeilen;
  const kopf = `## ${n.seite ? `S. ${n.seite}` : 'Ohne Seite'} · ${n.art}${n.kapitel ? ` · ${n.kapitel}` : ''}`;
  const block = [kopf, '', ...inhalt, '', `*${n.datum}*`, ''];
  // Nach Seite einsortieren; Einträge ohne Seite stehen am Ende.
  const danach = parseNotizen(text).find((e) => (n.seite === null ? false : e.seite === null || e.seite > n.seite));
  const alle = text.split('\n');
  if (danach) { alle.splice(danach.zeile, 0, ...block); return alle.join('\n'); }
  return `${text.trimEnd()}\n\n${block.join('\n')}`;
}
