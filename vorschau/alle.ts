// Die Prüfungen hängen nicht voneinander ab und laufen darum gleichzeitig. Scheitert eine, scheitert der ganze Lauf.
import { spawn } from 'node:child_process';
const laeufe = ['pruefen.ts', 'stoerungen.ts'].map((datei) => new Promise<boolean>((fertig) => {
  const beginn = Date.now();
  spawn(process.execPath, [`vorschau/${datei}`], { stdio: 'inherit' }).on('close', (code) => {
    console.log(`${datei}: ${code ? 'FEHLER' : 'ok'} (${((Date.now() - beginn) / 1000).toFixed(1)} s)`);
    fertig(!code);
  });
}));
if (!(await Promise.all(laeufe)).every(Boolean)) process.exitCode = 1;
