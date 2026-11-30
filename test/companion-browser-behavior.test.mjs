import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../public/companion.js', import.meta.url), 'utf8');

function makeElement() {
  return {
    textContent: '', value: '', checked: true, scrollTop: 0, scrollHeight: 0,
    attributes: {}, listeners: {}, children: [],
    addEventListener(name, callback) { this.listeners[name] = callback; },
    setAttribute(name, value) { this.attributes[name] = value; },
    append(child) { this.children.push(child); },
    replaceChildren() { this.children = []; },
    focus() {}
  };
}

function boot({ recognition, startError, authorized = false } = {}) {
  const requests = [];
  const elements = new Map();
  const document = {
    querySelector(selector) {
      if (!elements.has(selector)) {
        const element = makeElement();
        if (selector === '#companion-avatar') element.attributes['data-state'] = 'idle';
        if (selector === '#avatar-status') element.textContent = 'IDLE · READY';
        if (selector === '#context-notice') element.textContent = 'Not refreshed yet. Host diagnostics are requested only when you press their button.';
        if (selector === '#simulated-context') element.textContent = 'Not loaded.';
        if (selector === '#host-context') element.textContent = 'Not requested.';
        elements.set(selector, element);
      }
      return elements.get(selector);
    },
    createElement() { return makeElement(); }
  };
  class FakeRecognition {
    constructor() {
      if (recognition?.constructError) throw new Error('constructor failed');
      this.lang = '';
      this.interimResults = false;
      this.start = () => {
        if (startError) throw new Error('start failed');
        recognition?.onStart?.(this);
      };
      this.stop = () => { this.onend?.(); };
      recognition?.instances?.push(this);
    }
  }
  const window = {
    SpeechRecognition: recognition?.unsupported ? undefined : FakeRecognition,
    webkitSpeechRecognition: undefined,
    speechSynthesis: { cancel() {}, speak(utterance) { this.lastUtterance = utterance; } },
    SpeechSynthesisUtterance: function Utterance(text) { this.text = text; }
  };
  const context = {
    document, window, navigator: { language: 'en-US' },
    sessionStorage: { getItem() { return authorized ? 'test-session-token' : null; }, removeItem() {} },
    fetch: async (url) => {
      requests.push(url);
      const payload = url === '/api/resources'
        ? { mode: 'simulated', cpu: { utilizationPercent: 12 }, memory: { utilizationPercent: 34 }, storage: { usedBytes: 2048, virtualFileCount: 7 }, processes: { running: 2 } }
        : url === '/api/host/diagnostics'
          ? { mode: 'host', runtime: { platform: 'linux', architecture: 'arm64', nodeVersion: 'v22.0.0' }, cpu: { logicalCores: 8 }, memory: { utilizationPercent: 41 }, uptimeSeconds: 3600 }
          : { answer: 'ok' };
      return { ok: true, status: 200, async json() { return payload; } };
    },
    console
  };
  vm.runInNewContext(source, context, { filename: 'companion.js' });
  return { elements, window, requests };
}

test('unsupported recognition leaves typed conversation available', () => {
  const { elements } = boot({ recognition: { unsupported: true } });
  assert.equal(elements.get('#companion-avatar').attributes['data-state'], 'idle');
  elements.get('#mic').listeners.click();
  assert.match(elements.get('#voice-status').textContent, /not supported/);
  assert.match(elements.get('#voice-status').textContent, /still type/);
  assert.equal(elements.get('#companion-avatar').attributes['data-state'], 'error');
});

test('permission denial is explained and listening state resets after end', () => {
  const config = { instances: [] };
  const { elements } = boot({ recognition: config });
  const mic = elements.get('#mic');
  mic.listeners.click();
  assert.equal(mic.attributes['aria-pressed'], 'true');
  assert.equal(elements.get('#voice-status').textContent, 'Listening…');
  assert.equal(elements.get('#companion-avatar').attributes['data-state'], 'listening');
  config.instances[0].onerror({ error: 'not-allowed' });
  assert.match(elements.get('#voice-status').textContent, /permission was denied/);
  config.instances[0].onend();
  assert.equal(mic.attributes['aria-pressed'], 'false');
  assert.equal(elements.get('#voice-status').textContent, 'Voice input ready.');
  assert.equal(elements.get('#companion-avatar').attributes['data-state'], 'idle');
});

test('no-speech condition gets a distinct recovery message', () => {
  const config = { instances: [] };
  const { elements } = boot({ recognition: config });
  elements.get('#mic').listeners.click();
  config.instances[0].onerror({ error: 'no-speech' });
  assert.match(elements.get('#voice-status').textContent, /No speech detected/);
  assert.equal(elements.get('#companion-avatar').attributes['data-state'], 'error');
});

test('microphone startup exceptions produce a recoverable text fallback', () => {
  const { elements } = boot({ recognition: {}, startError: true });
  elements.get('#mic').listeners.click();
  assert.match(elements.get('#voice-status').textContent, /Could not start the microphone/);
  assert.equal(elements.get('#mic').attributes['aria-pressed'], 'false');
});

test('speech recognition constructor exceptions are caught', () => {
  const { elements } = boot({ recognition: { constructError: true } });
  elements.get('#mic').listeners.click();
  assert.match(elements.get('#voice-status').textContent, /Could not start the microphone/);
});

test('assistant response moves avatar through speaking and returns to idle', async () => {
  const { elements, window } = boot({ authorized: true });
  elements.get('#question').value = 'Explain the system';
  await elements.get('#chat-form').listeners.submit({ preventDefault() {} });
  assert.equal(elements.get('#companion-avatar').attributes['data-state'], 'speaking');
  assert.equal(window.speechSynthesis.lastUtterance.text, 'ok');
  window.speechSynthesis.lastUtterance.onend();
  assert.equal(elements.get('#companion-avatar').attributes['data-state'], 'idle');
});

test('system context endpoints are called only after explicit owner clicks', async () => {
  const { elements, requests } = boot({ authorized: true });
  assert.deepEqual(requests, []);
  assert.equal(elements.get('#context-notice').textContent.includes('Not refreshed yet'), true);
  await elements.get('#refresh-simulated-context').listeners.click();
  assert.deepEqual(requests, ['/api/resources']);
  assert.equal(elements.get('#simulated-context').children.some((node) => node.textContent.includes('SIMULATED VIRTUAL COMPUTER')), true);
  assert.equal(elements.get('#simulated-context').children.some((node) => node.textContent.includes('12%')), true);
  await elements.get('#refresh-host-context').listeners.click();
  assert.deepEqual(requests, ['/api/resources', '/api/host/diagnostics']);
  assert.equal(elements.get('#host-context').children.some((node) => node.textContent.includes('LIVE HOST RUNTIME')), true);
  assert.equal(elements.get('#host-context').children.some((node) => node.textContent.includes('arm64')), true);
});
