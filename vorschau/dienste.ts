// Prüft die Buchdienste mit echten Anfragen: node vorschau/dienste.ts <isbn> …
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFileSync } from 'node:fs';
import * as i from '../src/isbn.ts';
const lauf = promisify(execFile);
// curl, weil es den Proxy dieser Umgebung kennt
const hole = async (u: string) => (await lauf('curl', ['-sfL', '-m', '20', u], { encoding: 'buffer', maxBuffer: 2e7 })).stdout;
for (const roh of process.argv.slice(2)) {
  const n = i.isbn13(roh);
  if (!n) { console.log(roh, 'ungültig'); continue; }
  const a = i.adressen(n);
  const [d, o] = await Promise.all([
    hole(a.dnb).then((b) => i.liesDnb(b.toString())).catch((e) => `Fehler ${e.code}`),
    hole(a.openLibrary).then((b) => i.liesOpenLibrary(JSON.parse(b.toString()), n)).catch((e) => `Fehler ${e.code}`)]);
  console.log(n, '\n  DNB', d, '\n  OL ', o);
  for (const u of (i.vereine(n, typeof d === 'string' ? null : d, typeof o === 'string' ? null : o)?.cover ?? [])) {
    const b = await hole(u).catch((e) => e.code as number);
    if (typeof b === 'number') { console.log('  Bild', new URL(u).host, 'Fehler', b); continue; }
    const art = i.bildart(new Uint8Array(b).buffer);
    console.log('  Bild', new URL(u).host, b.length, art);
    if (art) writeFileSync(`vorschau/cover-${n}.${art}`, b);
  }
}
