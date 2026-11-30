import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('companion renders untrusted conversation content as text, never HTML', async () => {
  const js = await read('../public/companion.js');
  assert.match(js, /el\.textContent\s*=\s*text/);
  assert.match(js, /pending\.textContent\s*=/);
  assert.doesNotMatch(js, /\b(?:innerHTML|outerHTML|insertAdjacentHTML|document\.write)\b/);
  assert.doesNotMatch(js, /\beval\s*\(|\bnew\s+Function\s*\(/);
});

test('companion sends questions only to the same-origin authenticated assistant route', async () => {
  const js = await read('../public/companion.js');
  assert.match(js, /sessionStorage\.getItem\('dc_access_token'\)/);
  assert.match(js, /if\(!token\(\)\)/);
  assert.match(js, /fetch\('\/api\/assistant'/);
  assert.match(js, /Authorization:'Bearer '\+token\(\)/);
  assert.match(js, /method:'POST'/);
  assert.doesNotMatch(js, /localStorage|https?:\/\//);
});

test('expired sessions are invalidated and assistant output is inserted as text', async () => {
  const js = await read('../public/companion.js');
  assert.match(js, /r\.status===401/);
  assert.match(js, /sessionStorage\.removeItem\('dc_access_token'\)/);
  assert.match(js, /pending\.textContent=data\.answer/);
  assert.match(js, /pending\.textContent=e\.message/);
});

test('companion input has a visible client-side length bound', async () => {
  const html = await read('../public/companion.html');
  assert.match(html, /<textarea[^>]*maxlength="500"/i);
});
