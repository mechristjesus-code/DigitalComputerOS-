const $ = (s, root=document) => root.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state = { page:'overview', files:[], fileQuery:'', fileSort:'path', processQuery:'', processStatus:'all', appQuery:'', appCategory:'all', appFavorites:[], recentApps:[], workspaceLayout:'comfortable', windows:[], activeWindowId:null, selectedFile:null, fileContent:'', fileDirty:false, snapshots:[], snapshotPreview:null, backupPreview:null, recoveryText:'', recoveryReport:null, cache:{} };
const pageMeta = {
 overview:['Overview','One control surface for your local digital workspace.'],
 computer:['Computer','Inspect simulated resources separately from opt-in host diagnostics.'],
 processes:['Processes & apps','Manage only the simulator process catalog.'],
 files:['File manager','Edit text files inside the app-owned virtual workspace.'],
 terminal:['Safe terminal','Run predefined simulator commands only. No host shell.'],
 storage:['Storage & snapshots','Inspect virtual files, export backups, and manage verified local snapshots.'],
 recovery:['Recovery review','Inspect a read-only Recovery Manager report without changing local files.'],
 network:['Network','Inspect loopback and runtime diagnostics without changing device networking.'],
 services:['Services','Review the registered service catalog and dependency information.'],
 ai:['AI assistant','Ask read-only questions about the simulated computer.'],
 architecture:['Architecture','Explore implemented and planned system layers.'],
 security:['Security','Review authentication boundaries and data-protection controls.'],
 automation:['Automation','Review automation capability and current integration limits.'],
 updates:['Updates','Review the safe Termux upgrade workflow.'],
 settings:['Settings','Manage this browser session and view local configuration.']
};
function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>el.classList.remove('show'),2600);}
function token(){return sessionStorage.getItem('dc_access_token')||'';}
async function api(url, options={}){
 const response=await fetch(url,{...options,headers:{...(options.body?{'Content-Type':'application/json'}:{}),...(token()?{Authorization:'Bearer '+token()}:{}),...(options.headers||{})}});
 const data=await response.json().catch(()=>({}));
 if(response.status===401){sessionStorage.removeItem('dc_access_token');showLock();throw new Error(data.error||'Workspace locked.');}
 if(!response.ok)throw new Error(data.error||('Request failed ('+response.status+')'));
 return data;
}
function showLock(){document.body.classList.add('locked');$('#access-panel').hidden=false;$('#connection-state').textContent='LOCKED';}
function showUnlocked(){document.body.classList.remove('locked');$('#access-panel').hidden=true;$('#connection-state').textContent='CONNECTED · LOCAL';}
function setPage(page){
 if(!pageMeta[page])return;state.page=page;$('#page-heading').textContent=pageMeta[page][0];$('#page-subtitle').textContent=pageMeta[page][1];
 document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
 renderPage();
 if(page==='computer'||page==='network')loadDiagnostics().then(()=>{if(state.page===page)renderPage();}).catch(()=>{});
}
function cardMetric(label,value,sub,bar){return '<article class="metric"><div class="label">'+esc(label)+'</div><strong>'+esc(value)+'</strong><small>'+esc(sub)+'</small>'+(bar===undefined?'':'<div class="bar"><i style="width:'+Math.max(0,Math.min(100,Number(bar)||0))+'%"></i></div>')+'</article>';}
function panel(title,body){return '<section class="panel"><h2>'+title+'</h2>'+body+'</section>';}
function empty(text){return '<div class="empty">'+esc(text)+'</div>';}
function statusTag(text,kind=''){return '<span class="tag '+kind+'">'+esc(text)+'</span>';}
function renderDesktopShortcuts(){
 const pinned=state.appFavorites.map(id=>APP_CATALOG.find(app=>app.id===id)).filter(Boolean);
 const shortcuts=pinned.length?pinned.map(app=>'<button class="desktop-shortcut" data-open-app="'+app.id+'"><span class="app-icon small">'+app.icon+'</span><span>'+esc(app.name)+'</span></button>').join(''):empty('No pinned shortcuts yet. Pin an app in Processes & apps to place it here.');
 return panel('Desktop shortcuts','<div class="form-row workspace-layout-row"><label for="workspace-layout">Shortcut layout</label><select id="workspace-layout"><option value="comfortable" '+(state.workspaceLayout==='comfortable'?'selected':'')+'>Comfortable</option><option value="compact" '+(state.workspaceLayout==='compact'?'selected':'')+'>Compact</option></select><button class="button" data-go="processes">Manage pinned apps</button></div><div class="desktop-shortcut-grid '+(state.workspaceLayout==='compact'?'compact':'comfortable')+'">'+shortcuts+'</div><p class="muted">Shortcuts open internal simulator windows. Layout preference is saved in this browser only.</p>');
}
function renderOverview(){
 const s=state.cache.state||{},sys=s.system||{},res=state.cache.resources||{},services=state.cache.services||{};
 return '<div class="grid metrics">'+cardMetric('SIMULATED CPU',sys.cpu==null?'—':sys.cpu+'%','Virtual engine only',sys.cpu)+cardMetric('SIMULATED MEMORY',sys.memory==null?'—':sys.memory+'%','Virtual memory model',sys.memory)+cardMetric('RUNNING PROCESSES',(s.processes||[]).filter(p=>p.status==='running').length,'Simulator processes')+cardMetric('VIRTUAL FILES',sys.fileCount??'—','Workspace-only storage')+'</div>'+
 '<div class="grid two">'+panel('System status','<div class="list-row"><span>Application mode</span>'+statusTag(sys.mode||'unknown','warn')+'</div><div class="list-row"><span>Service registry</span>'+statusTag(services.status||'not loaded')+'</div><div class="list-row"><span>Architecture layers</span>'+esc((state.cache.architecture?.layers||[]).length||'—')+'</div><div class="list-row"><span>Snapshot retention</span>10 verified local snapshots</div><div class="actions"><button class="button primary" data-go="computer">Inspect computer</button><button class="button" data-go="storage">Open snapshots</button></div>')+
 panel('Quick launch','<div class="actions"><button class="button" data-process="studio" data-action="launch">Launch Project Studio</button><button class="button" data-process="notes" data-action="launch">Launch Notes</button><button class="button" data-go="files">File manager</button><button class="button" data-go="terminal">Safe terminal</button><button class="button" data-go="ai">AI assistant</button></div>')+'</div>'+
 renderDesktopShortcuts()+panel('System activity','<div class="list">'+(s.activity||[]).slice(0,8).map(a=>'<div class="list-row"><span>'+esc(a.text)+'</span><small class="muted">'+esc(a.time||'')+'</small></div>').join('')+'</div>');
}
function renderComputer(){
 const sys=state.cache.state?.system||{},r=state.cache.resources||{},h=state.cache.host;
 const cpu=r.cpu||{},mem=r.memory||{},disk=r.storage||{},hostText=h?JSON.stringify(h,null,2):'Not requested. Select “Load host diagnostics” to inspect bounded runtime facts.';
 return '<div class="grid metrics">'+cardMetric('SIMULATED CPU',sys.cpu==null?'—':sys.cpu+'%','Virtual engine only',sys.cpu)+cardMetric('SIMULATED MEMORY',sys.memory==null?'—':sys.memory+'%','Virtual memory model',sys.memory)+cardMetric('VIRTUAL STORAGE',sys.storageUsed??'—','Bytes in virtual workspace')+cardMetric('SIMULATOR UPTIME',sys.uptimeSeconds==null?'—':sys.uptimeSeconds+' sec','Application uptime')+'</div>'+
 '<div class="grid three">'+cardMetric('VIRTUAL CPU CORES',cpu.virtualCores??'—','Simulator model')+cardMetric('VIRTUAL MEMORY',mem.capacityMb==null?'—':mem.capacityMb+' MB',mem.availableMb==null?'Available: —':'Available: '+mem.availableMb+' MB')+cardMetric('VIRTUAL DISK',disk.capacityBytes==null?'—':(disk.capacityBytes/1073741824).toFixed(2)+' GB',disk.availableBytes==null?'Available: —':(disk.availableBytes/1073741824).toFixed(2)+' GB available')+'</div>'+
 '<div class="grid two">'+panel('Resource allocation','<p class="muted">'+esc(r.notice||'All figures are simulator estimates.')+'</p><pre class="terminal">'+esc(JSON.stringify(r,null,2))+'</pre>')+panel('Explicit host diagnostics','<p>Host information is not fetched automatically. When you select the button, the authenticated endpoint returns limited Node runtime facts and excludes identifiers, paths, environment variables, network addresses and process details.</p><div class="actions"><button class="button primary" id="load-host-diagnostics">Load host diagnostics</button></div><pre class="terminal">'+esc(hostText)+'</pre>')+'</div>';
}
function processRows(){
 const list=state.cache.state?.processes||[],q=state.processQuery.toLowerCase();
 return list.filter(p=>(state.processStatus==='all'||p.status===state.processStatus)&&(!q||[p.name,p.id,p.kind,p.status].join(' ').toLowerCase().includes(q))).map(p=>'<tr><td>'+esc(p.name)+'<br><small class="muted">'+esc(p.id)+'</small></td><td>'+esc(p.kind)+'</td><td>'+statusTag(p.status,p.status==='running'?'':'warn')+'</td><td>'+esc(p.cpu)+'%</td><td>'+esc(p.memory)+' MB</td><td>'+(p.kind==='system'?'<small class="muted">Protected</small>':p.status==='running'?'<div class="actions"><button class="button" data-process="'+esc(p.id)+'" data-action="restart">Restart</button><button class="button danger" data-process="'+esc(p.id)+'" data-action="stop">Stop</button></div>':'<button class="button" data-process="'+esc(p.id)+'" data-action="launch">Launch</button>')+'</td></tr>').join('');
}
const APP_CATALOG = [
 {id:'notes',name:'Notes Workspace',icon:'📝',category:'Productivity',summary:'A focused space for organizing notes and text-based ideas.',description:'Use the virtual file manager to create and edit notes stored inside this simulator workspace.'},
 {id:'studio',name:'Project Studio',icon:'🧩',category:'Development',summary:'A workspace entry point for project planning and files.',description:'Use virtual project files and the safe terminal to work with simulator-owned project materials.'},
 {id:'monitor',name:'Resource Monitor',icon:'📊',category:'System',summary:'Review simulated CPU, memory, storage and process activity.',description:'All values shown here are estimates generated by the simulator, not physical Android telemetry.'}
];
function appIsFavorite(id){return state.appFavorites.includes(id);}
function appCards(){
 const processes=state.cache.state?.processes||[],q=state.appQuery.toLowerCase();
 return APP_CATALOG.filter(app=>(state.appCategory==='all'||app.category===state.appCategory)&&(!q||[app.name,app.id,app.category,app.summary].join(' ').toLowerCase().includes(q))).map(app=>{
  const proc=processes.find(p=>p.id===app.id),running=proc?.status==='running';
  return '<article class="app-card"><div class="app-card-head"><span class="app-icon" aria-hidden="true">'+app.icon+'</span><button class="favorite-button '+(appIsFavorite(app.id)?'active':'')+'" data-favorite="'+app.id+'" aria-label="'+(appIsFavorite(app.id)?'Unpin ':'Pin ')+esc(app.name)+'">'+(appIsFavorite(app.id)?'★':'☆')+'</button></div><div class="app-category">'+esc(app.category)+'</div><h3>'+esc(app.name)+'</h3><p>'+esc(app.summary)+'</p><div class="app-card-foot">'+statusTag(running?'Running':'Stopped',running?'':'warn')+'<button class="button primary" data-open-app="'+app.id+'">'+(running?'Open':'Launch & open')+'</button></div></article>';
 }).join('')||empty('No apps match these filters.');
}
function appWindow(win){
 const app=APP_CATALOG.find(item=>item.id===win.id);if(!app)return '';
 const proc=(state.cache.state?.processes||[]).find(p=>p.id===app.id);
 let body='';
 if(app.id==='notes')body='<p>Keep text notes in the app-owned virtual workspace. Your notes are not read from the Android filesystem.</p><div class="actions"><button class="button primary" data-go="files">Open virtual file manager</button><button class="button" data-create-note>Start a sample note</button></div>';
 else if(app.id==='studio')body='<p>Plan projects using workspace files and approved simulator commands. This window does not run build tools or execute host commands.</p><div class="actions"><button class="button primary" data-go="files">Open project files</button><button class="button" data-go="terminal">Open safe terminal</button></div>';
 else body='<div class="grid three">'+cardMetric('SIMULATED CPU',(state.cache.state?.system?.cpu??'—')+'%','Virtual engine only')+cardMetric('SIMULATED MEMORY',(state.cache.state?.system?.memory??'—')+'%','Virtual memory model')+cardMetric('RUNNING PROCESSES',(state.cache.state?.processes||[]).filter(p=>p.status==='running').length,'Simulator process catalog')+'</div><div class="actions"><button class="button primary" data-go="computer">Full resource view</button></div>';
 const active=state.activeWindowId===win.id;
 return '<section class="app-window panel '+(win.maximized?'maximized':'')+(active?' active':'')+'" data-window-id="'+win.id+'" role="region" aria-label="'+esc(app.name)+' window" style="z-index:'+win.z+'"><div class="app-window-title" data-window-focus="'+win.id+'"><div><span class="app-icon small">'+app.icon+'</span><span><b>'+esc(app.name)+'</b><small>'+esc(app.category)+' · '+(proc?.status==='running'?'Running':'Stopped')+'</small></span></div><div class="window-controls"><button class="window-control" data-window-action="minimize" data-window-id="'+win.id+'" aria-label="Minimize '+esc(app.name)+'">−</button><button class="window-control" data-window-action="maximize" data-window-id="'+win.id+'" aria-label="'+(win.maximized?'Restore ':'Maximize ')+esc(app.name)+'">'+(win.maximized?'❐':'□')+'</button><button class="window-control close" data-window-action="close" data-window-id="'+win.id+'" aria-label="Close '+esc(app.name)+'">×</button></div></div><div class="app-window-body">'+body+'</div></section>';
}
function renderWindowManager(){
 const visible=state.windows.filter(win=>!win.minimized);
 const windows=visible.map((win,index)=>appWindow(win).replace('style="z-index:'+win.z+'"','style="z-index:'+win.z+';--window-offset:'+Math.min(index,4)+'"')).join('');
 const taskbar=state.windows.map(win=>{const app=APP_CATALOG.find(item=>item.id===win.id);return app?'<button class="taskbar-item '+(state.activeWindowId===win.id&&!win.minimized?'active':'')+'" data-window-action="restore" data-window-id="'+win.id+'">'+app.icon+' '+esc(app.name)+(win.minimized?' · minimized':'')+'</button>':'';}).join('');
 return '<section class="window-manager" aria-label="Simulator desktop window manager"><div class="window-stage">'+(windows||(state.windows.length?'<div class="window-stage-empty">All app windows are minimized. Restore one from the taskbar.</div>':'<div class="window-stage-empty">No open windows. Launch an app from Processes & apps or a desktop shortcut.</div>'))+'</div><div class="window-taskbar"><span class="taskbar-label">OPEN WINDOWS</span><div class="taskbar-items">'+(taskbar||'<span class="muted">No active apps</span>')+'</div></div></section>';
}
function renderProcesses(){
 const pinned=APP_CATALOG.filter(app=>appIsFavorite(app.id));
 const recent=state.recentApps.map(id=>APP_CATALOG.find(app=>app.id===id)).filter(Boolean);
 return panel('App launcher','<div class="notice">These are approved simulated applications. Opening a window changes only the simulator UI and process catalog; it never launches an Android app.</div><div class="form-row"><input id="app-search" placeholder="Search app name, category…" value="'+esc(state.appQuery)+'"><select id="app-category"><option value="all">All categories</option><option value="Productivity" '+(state.appCategory==='Productivity'?'selected':'')+'>Productivity</option><option value="Development" '+(state.appCategory==='Development'?'selected':'')+'>Development</option><option value="System" '+(state.appCategory==='System'?'selected':'')+'>System</option></select></div><div class="app-grid">'+appCards()+'</div>'+(pinned.length?'<h3 class="subheading">Pinned apps</h3><div class="chip-list">'+pinned.map(app=>'<button class="chip" data-open-app="'+app.id+'">'+app.icon+' '+esc(app.name)+'</button>').join('')+'</div>':'')+(recent.length?'<h3 class="subheading">Recently opened</h3><div class="chip-list">'+recent.map(app=>'<button class="chip" data-open-app="'+app.id+'">'+app.icon+' '+esc(app.name)+'</button>').join('')+'</div>':''))+panel('Process manager','<div class="notice">Controls affect only the simulated process catalog. They do not launch or stop Android applications.</div><div class="form-row"><input id="process-search" placeholder="Search app, ID, type…" value="'+esc(state.processQuery)+'"><select id="process-status"><option value="all" '+(state.processStatus==='all'?'selected':'')+'>All statuses</option><option value="running" '+(state.processStatus==='running'?'selected':'')+'>Running</option><option value="stopped" '+(state.processStatus==='stopped'?'selected':'')+'>Stopped</option></select><button class="button" id="clear-process-filters">Clear filters</button></div><p class="muted">'+processRows().length+' matching simulator processes</p><div class="table-wrap"><table><thead><tr><th>PROCESS</th><th>TYPE</th><th>STATUS</th><th>SIM CPU</th><th>SIM MEMORY</th><th>ACTIONS</th></tr></thead><tbody id="process-rows">'+processRows()+'</tbody></table></div><p>Only approved simulator applications can be launched. Core system processes remain protected.</p>');
}
function fileRows(){
 const q=state.fileQuery.toLowerCase(),items=state.files.filter(f=>[f.path,f.type||'',f.modifiedAt||''].join(' ').toLowerCase().includes(q));
 items.sort((a,b)=>state.fileSort==='size'?Number(b.size||0)-Number(a.size||0):state.fileSort==='modified'?String(b.modifiedAt||'').localeCompare(String(a.modifiedAt||'')):a.path.localeCompare(b.path));
 return items.map(f=>{const parts=f.path.split('/').filter(Boolean),folder=parts.length>1?'/'+parts.slice(0,-1).join('/')+'/':'/';return '<button class="file-choice '+(state.selectedFile===f.path?'active':'')+'" data-file="'+esc(f.path)+'"><b>'+esc(parts.at(-1)||f.path)+'</b><br><small class="muted">'+esc(folder)+' · '+esc(f.type||'text/plain')+' · '+esc(f.size)+' B</small></button>';}).join('')||empty('No matching virtual files.');
}
function renderFiles(){
 const selected=state.files.find(f=>f.path===state.selectedFile);
 return panel('Virtual workspace','<div class="form-row"><button class="button primary" id="new-file">＋ New text file</button><button class="button" id="reload-files">Refresh files</button></div><div class="form-row"><input id="file-search" placeholder="Search filename, folder, type…" value="'+esc(state.fileQuery)+'"><select id="file-sort"><option value="path" '+(state.fileSort==='path'?'selected':'')+'>Sort: Name</option><option value="size" '+(state.fileSort==='size'?'selected':'')+'>Sort: Largest first</option><option value="modified" '+(state.fileSort==='modified'?'selected':'')+'>Sort: Newest modified</option></select></div><p class="muted" id="file-count">'+state.files.filter(f=>[f.path,f.type||'',f.modifiedAt||''].join(' ').toLowerCase().includes(state.fileQuery.toLowerCase())).length+' of '+state.files.length+' files</p><div class="file-layout"><div class="file-list" id="file-list-items">'+fileRows()+'</div><div><div class="form-row"><input id="file-path" placeholder="/projects/new-note.md" value="'+esc(state.selectedFile||'')+'" '+(state.selectedFile?'readonly':'')+'><button class="button" id="read-file" '+(!state.selectedFile?'disabled':'')+'>Open</button></div><p class="muted">'+(selected?esc((selected.type||'text/plain')+' · '+selected.size+' bytes · modified '+(selected.modifiedAt||'unknown')):'New virtual text file')+'</p><textarea id="file-content" class="editor" placeholder="Select a file or create a new text file…">'+esc(state.fileContent)+'</textarea><div class="actions"><button class="button primary" id="save-file">Save</button><button class="button" id="rename-file" '+(!state.selectedFile||state.selectedFile==='/readme.txt'?'disabled':'')+'>Rename</button><button class="button danger" id="delete-file" '+(!state.selectedFile?'disabled':'')+'>Delete</button></div><p>Only app-owned virtual text files are accessible. Maximum 100 files and 32,000 bytes per file. The protected /readme.txt cannot be deleted or renamed.</p></div></div>');
}
function renderTerminal(){return panel('Safe simulator console','<div id="terminal-output" class="terminal">DC / OS SAFE CONSOLE · type help\nNo host shell is available.</div><form id="terminal-form" class="terminal-form"><input id="terminal-command" maxlength="160" placeholder="help, status, process list, files list" autocomplete="off"><button class="button primary">Run</button></form><p>Allowed commands: help, status, process list, process start ID, process stop ID, files list, clear.</p>');}
function renderStorage(){
 const snaps=state.snapshots;
 return '<div class="grid two">'+panel('Virtual storage','<div class="metric"><div class="label">VIRTUAL FILE COUNT</div><strong>'+esc(state.cache.state?.system?.fileCount??'—')+'</strong><small>Workspace JSON store, not phone storage</small></div><div class="actions"><button class="button" data-go="files">Browse files</button><button class="button primary" id="export-backup">Export workspace backup</button><label class="button">Preview backup import<input id="backup-file" type="file" accept=".json,application/json" hidden></label></div><div id="backup-preview"></div>')+panel('Verified snapshots','<div class="actions"><button class="button primary" id="create-snapshot">＋ Create snapshot</button><button class="button" id="refresh-snapshots">Refresh list</button></div><div id="snapshot-list">'+(snaps.length?snaps.map(s=>'<article class="snapshot-card"><b>'+esc(s.id)+'</b><p class="muted">'+esc(s.createdAt||'Unknown timestamp')+' · '+esc(s.bytes)+' bytes</p><code>SHA-256 '+esc(s.sha256||'Unavailable')+'</code><p>'+statusTag(s.integrityValid?'Integrity valid':'Integrity invalid',s.integrityValid?'':'bad')+'</p><div class="actions"><button class="button" data-preview-snapshot="'+esc(s.id)+'" '+(!s.integrityValid?'disabled':'')+'>Preview</button></div></article>').join(''):empty('No snapshots recorded yet.'))+'</div><div id="snapshot-preview"></div>')+'</div>';
}
function renderNetwork(){
 const d=state.cache.diagnostics||{},h=state.cache.host||{};
 return '<div class="grid two">'+panel('Runtime / listener diagnostics','<pre class="terminal">'+esc(JSON.stringify(d,null,2))+'</pre>')+panel('Opt-in host information','<p>Host diagnostics are fetched only after you explicitly request them.</p><div class="actions"><button class="button primary" id="load-host-diagnostics">Load host diagnostics</button></div><pre class="terminal">'+esc(h?JSON.stringify(h,null,2):'Not requested.')+'</pre>')+'</div><div class="notice">This panel reports local runtime diagnostics only. It does not scan Wi-Fi, change network settings, open ports, or expose the phone to the internet.</div>';
}
function renderServices(){
 const s=state.cache.services||{};
 return panel('Service registry','<p>Descriptive service metadata and dependency relationships. This is not a host daemon manager.</p><div class="list">'+(s.services||[]).map(x=>'<div class="list-row"><span><b>'+esc(x.name||x.id)+'</b><br><small class="muted">'+esc(x.detail||x.description||x.id)+'</small><br><small class="muted">Dependencies: '+esc((x.dependencies||[]).join(', ')||'none')+'</small></span>'+statusTag(x.status||x.state||'registered')+'</div>').join('')+'</div><pre class="terminal">'+esc(JSON.stringify({status:s.status,summary:s.summary},null,2))+'</pre>');
}
function renderAI(){return panel('Read-only AI assistant','<p>Ask about the simulator status. The assistant has no shell, filesystem, process, network or restore tools. Provider credentials remain server-side and are never sent to the browser.</p><form id="ai-form" class="form-row"><input id="ai-question" maxlength="500" placeholder="Explain the current simulated memory usage"><button class="button primary">Ask</button></form><div id="ai-answer" class="terminal">Assistant responses appear here. If no provider is configured, the server reports that honestly.</div>');}
function renderArchitecture(){
 const data=state.cache.architecture||{},layers=data.layers||[];
 return panel('System architecture','<p>Each component is identified as implemented or planned. Planned components are not represented as working features.</p><div class="grid two">'+layers.map(l=>'<article class="snapshot-card"><h3>'+esc(l.name||l.id)+'</h3><p>'+esc(l.description||'')+'</p>'+(l.components||[]).map(c=>'<div class="list-row"><span><b>'+esc(c.name||c.id)+'</b><br><small class="muted">'+esc(c.implementation||'')+'</small></span>'+statusTag(c.status||'unspecified',c.status==='available'?'':'warn')+'</div>').join('')+'</article>').join('')+'</div><pre class="terminal">'+esc(JSON.stringify(data.summary||{},null,2))+'</pre>');
}
function renderSecurity(){return '<div class="grid two">'+panel('Active session','<div class="list-row"><span>Authentication</span>'+statusTag(token()?'Session token present':'Locked',token()?'':'warn')+'</div><div class="list-row"><span>Token storage</span>Browser sessionStorage</div><div class="list-row"><span>Session lifetime</span>12 hours (server policy)</div><div class="actions"><button class="button danger" data-action="lock">Lock this workspace</button></div>')+panel('Protection boundaries','<ul class="muted"><li>API routes require an authenticated session.</li><li>Default listener is 127.0.0.1.</li><li>Terminal commands are allowlisted; no host shell.</li><li>File manager is virtual workspace only.</li><li>Snapshots are local and digest-verified; SHA-256 is integrity detection, not a digital signature.</li><li>No secret values are displayed in this panel.</li></ul>')+'</div>';}
function renderAutomation(){return panel('Automation capability','<div class="notice">No local automation scheduler API is exposed by this release.</div><p>Workflow scheduling, background jobs, event triggers, run history and task permissions are planned integration work. The GitHub Master Project Monitor is a separate ChatGPT automation and is not controlled from this local app.</p>'+statusTag('PLANNED','warn'));}
function renderUpdates(){return panel('Safe updates','<p>The repository includes a staged Termux updater that requires a clean working tree, creates a Git bundle and simulator-state backup, fast-forwards only, and runs the full validation gate.</p><pre class="terminal">npm run diagnose\nnpm run check:all\nnpm run upgrade:termux</pre><p>Review the updater before running it. This browser page cannot fetch, install, commit, push, or change GitHub branches.</p>'+statusTag('Manual owner approval required','warn'));}
function renderSettings(){return panel('Browser & local settings','<div class="list-row"><span>Interface version</span>Control Center v1.0 preview</div><div class="list-row"><span>API origin</span>'+esc(location.origin)+'</div><div class="list-row"><span>Session state</span>'+statusTag(token()?'Unlocked':'Locked',token()?'':'warn')+'</div><div class="actions"><button class="button" id="refresh-all">Refresh all data</button><button class="button danger" data-action="lock">Lock session</button></div><p>Theme and device-level Android settings are not modified by this application.</p>');}

