// Was beim Veröffentlichen zusammenpassen muss. Läuft auf jedem Zweig, bevor version.yml auf main ein Release anlegt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lies = (pfad: string) => readFileSync(new URL(`../${pfad}`, import.meta.url), 'utf8');
const json = (pfad: string) => JSON.parse(lies(pfad));
const manifest = json('manifest.json');
const zahl = (v: string) => v.split('.').reduce((n, x) => n * 1000 + Number(x), 0);

test('Eine neue Version steht in manifest.json, package.json und package-lock.json', () => {
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  const { version, packages } = json('package-lock.json');
  assert.deepEqual([json('package.json').version, version, packages[''].version], Array(3).fill(manifest.version));
});

test('versions.json nennt die nötige Obsidian-Version', () => {
  // Ein neuer Eintrag ist nur nötig, wenn sich minAppVersion ändert.
  const stand = Object.entries(json('versions.json') as Record<string, string>).filter(([v]) => zahl(v) <= zahl(manifest.version)).sort((a, b) => zahl(a[0]) - zahl(b[0])).at(-1);
  assert.equal(stand?.[1], manifest.minAppVersion);
});

test('Der Bau nimmt Rücksicht auf ältere iPhones', () => {
  // Das SDK enthält einen regulären Ausdruck mit Lookbehind. Vor iOS 16.4 wäre damit die ganze Datei ungültig.
  assert.match(json('package.json').scripts.build, /--target=\S*\bios1[0-5]\b/);
});

test('Nur main veröffentlicht', () => {
  const pruefen = lies('.github/workflows/pruefen.yml');
  assert.match(pruefen, /branches-ignore: \[main\]/);
  assert.match(pruefen, /permissions:\n  contents: read\n/);
  assert.doesNotMatch(pruefen, /gh release|contents: write|pull_request_target/);
  assert.match(lies('.github/workflows/version.yml'), /^on:\n  push:\n    branches: \[main\]\n/m);
});
