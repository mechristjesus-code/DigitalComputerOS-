const $ = (selector) => document.querySelector(selector);
const messages = $('#messages');
const form = $('#chat-form');
const question = $('#question');
const contextStatus = $('#context-status');
const refreshButton = $('#context-refresh');
const GAUGE_CIRCUMFERENCE = 2 * Math.PI * 38;
const SERVICE_STATUS = new Set(['online', 'simulated', 'offline', 'degraded']);

function addBubble(text, kind) {
  const element = document.createElement('div');
  element.className = `bubble ${kind}`;
  element.textContent = text;
  messages.append(element);
  messages.scrollTop = messages.scrollHeight;
  return element;
}

function token() {
  return sessionStorage.getItem('dc_access_token');
}

function clearList(selector) {
  $(selector).replaceChildren();
}

function resetDashboard(message) {
  $('#system-state').textContent = 'LOCKED';
  $('#system-state').dataset.status = 'locked';
  $('#cpu-value').textContent = '--';
  $('#memory-value').textContent = '--';
  $('#cpu-ring').style.strokeDashoffset = String(GAUGE_CIRCUMFERENCE);
  $('#memory-ring').style.strokeDashoffset = String(GAUGE_CIRCUMFERENCE);
  $('#cpu-gauge').setAttribute('aria-label', 'Simulated CPU utilization unavailable');
  $('#memory-gauge').setAttribute('aria-label', 'Simulated memory utilization unavailable');
  $('#uptime-value').textContent = '--';
  $('#files-value').textContent = '--';
  $('#storage-value').textContent = 'Files stay inside the simulator';
  $('#service-summary').textContent = 'Waiting for session';
  $('#architecture-release').textContent = '—';
  $('#architecture-summary').textContent = message;
  $('#process-count').textContent = '—';
  clearList('#service-list');
  clearList('#context-layers');
  clearList('#process-list');
  contextStatus.textContent = message;
  const placeholder = document.createElement('span');
  placeholder.className = 'service-placeholder';
  placeholder.textContent = message;
  $('#service-list').append(placeholder);
}

