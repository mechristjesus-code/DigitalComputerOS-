import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('companion reports unsupported voice input without blocking text chat', async () => {
  const js = await readFile(new URL('../public/companion.js', import.meta.url), 'utf8');
  assert.match(js, /window\.SpeechRecognition\|\|window\.webkitSpeechRecognition/);
  assert.match(js, /Speech recognition is not supported here\. You can still type\./);
});

test('companion catches microphone construction and startup failures', async () => {
  const js = await readFile(new URL('../public/companion.js', import.meta.url), 'utf8');
  assert.match(js, /try\s*\{\s*const active=new API\(\)/);
  assert.match(js, /active\.start\(\);\s*\}\s*catch\s*\{/);
  assert.match(js, /Could not start the microphone/);
});

test('companion exposes listening state and handles common speech errors', async () => {
  const js = await readFile(new URL('../public/companion.js', import.meta.url), 'utf8');
  assert.match(js, /mic\.setAttribute\('aria-pressed',String\(listening\)\)/);
  assert.match(js, /e\.error==='not-allowed'\|\|e\.error==='service-not-allowed'/);
  assert.match(js, /e\.error==='no-speech'/);
  assert.match(js, /active\.onend=\(\)=>/);
});
