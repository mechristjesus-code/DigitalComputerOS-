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