function formatUptime(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function formatBytes(bytes) {
  const total = Math.max(0, Number(bytes) || 0);
  if (total < 1_000) return `${total} B used`;
  if (total < 1_000_000) return `${(total / 1_000).toFixed(1)} KB used`;
  return `${(total / 1_000_000).toFixed(2)} MB used`;
}

function renderGauge(value, ringSelector, labelSelector, gaugeSelector, label) {
  const percentage = Math.max(0, Math.min(100, Number(value) || 0));
  const ring = $(ringSelector);
  ring.style.strokeDasharray = String(GAUGE_CIRCUMFERENCE);
  ring.style.strokeDashoffset = String(GAUGE_CIRCUMFERENCE * (1 - percentage / 100));
  $(labelSelector).textContent = `${Math.round(percentage)}%`;
  $(gaugeSelector).setAttribute('aria-label', `Simulated ${label} ${Math.round(percentage)} percent`);
}

function renderServices(services) {
  const list = $('#service-list');
  list.replaceChildren();
  for (const service of services) {
    const chip = document.createElement('span');
    chip.className = 'service-chip';
    const status = SERVICE_STATUS.has(service.status) ? service.status : 'simulated';
    chip.dataset.status = status;
    const indicator = document.createElement('i');
    indicator.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span');
    name.textContent = service.name;
    const state = document.createElement('small');
    state.textContent = status;
    chip.append(indicator, name, state);
    list.append(chip);
  }
}

function renderArchitecture(architecture) {
  const list = $('#context-layers');
  list.replaceChildren();
  for (const layer of architecture.layers) {
    const item = document.createElement('li');
    const name = document.createElement('b');
    name.textContent = layer.name;
    const count = document.createElement('span');
    count.textContent = `${layer.components.length} components`;
    const description = document.createElement('small');
    description.textContent = layer.description;
    item.append(name, count, description);
    list.append(item);
  }
  $('#architecture-release').textContent = `v${architecture.release}`;
  $('#architecture-summary').textContent = `${architecture.summary.layerCount} layers · ${architecture.summary.availableCount} available · ${architecture.summary.plannedCount} planned`;
}

function renderProcesses(processes) {
  const list = $('#process-list');
  list.replaceChildren();
  for (const process of processes) {
    const item = document.createElement('li');
    item.dataset.status = process.status === 'running' ? 'running' : 'stopped';
    const indicator = document.createElement('i');
    indicator.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span');
    name.textContent = process.name;
    item.append(indicator, name);
    list.append(item);
  }
  $('#process-count').textContent = `${processes.filter((process) => process.status === 'running').length} running`;
}

function renderContext(context) {
  const system = context.system;
  const state = ['operational', 'degraded', 'offline'].includes(system.status) ? system.status : 'unknown';
  $('#system-state').textContent = state.toUpperCase();
  $('#system-state').dataset.status = state;
  renderGauge(system.cpuPercent, '#cpu-ring', '#cpu-value', '#cpu-gauge', 'CPU utilization');
  renderGauge(system.memoryPercent, '#memory-ring', '#memory-value', '#memory-gauge', 'memory utilization');
  $('#uptime-value').textContent = formatUptime(system.uptimeSeconds);
  $('#files-value').textContent = `${system.virtualFileCount} / 100`;
  $('#storage-value').textContent = formatBytes(system.virtualStorageUsedBytes);
  renderServices(context.services.services);
  $('#service-summary').textContent = `${context.services.summary.onlineCount} of ${context.services.summary.serviceCount} online`;
  renderArchitecture(context.architecture);
  renderProcesses(context.processes);
  contextStatus.textContent = `Updated from the local simulator. ${context.boundaries.fileContentsIncluded ? 'File data was included.' : 'No file contents or secrets were included.'}`;
}

async function loadContext() {
  if (!token()) {
    resetDashboard('Unlock the main workspace to load approved context.');
    return;
  }
  refreshButton.disabled = true;
  refreshButton.setAttribute('aria-busy', 'true');
  contextStatus.textContent = 'Loading approved read-only context…';
  try {
    const response = await fetch('/api/assistant/context', {
      headers: { Authorization: `Bearer ${token()}` },
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
      sessionStorage.removeItem('dc_access_token');
      throw new Error('Session expired. Unlock the main workspace again.');
    }
    if (!response.ok) throw new Error(data.error || 'Context is unavailable.');
    renderContext(data);
  } catch (error) {
    resetDashboard(error.message);
  } finally {
    refreshButton.disabled = false;
    refreshButton.removeAttribute('aria-busy');
  }
}

async function ask(text) {
  if (!token()) {
    addBubble('Unlock the main Digital Computer OS workspace first, then return here.', 'assistant');
    return;
  }
  const pending = addBubble('Thinking…', 'assistant');
  try {
    const response = await fetch('/api/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ question: text }),
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
      sessionStorage.removeItem('dc_access_token');
      throw new Error('Session expired. Unlock the main workspace again.');
    }
    if (!response.ok) throw new Error(data.error || 'Assistant unavailable.');
    pending.textContent = data.answer || 'No answer returned.';
    if ($('#speak').checked && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(pending.textContent));
    }
  } catch (error) {
    pending.textContent = error.message;
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const text = question.value.trim();
  if (text.length < 2) return;
  addBubble(text, 'user');
  question.value = '';
  await ask(text);
});

$('#clear').addEventListener('click', () => {
  messages.replaceChildren();
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
});
refreshButton.addEventListener('click', loadContext);

let recognition;
$('#mic').addEventListener('click', () => {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    $('#voice-status').textContent = 'Speech recognition is not supported here. You can still type.';
    return;
  }
  if (recognition) {
    recognition.stop();
    recognition = null;
    return;
  }
  recognition = new Recognition();
  recognition.lang = navigator.language || 'en-US';
  recognition.interimResults = false;
  recognition.onresult = (event) => {
    question.value = event.results[0][0].transcript;
    question.focus();
  };
  recognition.onerror = () => { $('#voice-status').textContent = 'Microphone unavailable or permission denied.'; };
  recognition.onend = () => {
    recognition = null;
    $('#voice-status').textContent = 'Voice input ready.';
  };
  $('#voice-status').textContent = 'Listening…';
  recognition.start();
});

loadContext();
