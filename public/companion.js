const $=(s)=>document.querySelector(s);
const messages=$('#messages'),form=$('#chat-form'),question=$('#question');
function addBubble(text,kind){const el=document.createElement('div');el.className='bubble '+kind;el.textContent=text;messages.append(el);messages.scrollTop=messages.scrollHeight;return el}
function token(){return sessionStorage.getItem('dc_access_token')}
async function ask(text){if(!token()){addBubble('Unlock the main Digital Computer OS workspace first, then return here.','assistant');return}
 const pending=addBubble('Thinking…','assistant');
 try{const r=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token()},body:JSON.stringify({question:text})});const data=await r.json().catch(()=>({}));if(r.status===401){sessionStorage.removeItem('dc_access_token');throw new Error('Session expired. Unlock the main workspace again.')}if(!r.ok)throw new Error(data.error||'Assistant unavailable.');pending.textContent=data.answer||'No answer returned.';if($('#speak').checked&&'speechSynthesis'in window&&typeof window.SpeechSynthesisUtterance==='function'){window.speechSynthesis.cancel();window.speechSynthesis.speak(new window.SpeechSynthesisUtterance(pending.textContent))}}
 catch(e){pending.textContent=e.message}}
form.addEventListener('submit',async e=>{e.preventDefault();const text=question.value.trim();if(text.length<2)return;addBubble(text,'user');question.value='';await ask(text)});
$('#clear').addEventListener('click',()=>{messages.replaceChildren();window.speechSynthesis?.cancel?.()});
let recognition;
$('#mic').addEventListener('click',()=>{const API=window.SpeechRecognition||window.webkitSpeechRecognition;if(!API){$('#voice-status').textContent='Speech recognition is not supported here. You can still type.';return}if(recognition){recognition.stop();recognition=null;return}recognition=new API();recognition.lang=navigator.language||'en-US';recognition.interimResults=false;recognition.onresult=e=>{question.value=e.results[0][0].transcript;question.focus()};recognition.onerror=()=>$('#voice-status').textContent='Microphone unavailable or permission denied.';recognition.onend=()=>{recognition=null;$('#voice-status').textContent='Voice input ready.'};$('#voice-status').textContent='Listening…';recognition.start()});
