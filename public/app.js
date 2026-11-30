import { emptyEditor, openEditor, newEditor, isDirty, discardEditor, saveRequest, renameRequest, matchesFile } from './workspace-editor.js';
const $ = (selector, root = document) => root.querySelector(selector);
const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (text) => { const el = $('#toast'); el.textContent = text; el.classList.add('show'); clearTimeout(window.toastTimer); window.toastTimer = setTimeout(() => el.classList.remove('show'), 2800); };
let selectedFile = null;
let refreshInFlight = false;
let editor = emptyEditor();
let workspaceBusy = false;
let cachedFiles = [];
let editorActive = false;

function updateEditorControls() {
  const enabled = editorActive;
  const dirty = isDirty(editor);
  $('#editor-path').value = editor.path;
  $('#editor-path').disabled = workspaceBusy || !enabled || editor.originalPath !== null;
  $('#file-editor').disabled = workspaceBusy || !enabled;
  $('#save-virtual-file').disabled = workspaceBusy || !enabled || !dirty || !editor.path.trim();
  $('#rename-virtual-file').disabled = workspaceBusy || !editor.originalPath || dirty || editor.originalPath === '/readme.txt';
  $('#discard-virtual-file').disabled = workspaceBusy || !dirty;
  $('#delete-virtual-file').disabled = workspaceBusy || !editor.originalPath || editor.originalPath === '/readme.txt';
  $('#new-virtual-file').disabled = workspaceBusy;
  $('#file-status').textContent = workspaceBusy ? 'Working…' : dirty ? 'Unsaved changes · save or discard before renaming' : enabled ? 'Saved · virtual workspace only' : 'Select a file or create a new draft';
  const modified = editor.modifiedAt ? new Date(editor.modifiedAt).toLocaleString() : 'Unknown (legacy file)';
  $('#file-metadata').textContent = enabled ? `${editor.type.toUpperCase()} · ${new TextEncoder().encode(editor.content).length} bytes · Modified: ${editor.originalPath ? modified : 'Not saved yet'}` : 'Text files only · 32,000 bytes maximum per file';
}
function permitEditLoss() {
  return !workspaceBusy && (!isDirty(editor) || confirm('Discard unsaved workspace edits?'));
}
function displayEditor(next) {
  editor = next;
  selectedFile = next.originalPath;
  editorActive = Boolean(next.path || next.originalPath);
  $('#file-editor').value = next.content;
  updateEditorControls();
}
function drawFileTree() {
  const filter = $('#file-filter').value;
  const files = cachedFiles.filter((file) => matchesFile(file, filter));
  $('#file-tree').innerHTML = files.map((file) => `<button class="file-entry ${selectedFile === file.path ? 'selected' : ''}" data-file="${esc(file.path)}"><span>▤</span><b>${esc(file.path)}</b><small>${file.size} B</small></button>`).join('') || `<span class="dialog-status">${cachedFiles.length ? 'No files match this filter.' : 'Workspace is empty.'}</span>`;
  $('#file-tree').querySelectorAll('[data-file]').forEach((button) => button.addEventListener('click', () => selectFile(button.dataset.file)));
}

