// Startseite und Lesebildschirm
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../src/kern.ts';
import * as aw from '../src/auswertung.ts';
import { zitatDesTages } from '../src/notizen.ts';
import { passendesZiel } from '../src/rueckblick.ts';

const buch = (sitzungen: string) => k.parseBuch(`---\nseiten: 100\n---\n- [ ] A (ab S. 1)\n\n## Leseprotokoll\n${sitzungen}`);

test('Uhr', () => {
  assert.deepEqual([0, 24 * 60000 + 18000, 3599999, 3600000, 36061000].map(k.uhrzeit), ['0:00', '24:18', '59:59', '1:00:00', '10:01:01']);
});

test('Weiterlesen nimmt das zuletzt gelesene Buch, das noch offen ist', () => {
  const b = (name: string, stand: k.Stand, s = '') => ({ name, stand, buch: buch(s) });
  const alt = b('alt', 'Lese ich', '- 2026-12-01 10:00 | 20 min | S. 1–10 | A'), neu = b('neu', 'Lese ich', '- 2026-12-02 10:00 | 20 min | S. 1–10 | A');
  const fertig = b('fertig', 'Fertig', '- 2026-12-03 10:00 | 20 min | S. 1–10 | A'), pause = b('pause', 'Pausiert', '- 2026-12-04 10:00 | 20 min | S. 1–10 | A');
  const amEnde = b('amEnde', 'Lese ich', '- 2026-12-05 10:00 | 20 min | S. 1–100 | A'), offen = b('offen', 'Will ich lesen');
  assert.equal(k.aktuelles([offen, alt, neu, fertig, pause, amEnde])?.name, 'neu');
  assert.equal(k.aktuelles([fertig, offen])?.name, 'offen');
  assert.equal(k.aktuelles([fertig, pause, amEnde]), null);
});

test('Zitat des Tages bleibt am selben Tag und wechselt zwischen den Tagen', () => {
  const alle = Array.from({ length: 12 }, (_, i) => ({ art: i % 3 ? 'Zitat' : 'Gedanke', text: `Text ${i}` }));
  const tage = aw.letzteTage('2026-12-31', 60).map((t) => zitatDesTages(alle, t)!);
  assert.ok(tage.every((e) => e.art === 'Zitat'));
  assert.ok(new Set(tage).size >= 7, `nur ${new Set(tage).size} von 8`);
  assert.equal(zitatDesTages([...alle].reverse(), '2026-12-24'), zitatDesTages(alle, '2026-12-24'));
  assert.equal(zitatDesTages([{ art: 'Zitat', text: '' }], '2026-12-24'), null);
});

test('Ziel beim Lesen', () => {
  const w = { thema: 'Theologie', minuten: 300, je: 'woche' as const }, t = { thema: '', minuten: 45, je: 'tag' as const }, th = { ...w, je: 'tag' as const };
  assert.equal(passendesZiel([w, th, t], ['Theologie']), t);
  assert.equal(passendesZiel([w, th], ['Theologie']), th);
  assert.equal(passendesZiel([w, th], ['Roman']), null);
});
