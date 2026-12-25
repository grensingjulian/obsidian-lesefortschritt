// Was nur dieses Gerät angeht, liegt nicht in data.json. Sonst überschriebe jeder Tipp am zweiten Gerät die laufende Uhr des ersten.

/** Uhr, Entwürfe und was gerade angezeigt wird. Ein weiteres Feld braucht nur seinen Namen in dieser Liste. */
export const GERAET = ['uhr', 'entwuerfe', 'entwurf', 'buch', 'mass', 'menge', 'verlauf', 'zeitraum', 'ordnung', 'tiefe', 'thema', 'stand', 'lehrstueck', 'bibelkarte'] as const;

type Felder = Record<string, unknown>;
const gleich = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const nur = (d: Felder, drin: boolean): Felder => Object.fromEntries(Object.entries(d).filter(([f]) => (GERAET as readonly string[]).includes(f) === drin));

export class Speicher {
  /** Gerätefelder, die eine frühere Version in data.json hinterlassen hat */
  private rest: Felder = {};
  /** davon die, die dieses Gerät übernommen hat */
  private eigen = new Set<string>();

  /** `geraet` geht vor. Fehlt dort ein Feld, gilt einmalig noch der Stand aus data.json. */
  lade<D extends object>(vorgabe: D, datei: object | null, geraet: object | null): D {
    const daten = { ...vorgabe, ...datei, ...geraet };
    this.rest = nur({ ...datei }, true);
    this.eigen = new Set(Object.keys(this.rest).filter((f) => gleich(this.rest[f], (daten as Felder)[f])));
    return daten;
  }

  /** Alte Felder bleiben in data.json, bis dieses Gerät sie ändert: Vielleicht läuft die Uhr auf einem, das noch nicht aktualisiert ist. */
  teile(daten: object): { datei: Felder; geraet: Felder } {
    const alle = { ...daten } as Felder;
    for (const f of this.eigen) if (!gleich(this.rest[f], alle[f])) { delete this.rest[f]; this.eigen.delete(f); }
    return { datei: { ...nur(alle, false), ...this.rest }, geraet: nur(alle, true) };
  }
}

/** Ersetzt einen Pfad, wo immer er steht, auch als Schlüssel. */
export function zieheUm<T>(wert: T, alt: string, neu: string): T {
  if (wert === alt) return neu as T;
  if (Array.isArray(wert)) return wert.map((x) => zieheUm(x, alt, neu)) as T;
  if (!wert || typeof wert !== 'object') return wert;
  // Lag am neuen Pfad noch etwas von früher, gilt das Mitgezogene.
  return Object.fromEntries(Object.entries(wert).filter(([k]) => k !== neu || !(alt in wert)).map(([k, v]) => [k === alt ? neu : k, zieheUm(v, alt, neu)])) as T;
}
