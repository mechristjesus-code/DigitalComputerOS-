import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, js] = await Promise.all([
  readFile(new URL('../public/control-center.html', import.meta.url), 'utf8'),
  readFile(new URL('../public/control-center.js', import.meta.url), 'utf8'),
]);

test('Recovery Review is registered in navigation and page routing', () => {
  assert.match(html, /data-page="recovery"/);
  assert.match(js, /recovery:\['Recovery review'/);
  assert.match(js, /recovery:renderRecovery/);
});

test('Recovery Review validates and renders a complete v1 report', () => {
  assert.match(js, /function renderRecovery\(\)/);
  assert.match(js, /report\.managerVersion!==1/);
  assert.match(js, /report\.audit/);
  assert.match(js, /report\.preview/);
  assert.match(js, /report\.staging/);
  assert.match(js, /report\.authorization/);
  assert.match(js, /stagingAllowed===true/);
  assert.match(js, /restoreAllowed===true/);
  assert.match(js, /liveStateMutationAllowed===true/);
});

test('Recovery Review imports reports locally and does not call a mutation endpoint', () => {
  const start = js.indexOf('function renderRecovery()');
  const end = js.indexOf('function renderPage()', start);
  const renderer = js.slice(start, end);
  assert.match(renderer, /type="file" accept="application\/json/);
  assert.match(renderer, /id="recovery-json"/);
  assert.match(js, /files\[0\]\.text\(\)/);
  assert.match(js, /Read-only report loaded locally/);
  assert.doesNotMatch(renderer, /fetch\s*\(|\/api\//);
});

test('Recovery Review clearly discloses that it cannot stage or restore', () => {
  assert.match(js, /This viewer cannot stage or restore files/);
  assert.match(js, /No files were copied or overwritten/);
});
