import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, css, js] = await Promise.all([
  readFile(new URL('../public/control-center.html', import.meta.url), 'utf8'),
  readFile(new URL('../public/control-center.css', import.meta.url), 'utf8'),
  readFile(new URL('../public/control-center.js', import.meta.url), 'utf8'),
]);

test('master control center is a separate responsive page with external same-origin assets', () => {
  assert.match(html, /href="\/control-center\.css"/);
  assert.match(html, /src="\/control-center\.js"/);
  assert.match(html, /<meta name="viewport"/);
  assert.doesNotMatch(html, /<script(?![^>]*type="module")/i);
  assert.match(css, /@media\(max-width:700px\)/);
  assert.match(css, /prefers-reduced-motion/);
});

test('control center exposes the planned navigation groups', () => {
  for (const page of ['overview','computer','processes','files','terminal','storage','network','services','ai','architecture','security','automation','updates','settings']) {
    assert.match(html, new RegExp('data-page="' + page + '"'));
  }
});

test('control center uses existing authenticated APIs and no arbitrary execution primitives', () => {
  for (const endpoint of ['/api/auth/login','/api/state','/api/resources','/api/host/diagnostics','/api/services','/api/architecture','/api/files','/api/terminal','/api/backup','/api/snapshots','/api/assistant','/api/process']) {
    assert.ok(js.includes(endpoint), 'missing endpoint ' + endpoint);
  }
  assert.doesNotMatch(js, /\beval\s*\(|new\s+Function\s*\(|child_process|execSync|spawnSync/);
  assert.match(js, /sessionStorage/);
  assert.match(js, /confirmDigest/);
});

test('planned-only integrations are disclosed instead of presented as working controls', () => {
  assert.match(js, /No local automation scheduler API is exposed/);
  assert.match(js, /cannot fetch, install, commit, push, or change GitHub branches/);
  assert.match(html + js, /not physical Android hardware controls/);
});

test('control center exposes additional simulator controls without expanding host privileges', () => {
  assert.match(js, /data-action="restart"/);
  assert.match(js, /id="rename-file"/);
  assert.match(js, /\/api\/files\/rename/);
  assert.match(js, /id="load-host-diagnostics"/);
  assert.match(js, /async function loadHostDiagnostics/);
  assert.match(js, /No host shell is available/);
  const loadCore = js.slice(js.indexOf('async function loadCore'), js.indexOf('async function refreshPage'));
  assert.doesNotMatch(loadCore, /\/api\/host\/diagnostics/);
});

test('file explorer provides safe client-side search and sorting within virtual file metadata', () => {
  assert.match(js, /id="file-search"/);
  assert.match(js, /id="file-sort"/);
  assert.match(js, /function fileRows\(\)/);
  assert.match(js, /state\.fileQuery/);
  assert.match(js, /state\.fileSort==='size'/);
  assert.match(js, /state\.fileSort==='modified'/);
  assert.match(js, /data-file=/);
});
test('process manager provides client-side search and status filters without expanding process permissions', () => {
  assert.match(js, /id="process-search"/);
  assert.match(js, /id="process-status"/);
  assert.match(js, /function processRows\(\)/);
  assert.match(js, /state\.processStatus/);
  assert.match(js, /data-action="restart"/);
  assert.match(js, /Core system processes remain protected/);
});

test('app launcher catalogs approved simulator apps with search, categories, favorites and recents', () => {
  for (const id of ['notes','studio','monitor']) assert.match(js, new RegExp("id:'" + id + "'"));
  assert.match(js, /id="app-search"/);
  assert.match(js, /id="app-category"/);
  assert.match(js, /data-favorite=/);
  assert.match(js, /dc_app_favorites/);
  assert.match(js, /dc_recent_apps/);
});
test('app windows remain inside the simulator and use only the approved process API', () => {
  assert.match(js, /function appWindow\(win\)/);
  assert.match(js, /data-open-app=/);
  assert.match(js, /data-window-action="close"/);
  assert.match(js, /async function launchAppWindow/);
  assert.match(js, /\/api\/process/);
  assert.match(js, /never launches an Android app/);
  assert.doesNotMatch(js, /\bwindow\.open\s*\(|\bchild_process\b|execSync|spawnSync/);
});

test('overview desktop shortcuts reflect pinned apps and persist a bounded layout preference', () => {
  assert.match(js, /function renderDesktopShortcuts\(\)/);
  assert.match(js, /id="workspace-layout"/);
  assert.match(js, /dc_workspace_layout/);
  assert.match(js, /desktop-shortcut-grid/);
  assert.match(js, /data-open-app=/);
  assert.match(js, /Manage pinned apps/);
});

test('window manager supports multiple internal app windows and a taskbar', () => {
  assert.match(js, /windows:\[\]/);
  assert.match(js, /function renderWindowManager\(\)/);
  assert.match(js, /function focusWindow\(id\)/);
  assert.match(js, /function handleWindowAction\(id,action\)/);
  assert.match(js, /data-window-action="minimize"/);
  assert.match(js, /data-window-action="maximize"/);
  assert.match(js, /data-window-action="close"/);
  assert.match(js, /data-window-action="restore"/);
  assert.match(js, /window-taskbar/);
  assert.match(js, /No open windows/);
});
test('window close and minimize do not stop simulator processes or invoke host process APIs', () => {
  const manager = js.slice(js.indexOf('function handleWindowAction'), js.indexOf('async function launchAppWindow'));
  assert.doesNotMatch(manager, /\/api\/process|child_process|execSync|spawnSync/);
  assert.match(manager, /action==='close'/);
  assert.match(manager, /action==='minimize'/);
  assert.match(manager, /action==='maximize'/);
  assert.match(manager, /action==='restore'/);
  assert.doesNotMatch(js, /state\.openApp/);
});

test('window manager distinguishes an empty desktop from minimized windows', () => {
  assert.match(js, /All app windows are minimized\. Restore one from the taskbar/);
  assert.match(js, /No open windows\. Launch an app from Processes & apps or a desktop shortcut/);
});
