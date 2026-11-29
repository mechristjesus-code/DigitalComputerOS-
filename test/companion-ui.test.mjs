import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('companion page provides an avatar, chat, voice controls and same-origin assets', async () => {
  const html = await readFile(new URL('../public/companion.html', import.meta.url), 'utf8');
  assert.match(html, /aria-label="Friendly digital companion avatar"/);
  assert.match(html, /id="chat-form"/);
  assert.match(html, /id="mic"/);
  assert.match(html, /\/companion\.css/);
  assert.match(html, /\/companion\.js/);
  assert.match(html, /id="dashboard-title"/);
  assert.match(html, /id="cpu-gauge"/);
  assert.match(html, /id="service-list"/);
  assert.match(html, /id="context-layers"/);
});

test('companion client uses authenticated existing assistant API and no provider secret', async () => {
  const js = await readFile(new URL('../public/companion.js', import.meta.url), 'utf8');
  assert.match(js, /fetch\('\/api\/assistant'/);
  assert.match(js, /Authorization:\s*`Bearer \$\{token\(\)\}`/);
  assert.match(js, /fetch\('\/api\/assistant\/context'/);
  assert.match(js, /const state = \['operational', 'degraded', 'offline'\]\.includes\(system\.status\) \? system\.status : 'unknown';/);
  assert.match(js, /textContent = layer\.name/);
  assert.match(js, /strokeDashoffset/);
  assert.doesNotMatch(js, /OPENAI_API_KEY|BUILT_IN_FORGE_API_KEY|api\.openai\.com/);
  assert.doesNotMatch(js, /eval\s*\(|new Function\s*\(/);
});
