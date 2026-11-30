import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('companion guards speech synthesis access when the browser API is unavailable', async () => {
  const js = await readFile(new URL('../public/companion.js', import.meta.url), 'utf8');
  assert.match(js, /window\.speechSynthesis\?\.cancel\?\.\(\)/);
  assert.doesNotMatch(js, /(?<![.\w])speechSynthesis\?\.cancel\?\.\(\)/);
});

test('companion uses the window speech synthesis API for spoken replies', async () => {
  const js = await readFile(new URL('../public/companion.js', import.meta.url), 'utf8');
  assert.match(js, /'speechSynthesis'\s*in\s*window/);
  assert.match(js, /typeof window\.SpeechSynthesisUtterance\s*===\s*'function'/);
  assert.match(js, /window\.speechSynthesis\.cancel\(\)/);
  assert.match(js, /new window\.SpeechSynthesisUtterance\(pending\.textContent\)/);
  assert.match(js, /window\.speechSynthesis\.speak\(utterance\)/);
  assert.match(js, /utterance\.onend\s*=\s*\(\)\s*=>\s*setCompanionState\('idle'\)/);
});
