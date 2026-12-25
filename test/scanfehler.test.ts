// Das echte SDK gegen gefälschte Antworten: Was sieht der Nutzer, wenn etwas schiefgeht?
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fehlertext, scanne } from '../src/scan.ts';

const anfang = [
  { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
  { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Einleitung 9' } },
];
const ende = (grund: string) => [{ type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: grund, stop_sequence: null }, usage: { output_tokens: 5 } }, { type: 'message_stop' }];
const strom = (...e: { type: string }[]) => () => new Response([...anfang, ...e].map((x) => `event: ${x.type}\ndata: ${JSON.stringify(x)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
const fehler = (status: number, type: string, message = 'English text') => () =>
  new Response(JSON.stringify({ type: 'error', error: { type, message }, request_id: 'req_1' }), { status, headers: { 'content-type': 'application/json', 'x-should-retry': 'false' } });

async function frage(antwort: () => Response) {
  const alt = globalThis.fetch, warnung = console.warn;
  globalThis.fetch = async () => antwort();
  console.warn = () => {};
  try { return await scanne('sk-ant-test', ['AAAA'], 'alles', new AbortController().signal, () => {}); } catch (e) { return `! ${fehlertext(e)}`; } finally { globalThis.fetch = alt; console.warn = warnung; }
}

test('Fehler beim Scannen stehen verständlich und auf Deutsch da', async () => {
  assert.equal(await frage(strom(...ende('end_turn'))), 'Einleitung 9');
  for (const [antwort, text] of [
    [strom({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } } as { type: string }), /überlastet/],
    [strom(), /abgebrochen/],
    [strom(...ende('max_tokens')), /weniger Fotos/],
    [strom(...ende('refusal')), /abgelehnt/],
    [fehler(401, 'authentication_error'), /API-Schlüssel wird nicht angenommen/],
    [fehler(404, 'not_found_error'), /Modell gibt es/],
    [fehler(413, 'request_too_large'), /zu groß/],
    [fehler(400, 'invalid_request_error', 'Your credit balance is too low'), /Guthaben ist aufgebraucht/],
    [fehler(400, 'invalid_request_error'), /nicht angenommen \(Fehler 400\)/],
    [fehler(529, 'overloaded_error'), /überlastet/],
    [() => { throw new TypeError('Load failed'); }, /Keine Verbindung/],
  ] as [() => Response, RegExp][]) {
    const r = await frage(antwort);
    assert.match(r, text);
    assert.doesNotMatch(r, /English|req_1|Overloaded|stream|path:/);
  }
});