function renderRecovery(){
 const report=state.recoveryReport;
 const input='<div class="form-row"><label for="recovery-file">Choose a Recovery Manager JSON report</label><input id="recovery-file" type="file" accept="application/json,.json"></div><label for="recovery-json">Or paste report JSON</label><textarea id="recovery-json" rows="10" spellcheck="false" placeholder="Paste the complete Recovery Manager report JSON here">'+esc(state.recoveryText)+'</textarea><div class="actions"><button class="button primary" id="load-recovery-report">Review report</button><button class="button secondary" id="clear-recovery-report">Clear</button></div><p class="muted">The selected file is read in this browser only. It is not uploaded, saved to the virtual workspace, or sent to an API.</p>';
 if(!report)return panel('Read-only recovery report viewer',input+'<div class="notice">No report loaded. Generate one with <code>node scripts/recovery-manager.mjs BACKUP.json CURRENT-STATE.json --root .</code>, then open its JSON output here.</div>');
 const audit=report.audit||{},totals=audit.totals||{},preview=report.preview||{},summary=preview.summary||{},staging=report.staging||{},auth=report.authorization||{};
 const metric='<div class="grid metrics">'+cardMetric('AUDIT STATUS',audit.status||report.status||'UNKNOWN','Read-only integrity review')+cardMetric('PASS',totals.pass??0,'Integrity checks')+cardMetric('WARN',totals.warn??0,'Integrity checks')+cardMetric('FAIL',totals.fail??0,'Integrity checks')+'</div>';
 const checks=(audit.checks||[]).map(c=>'<div class="list-row"><span><b>'+esc(c.id)+'</b><br><small class="muted">'+esc(c.detail)+'</small></span>'+statusTag(c.status,c.status==='FAIL'?'danger':c.status==='WARN'?'warn':'')+'</div>').join('')||empty('No audit checks in report.');
 const changes='<div class="grid three">'+cardMetric('NEW FILES',summary.newFiles??0,'Preview only')+cardMetric('REPLACEMENTS',summary.replacements??0,'Preview only')+cardMetric('UNCHANGED',summary.unchanged??0,'Preview only')+'</div>';
 const groups=preview.changes||{};
 const paths=(label,items)=>'<h3>'+esc(label)+' ('+(items||[]).length+')</h3><ul class="muted">'+(items||[]).map(p=>'<li><code>'+esc(p)+'</code></li>').join('')+'</ul>';
 const entries=(staging.entries||[]).map(e=>'<div class="list-row"><span><b>'+esc(e.virtualPath)+'</b><br><small class="muted">'+esc(e.bytes)+' bytes · SHA-256 '+esc(e.sha256)+'</small></span>'+statusTag(e.action)+'</div>').join('')||empty('No staging entries.');
 const guard='<div class="notice"><b>Authorization boundary:</b> owner approval required: '+String(auth.ownerApprovalRequired!==false)+'. Staging allowed: '+String(auth.stagingAllowed===true)+'. Restore allowed: '+String(auth.restoreAllowed===true)+'. Live-state mutation allowed: '+String(auth.liveStateMutationAllowed===true)+'. This viewer cannot stage or restore files.</div>';
 return panel('Read-only recovery report',input)+metric+guard+panel('Integrity checks',checks)+panel('Restore preview · no changes performed',changes+paths('New files',groups.newFiles)+paths('Replacements',groups.replacements)+paths('Unchanged files',groups.unchanged)+paths('Files not in backup',groups.filesNotInBackup))+panel('Recovery staging manifest · plan only','<div class="list-row"><span>Mode</span>'+esc(staging.mode||'unknown')+'</div><div class="list-row"><span>Files / bytes</span>'+esc(staging.source?.fileCount??0)+' / '+esc(staging.source?.totalBytes??0)+'</div>'+entries+'<p class="muted">Manifest digests are review data. No files were copied or overwritten.</p>');
}

