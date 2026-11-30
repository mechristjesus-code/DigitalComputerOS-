const $=(s)=>document.querySelector(s);
const messages=$('#messages'),form=$('#chat-form'),question=$('#question'),mic=$('#mic'),voiceStatus=$('#voice-status');
const avatar=$('#companion-avatar'),avatarStatus=$('#avatar-status');
const stateLabels={idle:'IDLE · READY',listening:'LISTENING',thinking:'THINKING',speaking:'SPEAKING',error:'ATTENTION NEEDED'};
function setCompanionState(state){const safeState=Object.hasOwn(stateLabels,state)?state:'idle';avatar.setAttribute('data-state',safeState);avatarStatus.textContent=stateLabels[safeState]}
function addBubble(text,kind){const el=document.createElement('div');el.className='bubble '+kind;el.textContent=text;messages.append(el);messages.scrollTop=messages.scrollHeight;return el}
function token(){return sessionStorage.getItem('dc_access_token')}
function setVoiceStatus(message,listening=false,state='idle'){voiceStatus.textContent=message;mic.setAttribute('aria-pressed',String(listening));setCompanionState(state)}
async function ask(text){if(!token()){addBubble('Unlock the main Digital Computer OS workspace first, then return here.','assistant');setCompanionState('idle');return}
 const pending=addBubble('Thinking…','assistant');setCompanionState('thinking');
 try{const r=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token()},body:JSON.stringify({question:text})});const data=await r.json().catch(()=>({}));if(r.status===401){sessionStorage.removeItem('dc_access_token');throw new Error('Session expired. Unlock the main workspace again.')}if(!r.ok)throw new Error(data.error||'Assistant unavailable.');pending.textContent=data.answer||'No answer returned.';
  if($('#speak').checked&&'speechSynthesis'in window&&typeof window.SpeechSynthesisUtterance==='function'){window.speechSynthesis.cancel();const utterance=new window.SpeechSynthesisUtterance(pending.textContent);utterance.onend=()=>setCompanionState('idle');utterance.onerror=()=>setCompanionState('idle');setCompanionState('speaking');window.speechSynthesis.speak(utterance)}else setCompanionState('idle')}
 catch(e){pending.textContent=e.message;setCompanionState('error')}}
form.addEventListener('submit',async e=>{e.preventDefault();const text=question.value.trim();if(text.length<2)return;addBubble(text,'user');question.value='';await ask(text)});
$('#clear').addEventListener('click',()=>{messages.replaceChildren();window.speechSynthesis?.cancel?.();setCompanionState('idle')});
let recognition;
mic.addEventListener('click',()=>{
 const API=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!API){setVoiceStatus('Speech recognition is not supported here. You can still type.',false,'error');return}
 if(recognition){try{recognition.stop();setVoiceStatus('Stopping voice input…',true,'listening')}catch{recognition=null;setVoiceStatus('Voice input stopped. You can continue typing.')}return}
 try{
  const active=new API();recognition=active;active.lang=navigator.language||'en-US';active.interimResults=false;
  active.onresult=e=>{const transcript=e.results?.[0]?.[0]?.transcript;if(typeof transcript==='string'&&transcript.trim()){question.value=transcript.trim();question.focus()}};
  active.onerror=e=>{const reason=e.error==='not-allowed'||e.error==='service-not-allowed'?'Microphone permission was denied. Check browser permissions, or type your message.':e.error==='no-speech'?'No speech detected. Try again or type your message.':'Voice input is unavailable. You can still type.';setVoiceStatus(reason,false,'error')};
  active.onend=()=>{if(recognition===active)recognition=null;setVoiceStatus('Voice input ready.')};
  setVoiceStatus('Listening…',true,'listening');active.start();
 }catch{recognition=null;setVoiceStatus('Could not start the microphone. Check browser support and permissions, or type your message.',false,'error')}
});

function contextRow(label,value){const row=document.createElement('p');row.className='context-row';const key=document.createElement('span');key.textContent=label;const val=document.createElement('span');val.textContent=String(value);row.append(key,val);return row}
function renderContext(target,source,entries,refreshedAt){target.replaceChildren();const sourceLabel=document.createElement('div');sourceLabel.className='context-source';sourceLabel.textContent=source;target.append(sourceLabel);for(const [label,value] of entries)target.append(contextRow(label,value));const time=document.createElement('p');time.className='context-notice';time.textContent='Refreshed: '+refreshedAt;target.append(time)}
async function loadContext(kind){
 const notice=$('#context-notice'),target=kind==='simulated'?$('#simulated-context'):$('#host-context');
 const button=kind==='simulated'?$('#refresh-simulated-context'):$('#refresh-host-context');
 if(!token()){notice.textContent='Workspace locked. Unlock the main Digital Computer OS workspace first.';return}
 button.disabled=true;notice.textContent=kind==='simulated'?'Loading simulator data…':'Requesting host diagnostics…';
 try{
  const endpoint=kind==='simulated'?'/api/resources':'/api/host/diagnostics';
  const response=await fetch(endpoint,{headers:{Authorization:'Bearer '+token()}});
  const data=await response.json().catch(()=>({}));
  if(response.status===401){sessionStorage.removeItem('dc_access_token');throw new Error('Session expired. Unlock the main workspace again.')}
  if(!response.ok)throw new Error(data.error||'Context source unavailable.');
  const refreshedAt=new Date().toLocaleString();
  if(kind==='simulated'){
   if(data.mode!=='simulated')throw new Error('Simulator source returned an unexpected data mode.');
   const entries=[['CPU load',data.cpu?.utilizationPercent+'%'],['Memory load',data.memory?.utilizationPercent+'%'],['Virtual storage used',data.storage?.usedBytes+' bytes'],['Virtual files',data.storage?.virtualFileCount],['Running processes',data.processes?.running]];
   renderContext(target,'SIMULATED VIRTUAL COMPUTER · /api/resources',entries,refreshedAt);
  }else{
   if(data.mode!=='host')throw new Error('Host source returned an unexpected data mode.');
   const entries=[['Platform',data.runtime?.platform],['Architecture',data.runtime?.architecture],['Node.js',data.runtime?.nodeVersion],['Logical CPU cores',data.cpu?.logicalCores],['Host memory used',data.memory?.utilizationPercent+'%'],['Host uptime',data.uptimeSeconds+' seconds']];
   renderContext(target,'LIVE HOST RUNTIME · AUTHENTICATED /api/host/diagnostics',entries,refreshedAt);
  }
  notice.textContent=kind==='simulated'?'Simulator context refreshed. These figures describe the virtual machine, not Android hardware.':'Host diagnostics refreshed on request. The response excludes device identifiers, paths, environment variables, network addresses, and process details.';
 }catch(error){target.replaceChildren();const message=document.createElement('p');message.textContent='Unavailable: '+error.message;target.append(message);notice.textContent=kind==='simulated'?'Simulator context is unavailable or stale. Retry when the workspace is unlocked.':'Host diagnostics are unavailable or stale. No fallback data is being shown.'}
 finally{button.disabled=false}
}
$('#refresh-simulated-context').addEventListener('click',()=>loadContext('simulated'));
$('#refresh-host-context').addEventListener('click',()=>loadContext('host'));
