const $ = (selector, root = document) => root.querySelector(selector);
const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (text) => { const el = $('#toast'); el.textContent = text; el.classList.add('show'); clearTimeout(window.toastTimer); window.toastTimer = setTimeout(() => el.classList.remove('show'), 2800); };
let selectedFile = null;
let refreshInFlight = false;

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
function lockWorkspace() { sessionStorage.removeItem('dc_access_token'); selectedFile = null; $('#file-editor').value = ''; $('#file-editor').disabled = true; $('#save-virtual-file').disabled = true; $('#delete-virtual-file').disabled = true; unlock(); toast('Workspace locked'); }

async function renderFiles() {
  try {
    const { files } = await api('/api/files');
    const tree = $('#file-tree');
    const filter = ($('#file-filter')?.value || '').trim().toLowerCase();
    const visibleFiles = filter ? files.filter((f) => f.path.toLowerCase().includes(filter)) : files;
    tree.innerHTML = visibleFiles.map((f) => `<button class="file-entry ${selectedFile === f.path ? 'selected' : ''}" data-file="${esc(f.path)}"><span>▤</span><b>${esc(f.path)}</b><small>${f.size} B</small></button>`).join('') || '<span class="dialog-status">Workspace is empty.</span>';
    tree.querySelectorAll('[data-file]').forEach((button) => button.addEventListener('click', () => selectFile(button.dataset.file)));
  } catch (error) { $('#file-tree').textContent = error.message; }
}
async function selectFile(path) {
  try {
    const file = await api('/api/files/read', { method: 'POST', body: JSON.stringify({ path }) });
    selectedFile = file.path; $('#editor-path').value = file.path; $('#editor-path').disabled = true; $('#file-editor').value = file.content; $('#file-editor').disabled = false; $('#save-virtual-file').disabled = false; $('#delete-virtual-file').disabled = file.path === '/readme.txt'; $('#file-status').textContent = file.path === '/readme.txt' ? 'Protected baseline file · read-only deletion' : 'Text files only · 32 KB maximum per file'; await renderFiles();
  } catch (e) { toast(e.message); }
}
async function refresh() {
  if (refreshInFlight || !sessionStorage.getItem('dc_access_token')) return;
  refreshInFlight = true;
  try {
    const { system, processes, services, activity } = await api('/api/state');
    $('#cpu-value').textContent = system.cpu.toFixed(1); $('#cpu-meter').style.width = `${system.cpu}%`; $('#memory-value').textContent = system.memory; $('#memory-meter').style.width = `${system.memory}%`; $('#memory-used').textContent = `${Math.round(system.memory * 5.12)} MB`; $('#uptime').textContent = `UP ${formatUptime(system.uptimeSeconds)}`; $('#storage-value').textContent = `${(system.storageUsed / 1024).toFixed(1)} KB`; $('#file-count').textContent = system.fileCount;
    const processFilter = ($('#process-filter')?.value || '').trim().toLowerCase();
    const visibleProcesses = processFilter ? processes.filter((p) => `${p.id} ${p.name}`.toLowerCase().includes(processFilter)) : processes;
    $('#process-list').innerHTML = visibleProcesses.slice(0, 5).map((p) => `<div class="process-row"><div class="process-ident"><span class="proc-mark">${p.kind === 'system' ? '⌘' : '◈'}</span><span class="proc-name"><b>${esc(p.name)}</b><small>${esc(p.kind.toUpperCase())} · ${esc(p.id)}</small></span></div><span class="proc-status ${p.status === 'stopped' ? 'stopped' : ''}">● ${esc(p.status.toUpperCase())}</span><span class="proc-resource">${Number(p.cpu || 0).toFixed(1)}% CPU</span><button class="proc-action" data-process-action="${p.status === 'running' ? 'stop' : 'launch'}" data-id="${esc(p.id)}">${p.status === 'running' ? 'STOP' : 'START'}</button></div>`).join('');
    $('#process-count').textContent = String(processes.filter((p) => p.status === 'running').length); $('#active-count').textContent = String(processes.filter((p) => p.status === 'running').length); $('#process-mini').innerHTML = processes.filter((p) => p.status === 'running').slice(0, 5).map(() => '<i></i>').join('');
    $('#services-list').innerHTML = services.map((s) => `<div class="service-row"><div class="service-left"><span class="service-icon">⌁</span><span><b>${esc(s.name)}</b><small>${esc(s.detail)}</small></span></div><span class="service-state ${s.status === 'simulated' ? 'simulated' : ''}">● ${esc(s.status.toUpperCase())}</span></div>`).join('');
    $('#activity-list').innerHTML = activity.slice(0, 5).map((item) => `<div class="activity-row"><span class="activity-time">${new Date(item.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span><i class="activity-line"></i><span class="activity-text">${esc(item.text)}</span></div>`).join('');
  } catch (error) { if (!$('#access-gate').hidden) unlock(); else toast(error.message); } finally { refreshInFlight = false; }
}
function showDialog(title, text) { $('#dialog-title').textContent = title; $('#dialog-body').textContent = text; $('#app-dialog').showModal(); }
async function runTerminal(command) { if (!command.trim()) return; const output = $('#terminal-output'); if (command.trim() === 'clear') { output.innerHTML = 'DC/OS SAFE CONSOLE · type <b>help</b><br>────────────────────────────────'; return; } output.innerHTML += `<br><span class="terminal-prompt">dcos $ ${esc(command)}</span><br>`; try { const result = await api('/api/terminal', { method: 'POST', body: JSON.stringify({ command }) }); output.innerHTML += esc(result.output).replace(/\n/g, '<br>'); await refresh(); } catch (error) { output.innerHTML += `<span class="terminal-error">${esc(error.message)}</span>`; } output.scrollTop = output.scrollHeight; }
async function askAssistant(question) { const output = $('#assistant-output'); output.innerHTML += `<div class="assistant-question">${esc(question)}</div><div class="assistant-answer">Thinking about the simulated status…</div>`; output.scrollTop = output.scrollHeight; try { const result = await api('/api/assistant', { method: 'POST', body: JSON.stringify({ question }) }); $('.assistant-answer:last-child', output).textContent = result.answer; } catch (error) { $('.assistant-answer:last-child', output).textContent = error.message; $('.assistant-answer:last-child', output).classList.add('assistant-error'); } }