function renderPage(){
 const render={overview:renderOverview,computer:renderComputer,processes:renderProcesses,files:renderFiles,terminal:renderTerminal,storage:renderStorage,recovery:renderRecovery,network:renderNetwork,services:renderServices,ai:renderAI,architecture:renderArchitecture,security:renderSecurity,automation:renderAutomation,updates:renderUpdates,settings:renderSettings};
 $('#page-content').innerHTML=render[state.page]()+renderWindowManager();
}
async function loadDiagnostics(){try{state.cache.diagnostics=await api('/api/diagnostics');}catch(e){state.cache.diagnostics={error:e.message};}}
async function loadHostDiagnostics(){try{state.cache.host=await api('/api/host/diagnostics');renderPage();toast('Host diagnostics loaded on request');}catch(e){state.cache.host={error:e.message};renderPage();toast(e.message);}}
async function loadCore(){
 const tasks=[['state','/api/state'],['resources','/api/resources'],['services','/api/services'],['architecture','/api/architecture']];
 await Promise.all(tasks.map(async([key,url])=>{try{state.cache[key]=await api(url);}catch(e){state.cache[key]={error:e.message};}}));
 if(state.page==='computer'||state.page==='network')await loadDiagnostics();
 try{const d=await api('/api/snapshots');state.snapshots=d.snapshots||[];}catch{}
 try{const d=await api('/api/files');state.files=d.files||[];}catch{}
 renderPage();
}
async function refreshPage(){if(!token()){showLock();return;}showUnlocked();await loadCore();$('#connection-state').textContent='CONNECTED · LOCAL';}
async function unlockSubmit(event){event.preventDefault();const value=$('#device-token').value;try{const result=await api('/api/auth/login',{method:'POST',body:JSON.stringify({token:value})});sessionStorage.setItem('dc_access_token',result.sessionToken);$('#device-token').value='';showUnlocked();toast('Workspace unlocked');await refreshPage();}catch(e){toast(e.message);}}
async function processAction(id,action){if(!confirm((action==='launch'?'Launch ':'Apply '+action+' to ')+id+' in the simulator?'))return;try{await api('/api/process',{method:'POST',body:JSON.stringify({id,action})});toast('Simulator process updated');await refreshPage();}catch(e){toast(e.message);}}
function persistAppPrefs(){try{localStorage.setItem('dc_app_favorites',JSON.stringify(state.appFavorites));localStorage.setItem('dc_recent_apps',JSON.stringify(state.recentApps));}catch{}}
function toggleFavorite(id){if(!APP_CATALOG.some(app=>app.id===id))return;state.appFavorites=appIsFavorite(id)?state.appFavorites.filter(item=>item!==id):[...state.appFavorites,id];persistAppPrefs();renderPage();}
function focusWindow(id){
 const win=state.windows.find(item=>item.id===id);if(!win)return;
 win.minimized=false;state.activeWindowId=id;
 state.windows.forEach(item=>{if(item.id===id)item.z=Math.max(1,...state.windows.map(w=>w.z||1))+1;});
 renderPage();
}
function handleWindowAction(id,action){
 const win=state.windows.find(item=>item.id===id);if(!win)return;
 if(action==='close'){state.windows=state.windows.filter(item=>item.id!==id);if(state.activeWindowId===id)state.activeWindowId=state.windows.filter(item=>!item.minimized).at(-1)?.id||null;}
 else if(action==='minimize'){win.minimized=true;if(state.activeWindowId===id)state.activeWindowId=state.windows.filter(item=>!item.minimized).at(-1)?.id||null;}
 else if(action==='maximize'){win.maximized=!win.maximized;win.minimized=false;state.activeWindowId=id;win.z=Math.max(1,...state.windows.map(item=>item.z||1))+1;}
 else if(action==='restore'){win.minimized=false;state.activeWindowId=id;win.z=Math.max(1,...state.windows.map(item=>item.z||1))+1;}
 renderPage();
}
async function launchAppWindow(id){
 if(!APP_CATALOG.some(app=>app.id===id)){toast('App is not in the approved catalog');return;}
 try{
  const proc=(state.cache.state?.processes||[]).find(p=>p.id===id);
  if(proc?.status!=='running')await api('/api/process',{method:'POST',body:JSON.stringify({id,action:'launch'})});
  let win=state.windows.find(item=>item.id===id);
  if(!win){win={id,minimized:false,maximized:false,z:state.windows.reduce((n,item)=>Math.max(n,item.z||1),0)+1};state.windows.push(win);}
  win.minimized=false;state.activeWindowId=id;win.z=Math.max(1,...state.windows.map(item=>item.z||1))+1;
  state.recentApps=[id,...state.recentApps.filter(item=>item!==id)].slice(0,5);persistAppPrefs();
  await loadCore();toast('Opened '+APP_CATALOG.find(app=>app.id===id).name+' in simulator');
 }catch(e){toast(e.message);}
}
async function refreshFiles(){const d=await api('/api/files');state.files=d.files||[];renderPage();}
async function selectFile(path){if(state.fileDirty&&!confirm('Discard unsaved edits before opening another file?'))return;try{const d=await api('/api/files/read',{method:'POST',body:JSON.stringify({path})});state.selectedFile=d.path;state.fileContent=d.content;state.fileDirty=false;renderPage();}catch(e){toast(e.message);}}
async function saveFile(){const path=$('#file-path').value.trim(),content=$('#file-content').value;if(!path){toast('Enter an absolute virtual path');return;}try{await api('/api/files',{method:'PUT',body:JSON.stringify({path,content})});state.selectedFile=path;state.fileContent=content;state.fileDirty=false;await refreshFiles();toast('Virtual file saved');}catch(e){toast(e.message);}}
async function deleteFile(){const path=state.selectedFile;if(!path||!confirm('Delete virtual file '+path+'? This cannot be undone without a backup.'))return;try{await api('/api/files?path='+encodeURIComponent(path),{method:'DELETE'});state.selectedFile=null;state.fileContent='';state.fileDirty=false;await refreshFiles();toast('Virtual file deleted');}catch(e){toast(e.message);}}
async function renameFile(){const from=state.selectedFile;if(!from)return;const to=prompt('Enter the new absolute virtual path:',from);if(to===null||to.trim()===from)return;if(!to.trim().startsWith('/')){toast('Use an absolute virtual path.');return;}if(state.fileDirty&&!confirm('Discard unsaved editor changes and rename the last saved file?'))return;try{await api('/api/files/rename',{method:'POST',body:JSON.stringify({from,to:to.trim()})});state.selectedFile=to.trim();state.fileDirty=false;await selectFile(to.trim());await refreshFiles();toast('Virtual file renamed');}catch(e){toast(e.message);}}
async function runTerminal(event){event.preventDefault();const input=$('#terminal-command').value.trim();if(!input)return;const out=$('#terminal-output');try{const d=await api('/api/terminal',{method:'POST',body:JSON.stringify({command:input})});out.textContent+='\n$ '+input+'\n'+(d.output||'');}catch(e){out.textContent+='\n$ '+input+'\nERROR: '+e.message;}out.scrollTop=out.scrollHeight;$('#terminal-command').value='';}
async function exportBackup(){try{const data=await api('/api/backup');const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='dcos-workspace-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();URL.revokeObjectURL(a.href);toast('Workspace backup exported');}catch(e){toast(e.message);}}
async function createSnapshot(){try{await api('/api/snapshots',{method:'POST'});await refreshPage();toast('Verified local snapshot created');}catch(e){toast(e.message);}}
async function previewSnapshot(id){try{const p=await api('/api/snapshots/preview',{method:'POST',body:JSON.stringify({id})});state.snapshotPreview=p;const root=$('#snapshot-preview');root.innerHTML='<article class="snapshot-card"><b>Preview: '+esc(p.id)+'</b><p>Integrity: '+(p.integrityValid?'VALID':'INVALID')+'</p><code>'+esc(p.sha256)+'</code><pre class="terminal">'+esc(JSON.stringify(p.preview,null,2))+'</pre><button class="button danger" id="restore-snapshot" '+(!p.integrityValid?'disabled':'')+'>Restore this snapshot</button></article>';$('#restore-snapshot')?.addEventListener('click',async()=>{if(!confirm('Restore this snapshot? A pre-restore safety snapshot will be created first.'))return;try{await api('/api/snapshots/restore',{method:'POST',body:JSON.stringify({id:p.id,confirmRestore:true,confirmDigest:p.sha256})});toast('Snapshot restored; safety snapshot created');state.snapshotPreview=null;await refreshPage();}catch(e){toast(e.message);}});}catch(e){toast(e.message);}}
async function importBackupPreview(file){try{const data=JSON.parse(await file.text());const p=await api('/api/backup/preview',{method:'POST',body:JSON.stringify(data)});state.backupPreview=data;$('#backup-preview').innerHTML='<div class="snapshot-card"><b>Backup preview</b><pre class="terminal">'+esc(JSON.stringify(p,null,2))+'</pre><button id="import-backup-confirm" class="button danger">Confirm restore backup</button></div>';$('#import-backup-confirm').addEventListener('click',async()=>{if(!confirm('Import this backup into the virtual workspace? Existing workspace state will be replaced.'))return;try{await api('/api/backup',{method:'POST',body:JSON.stringify(state.backupPreview)});toast('Backup imported');state.backupPreview=null;await refreshPage();}catch(e){toast(e.message);}});}catch(e){toast('Backup preview failed: '+e.message);}}
async function askAI(event){event.preventDefault();const q=$('#ai-question').value.trim();if(q.length<2)return;$('#ai-answer').textContent='Thinking…';try{const d=await api('/api/assistant',{method:'POST',body:JSON.stringify({question:q})});$('#ai-answer').textContent=d.answer||'No answer returned.';}catch(e){$('#ai-answer').textContent=e.message;}}
document.addEventListener('click',async event=>{
 const windowAction=event.target.closest('[data-window-action]');if(windowAction){handleWindowAction(windowAction.dataset.windowId,windowAction.dataset.windowAction);return;}
 const windowFocus=event.target.closest('[data-window-focus]');if(windowFocus){focusWindow(windowFocus.dataset.windowFocus);return;}
 const windowSurface=event.target.closest('[data-window-id]');if(windowSurface&&state.activeWindowId!==windowSurface.dataset.windowId){state.activeWindowId=windowSurface.dataset.windowId;}
 const openApp=event.target.closest('[data-open-app]');if(openApp){launchAppWindow(openApp.dataset.openApp);return;}
 const favorite=event.target.closest('[data-favorite]');if(favorite){toggleFavorite(favorite.dataset.favorite);return;}
 const nav=event.target.closest('[data-page]');if(nav){setPage(nav.dataset.page);return;}
 const file=event.target.closest('[data-file]');if(file){selectFile(file.dataset.file);return;}
 const go=event.target.closest('[data-go]');if(go){setPage(go.dataset.go);return;}
 const proc=event.target.closest('[data-process]');if(proc){processAction(proc.dataset.process,proc.dataset.action);return;}
 const preview=event.target.closest('[data-preview-snapshot]');if(preview){previewSnapshot(preview.dataset.previewSnapshot);return;}
 const action=event.target.closest('[data-action]');if(action?.dataset.action==='lock'){sessionStorage.removeItem('dc_access_token');showLock();toast('Workspace locked');}
});
document.addEventListener('submit',event=>{if(event.target.id==='terminal-form')runTerminal(event);if(event.target.id==='ai-form')askAI(event);});
document.addEventListener('click',event=>{
 if(event.target.id==='new-file'){if(state.fileDirty&&!confirm('Discard unsaved edits and start a new file?'))return;state.selectedFile=null;state.fileContent='';state.fileDirty=false;renderPage();$('#file-path').focus();}
 if(event.target.id==='reload-files')refreshFiles().catch(e=>toast(e.message));
 if(event.target.id==='clear-process-filters'){state.processQuery='';state.processStatus='all';renderPage();}
 
 if(event.target.closest('[data-create-note]')){setPage('files');if(!state.fileDirty){state.selectedFile=null;state.fileContent='';renderPage();$('#file-path')?.focus();}}

 if(event.target.id==='read-file')selectFile($('#file-path').value.trim());
 if(event.target.id==='save-file')saveFile();
 if(event.target.id==='delete-file')deleteFile();
 if(event.target.id==='rename-file')renameFile();
 if(event.target.id==='load-host-diagnostics')loadHostDiagnostics();
 if(event.target.id==='load-recovery-report'){try{const report=JSON.parse($('#recovery-json').value);if(!report||report.managerVersion!==1||!report.audit||!report.preview||!report.staging||!report.authorization)throw new Error('Expected a complete Recovery Manager v1 report.');state.recoveryText=$('#recovery-json').value;state.recoveryReport=report;renderPage();toast('Read-only report loaded locally');}catch(e){toast('Recovery report not loaded: '+e.message);}}
 if(event.target.id==='clear-recovery-report'){state.recoveryText='';state.recoveryReport=null;renderPage();}
 if(event.target.id==='create-snapshot')createSnapshot();
 if(event.target.id==='refresh-snapshots')refreshPage();
 if(event.target.id==='export-backup')exportBackup();
 if(event.target.id==='refresh-all'||event.target.id==='refresh')refreshPage().catch(e=>toast(e.message));
});
document.addEventListener('input',event=>{
 if(event.target.id==='file-content')state.fileDirty=true;
 if(event.target.id==='file-search'){state.fileQuery=event.target.value;$('#file-list-items').innerHTML=fileRows();$('#file-count').textContent=state.files.filter(f=>[f.path,f.type||'',f.modifiedAt||''].join(' ').toLowerCase().includes(state.fileQuery.toLowerCase())).length+' of '+state.files.length+' files';}
 if(event.target.id==='process-search'){state.processQuery=event.target.value;$('#process-rows').innerHTML=processRows();}
 if(event.target.id==='app-search'){state.appQuery=event.target.value;const grid=$('.app-grid');if(grid)grid.innerHTML=appCards();}
});
document.addEventListener('change',event=>{
 if(event.target.id==='file-content')state.fileDirty=true;
 if(event.target.id==='backup-file'&&event.target.files?.[0])importBackupPreview(event.target.files[0]);
 if(event.target.id==='recovery-file'&&event.target.files?.[0])event.target.files[0].text().then(value=>{state.recoveryText=value;state.recoveryReport=null;renderPage();}).catch(e=>toast('Unable to read report: '+e.message));
 if(event.target.id==='file-sort'){state.fileSort=event.target.value;$('#file-list-items').innerHTML=fileRows();}
 if(event.target.id==='process-status'){state.processStatus=event.target.value;$('#process-rows').innerHTML=processRows();}
 if(event.target.id==='app-category'){state.appCategory=event.target.value;const grid=$('.app-grid');if(grid)grid.innerHTML=appCards();}
 if(event.target.id==='workspace-layout'){state.workspaceLayout=event.target.value==='compact'?'compact':'comfortable';try{localStorage.setItem('dc_workspace_layout',state.workspaceLayout);}catch{}renderPage();}
  
});
$('#refresh').addEventListener('click',()=>refreshPage().catch(e=>toast(e.message)));
$('#lock').addEventListener('click',()=>{sessionStorage.removeItem('dc_access_token');showLock();toast('Workspace locked');});
$('#unlock-form').addEventListener('submit',unlockSubmit);
 
try{state.appFavorites=JSON.parse(localStorage.getItem('dc_app_favorites')||'[]').filter(id=>APP_CATALOG.some(app=>app.id===id));state.recentApps=JSON.parse(localStorage.getItem('dc_recent_apps')||'[]').filter(id=>APP_CATALOG.some(app=>app.id===id)).slice(0,5);state.workspaceLayout=localStorage.getItem('dc_workspace_layout')==='compact'?'compact':'comfortable';}catch{state.appFavorites=[];state.recentApps=[];}
if(token()){showUnlocked();refreshPage().catch(e=>toast(e.message));}else showLock();
setPage('overview');