async function api(url, options = {}) {
  const token = sessionStorage.getItem('dc_access_token');
  const response = await fetch(url, { ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) { sessionStorage.removeItem('dc_access_token'); unlock(); throw new Error(data.error || 'Device locked.'); }
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
function formatUptime(seconds) { const h = Math.floor(seconds / 3600).toString().padStart(2, '0'); const m = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0'); const s = (seconds % 60).toString().padStart(2, '0'); return `${h}:${m}:${s}`; }
function unlock() { $('#access-gate').hidden = false; document.querySelectorAll('.content > :not(#access-gate)').forEach((el) => el.classList.add('locked-content')); $('#access-token').focus(); }
function lockWorkspace() { if (!permitEditLoss()) return; sessionStorage.removeItem('dc_access_token'); displayEditor(emptyEditor()); cachedFiles = []; drawFileTree(); unlock(); toast('Workspace locked'); }

async function renderFiles() {
  try {
    const { files } = await api('/api/files');
    cachedFiles = files;
    drawFileTree();
  } catch (error) { $('#file-tree').textContent = error.message; }
}
function renderPluginPanel(data) {
  const root = $('#plugin-list');
  root.replaceChildren();
  if (!data || data.status !== 'ready') { const message = document.createElement('span'); message.className = 'dialog-status'; message.textContent = 'Plugin registry unavailable; no plugin data is enabled.'; root.append(message); return; }
  if (!data.plugins.length) { const message = document.createElement('span'); message.className = 'dialog-status'; message.textContent = 'No reviewed plugins are enabled.'; root.append(message); return; }
  for (const plugin of data.plugins) {
    const card = document.createElement('div'); card.className = 'plugin-entry';
    const heading = document.createElement('strong'); heading.textContent = `${plugin.name} · ${plugin.version}`; card.append(heading);
    const description = document.createElement('p'); description.textContent = plugin.description; card.append(description);
    for (const view of plugin.cards) {
      const viewTitle = document.createElement('b'); viewTitle.textContent = view.title; card.append(viewTitle);
      const body = document.createElement('p'); body.textContent = view.body; card.append(body);
      for (const field of view.fields) { const value = document.createElement('small'); value.textContent = `${field.name}: ${field.value}`; card.append(value); }
    }
    for (const suggestion of plugin.suggestions) {
      const button = document.createElement('button'); button.className = 'proc-action'; button.textContent = suggestion.label; button.addEventListener('click', async () => {
        const target = suggestion.intent.parameters.processId;
        if (!confirm(`${suggestion.label} (${suggestion.intent.type} ${target})? This is a simulated process action and requires explicit confirmation.`)) return;
        button.disabled = true;
        try { await api('/api/plugin-intents', { method: 'POST', body: JSON.stringify({ pluginId: plugin.id, suggestionId: suggestion.id, intent: suggestion.intent, confirmed: true }) }); await refresh(); toast(`${suggestion.label} completed`); }
        catch (error) { toast(error.message); }
        finally { button.disabled = false; }
      }); card.append(button);
    }
    root.append(card);
  }
}
async function selectFile(path) {
  if (path === selectedFile || !permitEditLoss()) return;
  workspaceBusy = true;
  updateEditorControls();
  try {
    const file = await api('/api/files/read', { method: 'POST', body: JSON.stringify({ path }) });
    displayEditor(openEditor(file));
    drawFileTree();
  } catch (e) { toast(e.message); }
  finally { workspaceBusy = false; updateEditorControls(); }
}
async function refresh() {
  if (refreshInFlight || !sessionStorage.getItem('dc_access_token')) return;
  refreshInFlight = true;
  try {
    const [{ system, processes, services, activity }, runtime, plugins] = await Promise.all([api('/api/state'), api('/api/status'), api('/api/plugins')]);
    $('#cpu-value').textContent = system.cpu.toFixed(1); $('#cpu-meter').style.width = `${system.cpu}%`; $('#memory-value').textContent = system.memory; $('#memory-meter').style.width = `${system.memory}%`; $('#memory-used').textContent = `${Math.round(system.memory * 5.12)} MB`; $('#uptime').textContent = `UP ${formatUptime(system.uptimeSeconds)}`; $('#storage-value').textContent = `${(system.storageUsed / 1024).toFixed(1)} KB`; $('#file-count').textContent = system.fileCount;
    const processFilter = ($('#process-filter')?.value || '').trim().toLowerCase();
    const visibleProcesses = processFilter ? processes.filter((p) => `${p.id} ${p.name}`.toLowerCase().includes(processFilter)) : processes;
    $('#process-list').innerHTML = visibleProcesses.slice(0, 5).map((p) => `<div class="process-row"><div class="process-ident"><span class="proc-mark">${p.kind === 'system' ? '⌘' : '◈'}</span><span class="proc-name"><b>${esc(p.name)}</b><small>${esc(p.kind.toUpperCase())} · ${esc(p.id)}</small></span></div><span class="proc-status ${p.status === 'stopped' ? 'stopped' : ''}">● ${esc(p.status.toUpperCase())}</span><span class="proc-resource">${Number(p.cpu || 0).toFixed(1)}% CPU</span><button class="proc-action" data-process-action="${p.status === 'running' ? 'stop' : 'launch'}" data-id="${esc(p.id)}">${p.status === 'running' ? 'STOP' : 'START'}</button></div>`).join('');
    $('#process-count').textContent = String(processes.filter((p) => p.status === 'running').length); $('#active-count').textContent = String(processes.filter((p) => p.status === 'running').length); $('#process-mini').innerHTML = processes.filter((p) => p.status === 'running').slice(0, 5).map(() => '<i></i>').join('');
    $('#services-list').innerHTML = services.map((s) => `<div class="service-row"><div class="service-left"><span class="service-icon">⌁</span><span><b>${esc(s.name)}</b><small>${esc(s.detail)}</small></span></div><span class="service-state ${s.status === 'simulated' ? 'simulated' : ''}">● ${esc(s.status.toUpperCase())}</span></div>`).join('');
    const activityFilter = $('#activity-filter')?.value || 'all';
    const visibleActivity = activity.filter((item) => activityFilter === 'all' || item.type === activityFilter).slice(0, 5);
    $('#activity-list').innerHTML = visibleActivity.map((item) => `<div class="activity-row"><span class="activity-time">${new Date(item.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span><i class="activity-line"></i><span class="activity-text">${esc(item.text)}</span></div>`).join('') || '<span class="dialog-status">No activity matches this filter.</span>';
    $('#runtime-status').textContent = `${runtime.nodeSupported ? 'Node supported' : 'Node unsupported'} · ${runtime.host}:${runtime.port} · PID ${runtime.pid} · ${runtime.loopbackOnly ? 'loopback-only' : 'review public binding'}${runtime.warnings.length ? ` · ${runtime.warnings.length} warning${runtime.warnings.length === 1 ? '' : 's'}` : ''}`;
    renderPluginPanel(plugins);
  } catch (error) { if (!$('#access-gate').hidden) unlock(); else toast(error.message); } finally { refreshInFlight = false; }
}
async function renderDevices() {
  const list = $('#device-list');
  if (!list) return;
  $('#device-management-status').textContent = 'Loading trusted device inventory…';
  try {
    const data = await api('/api/openclaw/devices');
    list.replaceChildren();
    for (const device of data.devices) {
      const row = document.createElement('div');
      row.className = 'process-row';
      const label = document.createElement('div');
      label.className = 'process-ident';
      const name = document.createElement('span');
      name.className = 'proc-name';
      const title = document.createElement('b');
      title.textContent = device.deviceId;
      const meta = document.createElement('small');
      meta.textContent = `Approved ${new Date(device.approvedAt).toLocaleString()} · Last seen ${device.lastSeenAt === null ? 'Never' : new Date(device.lastSeenAt).toLocaleString()}`;
      name.append(title, meta); label.append(name);
      const state = document.createElement('span');
      state.className = `proc-status ${device.revokedAt === null ? '' : 'stopped'}`;
      state.textContent = device.revokedAt === null ? 'TRUSTED' : 'REVOKED';
      row.append(label, state);
      if (device.revokedAt === null) {
        const revoke = document.createElement('button');
        revoke.className = 'proc-action danger-action';
        revoke.textContent = 'REVOKE';
        revoke.addEventListener('click', async () => {
          if (!confirm(`Revoke trust for ${device.deviceId}? This cannot be undone.`)) return;
          try {
            await api('/api/openclaw/devices/revoke', { method: 'POST', body: JSON.stringify({ deviceId: device.deviceId, confirmRevoke: true }) });
            await renderDevices(); toast('Device trust revoked');
          } catch (error) { toast(error.message); }
        });
        row.append(revoke);
      }
      list.append(row);
    }
    if (!data.devices.length) list.textContent = 'No trusted devices enrolled.';
    $('#device-management-status').textContent = `${data.devices.length} registered device(s). Trusted status is not authentication or execution permission.`;
    const audit = await api('/api/openclaw/devices/audit');
    const auditRoot = $('#device-audit-list');
    auditRoot.replaceChildren();
    for (const event of audit.events) {
      const row = document.createElement('div'); row.className = 'activity-row';
      const time = document.createElement('span'); time.className = 'activity-time'; time.textContent = new Date(event.occurredAt).toLocaleString();
      const marker = document.createElement('i'); marker.className = 'activity-line';
      const label = document.createElement('span'); label.className = 'activity-text'; label.textContent = `${event.eventType}${event.deviceId ? ' · ' + event.deviceId : ''}`;
      row.append(time, marker, label); auditRoot.append(row);
    }
    if (!audit.events.length) auditRoot.textContent = 'No audit events recorded yet.';
  } catch (error) {
    list.textContent = '';
    $('#device-management-status').textContent = error.message;
  }
}
function showDialog(title, text) { $('#dialog-title').textContent = title; $('#dialog-body').textContent = text; $('#app-dialog').showModal(); }
async function runTerminal(command) { if (!command.trim()) return; const output = $('#terminal-output'); if (command.trim() === 'clear') { output.innerHTML = 'DC/OS SAFE CONSOLE · type <b>help</b><br>────────────────────────────────'; return; } output.innerHTML += `<br><span class="terminal-prompt">dcos $ ${esc(command)}</span><br>`; try { const result = await api('/api/terminal', { method: 'POST', body: JSON.stringify({ command }) }); output.innerHTML += esc(result.output).replace(/\n/g, '<br>'); await refresh(); } catch (error) { output.innerHTML += `<span class="terminal-error">${esc(error.message)}</span>`; } output.scrollTop = output.scrollHeight; }
async function askAssistant(question) { const output = $('#assistant-output'); output.innerHTML += `<div class="assistant-question">${esc(question)}</div><div class="assistant-answer">Thinking about the simulated status…</div>`; output.scrollTop = output.scrollHeight; try { const result = await api('/api/assistant', { method: 'POST', body: JSON.stringify({ question }) }); $('.assistant-answer:last-child', output).textContent = result.answer; } catch (error) { $('.assistant-answer:last-child', output).textContent = error.message; $('.assistant-answer:last-child', output).classList.add('assistant-error'); } }

$('#access-form').addEventListener('submit', async (event) => { event.preventDefault(); const token = $('#access-token').value; try { const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Unlock failed.'); sessionStorage.setItem('dc_access_token', data.sessionToken); $('#access-token').value = ''; $('#access-gate').hidden = true; document.querySelectorAll('.locked-content').forEach((el) => el.classList.remove('locked-content')); await refresh(); await renderFiles(); await renderDevices(); } catch (e) { toast(e.message); } });
function showView(view) { document.querySelectorAll('.nav-link').forEach((a) => a.classList.toggle('active', a.dataset.view === view)); const targets = { devices: $('#device-management-panel'), files: $('.file-manager-panel'), terminal: $('.terminal-panel'), processes: $('.processes-panel'), overview: $('.page-heading'), assistant: $('#assistant-panel') }; const target = targets[view] || targets.overview; target?.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (view === 'files') $('#file-editor').focus({ preventScroll: true }); if (view === 'terminal') $('#terminal-command').focus({ preventScroll: true }); if (view === 'assistant') $('#assistant-question').focus({ preventScroll: true }); if (view === 'devices') renderDevices(); }

document.addEventListener('click', async (event) => { const nav = event.target.closest('[data-view]'); if (nav) { event.preventDefault(); showView(nav.dataset.view); return; } if (event.target.closest('.notice-close')) { $('.notice').remove(); return; } if (event.target.closest('[data-action="help"]')) { showDialog('About this simulator', 'Digital Computer OS simulates computer concepts. CPU, memory, processes, network, and virtual files are not real hardware or your Android filesystem. The virtual terminal cannot execute host commands.'); return; } const proc = event.target.closest('[data-process-action], [data-action="launch"]'); if (proc) { try { await api('/api/process', { method: 'POST', body: JSON.stringify({ id: proc.dataset.id, action: proc.dataset.processAction || 'launch' }) }); await refresh(); } catch (e) { toast(e.message); } } });
$('#terminal-form').addEventListener('submit', async (event) => { event.preventDefault(); const input = $('#terminal-command'); const command = input.value; input.value = ''; await runTerminal(command); });
$('#terminal-clear').addEventListener('click', () => runTerminal('clear'));
$('#activity-filter')?.addEventListener('change', () => refresh());
$('#new-virtual-file').addEventListener('click', () => {
  if (!permitEditLoss()) return;
  let number = 1;
  while (cachedFiles.some((file) => file.path === `/projects/note-${number}.txt`)) number += 1;
  displayEditor(newEditor(`/projects/note-${number}.txt`));
  drawFileTree();
  $('#editor-path').focus();
});
$('#save-virtual-file').addEventListener('click', async () => {
  if (workspaceBusy || !isDirty(editor)) return;
  if (!editor.originalPath && cachedFiles.some((file) => file.path === editor.path)) { toast('A file already exists at this path. Select it to edit, or choose another path.'); return; }
  workspaceBusy = true;
  updateEditorControls();
  try {
    const request = saveRequest(editor);
    const saved = await api(request.url, { method: request.method, body: JSON.stringify(request.payload) });
    displayEditor(openEditor({ ...saved, content: editor.content }));
    await renderFiles(); await refresh(); toast('File saved');
  } catch (error) { toast(error.message); }
  finally { workspaceBusy = false; updateEditorControls(); }
});
$('#rename-virtual-file').addEventListener('click', async () => {
  if (workspaceBusy || !editor.originalPath || isDirty(editor)) return;
  const to = prompt('New absolute virtual path (existing files will not be overwritten):', editor.path);
  if (!to || to === editor.path) return;
  workspaceBusy = true; updateEditorControls();
  try {
    const request = renameRequest(editor, to);
    const renamed = await api(request.url, { method: request.method, body: JSON.stringify(request.payload) });
    displayEditor(openEditor({ ...renamed, content: editor.content }));
    await renderFiles(); await refresh(); toast(`Renamed to ${to}`);
  } catch (error) { toast(error.message); }
  finally { workspaceBusy = false; updateEditorControls(); }
});
$('#discard-virtual-file').addEventListener('click', () => {
  if (!permitEditLoss()) return;
  displayEditor(discardEditor(editor)); drawFileTree(); toast('Unsaved edits discarded');
});
$('#delete-virtual-file').addEventListener('click', async () => {
  if (workspaceBusy || !selectedFile || selectedFile === '/readme.txt') return;
  if (!confirm(`Delete ${selectedFile}?${isDirty(editor) ? ' Unsaved edits will also be lost.' : ''}`)) return;
  workspaceBusy = true; updateEditorControls();
  try {
    await api(`/api/files?path=${encodeURIComponent(selectedFile)}`, { method: 'DELETE' });
    displayEditor(emptyEditor()); await renderFiles(); await refresh(); toast('File deleted');
  } catch (error) { toast(error.message); }
  finally { workspaceBusy = false; updateEditorControls(); }
});
$('#backup-export').addEventListener('click', async () => { try { const backup = await api('/api/backup'); const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })); const a = Object.assign(document.createElement('a'), { href: url, download: `digital-computer-os-backup-${new Date().toISOString().slice(0, 10)}.json` }); a.click(); URL.revokeObjectURL(url); toast('Workspace backup downloaded'); } catch (e) { toast(e.message); } });
$('#backup-import').addEventListener('change', async (event) => {
  const file = event.target.files?.[0]; if (!file) return;
  let started = false;
  try {
    if (workspaceBusy) return;
    if (file.size > 100_000) throw new Error('Backup must fit the current 100 KB server request limit.');
    const backup = JSON.parse(await file.text());
    const preview = await api('/api/backup/preview', { method: 'POST', body: JSON.stringify(backup) });
    const migrationNote = preview.migration === 'none' ? 'No migration required.' : `Migration: ${preview.migration}.`;
    if (!confirm(`Restore ${preview.fileCount} files and ${preview.processCount} processes (${preview.bytes} bytes)? ${migrationNote} This replaces the current virtual workspace.${isDirty(editor) ? ' Unsaved edits will be lost.' : ''}`)) return;
    workspaceBusy = true; started = true; updateEditorControls();
    await api('/api/backup', { method: 'POST', body: JSON.stringify(backup) });
    displayEditor(emptyEditor()); await refresh(); await renderFiles(); toast('Backup restored');
  } catch (e) { toast(e.message); }
  finally { event.target.value = ''; if (started) { workspaceBusy = false; updateEditorControls(); } }
});
$('#assistant-form').addEventListener('submit', async (event) => { event.preventDefault(); const input = $('#assistant-question'); const question = input.value.trim(); if (!question) return; input.value = ''; await askAssistant(question); });
$('#logout-button').addEventListener('click', lockWorkspace);
$('#device-refresh')?.addEventListener('click', renderDevices);
$('#device-enroll-form')?.addEventListener('submit', async (event) => { event.preventDefault(); const input = $('#device-id-input'); const deviceId = input.value.trim(); if (!/^[A-Za-z0-9_-]{8,96}$/.test(deviceId)) { toast('Enter a valid device ID.'); return; } if (!confirm(`Approve and register device ${deviceId}?`)) return; try { await api('/api/openclaw/devices/enroll', { method: 'POST', body: JSON.stringify({ deviceId, approved: true }) }); input.value = ''; await renderDevices(); toast('Device registered as trusted'); } catch (error) { toast(error.message); } });
$('#file-filter').addEventListener('input', drawFileTree);
$('#process-filter').addEventListener('input', refresh);
$('#editor-path').addEventListener('input', () => { editor = { ...editor, path: $('#editor-path').value }; updateEditorControls(); });
$('#file-editor').addEventListener('input', () => { editor = { ...editor, content: $('#file-editor').value }; updateEditorControls(); });
window.addEventListener('beforeunload', (event) => { if (isDirty(editor) || workspaceBusy) { event.preventDefault(); event.returnValue = ''; } });
document.addEventListener('keydown', (event) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); showView('terminal'); } if (event.key === 'Escape' && $('#app-dialog').open) $('#app-dialog').close(); });
updateEditorControls();
if (sessionStorage.getItem('dc_access_token')) { refresh(); renderFiles(); renderDevices(); } else unlock();
setInterval(refresh, 5000);