$('#access-form').addEventListener('submit', async (event) => { event.preventDefault(); const token = $('#access-token').value; try { const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Unlock failed.'); sessionStorage.setItem('dc_access_token', data.sessionToken); $('#access-token').value = ''; $('#access-gate').hidden = true; document.querySelectorAll('.locked-content').forEach((el) => el.classList.remove('locked-content')); await refresh(); await renderFiles(); } catch (e) { toast(e.message); } });
function showView(view) { document.querySelectorAll('.nav-link').forEach((a) => a.classList.toggle('active', a.dataset.view === view)); const targets = { files: $('.file-manager-panel'), terminal: $('.terminal-panel'), processes: $('.processes-panel'), overview: $('.page-heading'), assistant: $('#assistant-panel') }; const target = targets[view] || targets.overview; target?.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (view === 'files') $('#file-editor').focus({ preventScroll: true }); if (view === 'terminal') $('#terminal-command').focus({ preventScroll: true }); if (view === 'assistant') $('#assistant-question').focus({ preventScroll: true }); }

document.addEventListener('click', async (event) => { const nav = event.target.closest('[data-view]'); if (nav) { event.preventDefault(); showView(nav.dataset.view); return; } if (event.target.closest('.notice-close')) { $('.notice').remove(); return; } if (event.target.closest('[data-action="help"]')) { showDialog('About this simulator', 'Digital Computer OS simulates computer concepts. CPU, memory, processes, network, and virtual files are not real hardware or your Android filesystem. The virtual terminal cannot execute host commands.'); return; } const proc = event.target.closest('[data-process-action], [data-action="launch"]'); if (proc) { try { await api('/api/process', { method: 'POST', body: JSON.stringify({ id: proc.dataset.id, action: proc.dataset.processAction || 'launch' }) }); await refresh(); } catch (e) { toast(e.message); } } });
$('#terminal-form').addEventListener('submit', async (event) => { event.preventDefault(); const input = $('#terminal-command'); const command = input.value; input.value = ''; await runTerminal(command); });
$('#terminal-clear').addEventListener('click', () => runTerminal('clear'));
$('#new-virtual-file').addEventListener('click', () => { selectedFile = null; $('#editor-path').value = '/projects/new-note.txt'; $('#editor-path').disabled = false; $('#file-editor').value = ''; $('#file-editor').disabled = false; $('#save-virtual-file').disabled = false; $('#delete-virtual-file').disabled = true; $('#file-status').textContent = 'New virtual file · choose a /path and save'; $('#file-editor').focus(); });
$('#save-virtual-file').addEventListener('click', async () => { try { await api('/api/files', { method: 'PUT', body: JSON.stringify({ path: $('#editor-path').value, content: $('#file-editor').value }) }); selectedFile = $('#editor-path').value; $('#file-status').textContent = `Saved ${selectedFile}`; await renderFiles(); await refresh(); } catch (e) { $('#file-status').textContent = e.message; } });
$('#delete-virtual-file').addEventListener('click', async () => { if (!selectedFile || selectedFile === '/readme.txt' || !confirm(`Delete ${selectedFile}?`)) return; try { await api(`/api/files?path=${encodeURIComponent(selectedFile)}`, { method: 'DELETE' }); selectedFile = null; $('#editor-path').value = 'Select a virtual file'; $('#editor-path').disabled = true; $('#file-editor').value = ''; $('#file-editor').disabled = true; $('#save-virtual-file').disabled = true; $('#delete-virtual-file').disabled = true; $('#file-status').textContent = 'File deleted'; await renderFiles(); await refresh(); } catch (e) { toast(e.message); } });
$('#backup-export').addEventListener('click', async () => { try { const backup = await api('/api/backup'); const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })); const a = Object.assign(document.createElement('a'), { href: url, download: `digital-computer-os-backup-${new Date().toISOString().slice(0, 10)}.json` }); a.click(); URL.revokeObjectURL(url); toast('Workspace backup downloaded'); } catch (e) { toast(e.message); } });
$('#backup-import').addEventListener('change', async (event) => { const file = event.target.files?.[0]; if (!file) return; try { if (file.size > 2_000_000) throw new Error('Backup must be under 2 MB.'); if (!confirm('Restore this backup? It replaces the current virtual workspace.')) return; await api('/api/backup', { method: 'POST', body: JSON.stringify(JSON.parse(await file.text())) }); await refresh(); await renderFiles(); toast('Backup restored'); } catch (e) { toast(e.message); } finally { event.target.value = ''; } });
$('#assistant-form').addEventListener('submit', async (event) => { event.preventDefault(); const input = $('#assistant-question'); const question = input.value.trim(); if (!question) return; input.value = ''; await askAssistant(question); });
$('#logout-button').addEventListener('click', lockWorkspace);
$('#file-filter').addEventListener('input', renderFiles);
$('#process-filter').addEventListener('input', refresh);
$('#editor-path').addEventListener('input', () => { if ($('#file-editor').disabled) return; $('#file-status').textContent = 'Unsaved path or content'; });
document.addEventListener('keydown', (event) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); showView('terminal'); } if (event.key === 'Escape' && $('#app-dialog').open) $('#app-dialog').close(); });
if (sessionStorage.getItem('dc_access_token')) { refresh(); renderFiles(); } else unlock();
setInterval(refresh, 5000);
