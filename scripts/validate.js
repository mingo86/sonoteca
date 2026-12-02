#!/usr/bin/env node
// Validatore dati Sonoteca: carica BRANI da index.html (esegue lo <script> con stub del DOM)
// e controlla campi obbligatori, formati e duplicati.
// Exit 1 solo su errori gravi: campi obbligatori mancanti, trackId duplicati.
// Tutto il resto (titolo+artista duplicati, struttura, URL, formato trackId, range metriche) e' warning.
// Uso: node scripts/validate.js [--verbose]   (--verbose = elenca tutti i warning, non solo i primi 5)
'use strict';
const fs = require('fs');
const path = require('path');

const VERBOSE = process.argv.includes('--verbose');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = html.match(/<script>([\s\S]*?)<\/script>/);
if (!m) { console.error('ERRORE: nessun blocco <script> in index.html'); process.exit(1); }

// ---- stub minimi del DOM (stessa logica di tests/smoke.js) ----
function makeEl() {
  return {
    style: new Proxy({}, { get: () => '', set: () => true }), dataset: {}, attributes: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    children: [], childNodes: [], firstChild: null, parentNode: null,
    innerHTML: '', outerHTML: '', content: { firstChild: null }, textContent: '', value: '', checked: false,
    scrollLeft: 0, scrollWidth: 0, clientWidth: 300, offsetWidth: 300, offsetHeight: 300,
    appendChild(c) { return c; }, append() {}, prepend() {}, insertBefore(c) { return c; }, insertAdjacentHTML() {},
    setAttribute(k, v) { this.attributes[k] = v; }, getAttribute(k) { return this.attributes[k] ?? null; },
    removeAttribute() {}, hasAttribute() { return false; },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    querySelector() { return makeEl(); }, querySelectorAll() { return []; },
    closest() { return makeEl(); }, matches() { return false; }, contains() { return false; },
    getBoundingClientRect() { return { top: 0, left: 0, width: 300, height: 300, bottom: 300, right: 300 }; },
    getContext() {
      return new Proxy({}, { get: (t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient') ? () => ({ addColorStop() {} }) : () => {} });
    },
    focus() {}, blur() {}, click() {}, remove() {}, scrollIntoView() {}, scrollTo() {}, cloneNode() { return makeEl(); }, replaceChildren() {}
  };
}
global.document = {
  createDocumentFragment: makeEl, getElementById: makeEl, querySelector: makeEl, querySelectorAll: () => [],
  createElement: makeEl, createElementNS: makeEl, createTextNode: makeEl,
  addEventListener() {}, removeEventListener() {}, body: makeEl(), head: makeEl(), documentElement: makeEl(),
  getElementsByClassName: () => [], getElementsByTagName: () => []
};
global.window = global;
global.addEventListener = () => {};
global.removeEventListener = () => {};
global.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
global.location = { hash: '', href: 'http://x/', search: '', pathname: '/', protocol: 'http:' };
global.history = { replaceState() {}, pushState() {} };
global.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
global.Audio = function () {
  return { play() { return Promise.resolve(); }, pause() {}, addEventListener() {}, removeEventListener() {}, load() {}, currentTime: 0, duration: 0, paused: true, volume: 1 };
};
global.requestAnimationFrame = () => 0;
global.cancelAnimationFrame = () => {};
global.getComputedStyle = () => new Proxy({}, { get: () => '' });
global.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
global.MutationObserver = class { observe() {} disconnect() {} };
global.scrollTo = () => {};
try {
  Object.defineProperty(global, 'navigator', { value: { userAgent: 'node', clipboard: { writeText() { return Promise.resolve(); } } }, configurable: true, writable: true });
} catch (e) { /* ignore */ }
global.fetch = () => Promise.resolve({ json: () => Promise.resolve({}), text: () => Promise.resolve('') });

let BRANI;
try {
  BRANI = new Function(m[1] + '\n;return typeof BRANI!=="undefined"?BRANI:null;')();
} catch (e) {
  console.error('ERRORE: lo script di index.html non si esegue: ' + (e && e.message));
  process.exit(1);
}
if (!Array.isArray(BRANI)) { console.error('ERRORE: BRANI non trovato o non e\' un array'); process.exit(1); }

// ---- controlli ----
const errors = [];   // gravi -> exit 1
const warns = {};    // categoria -> [msg]
const warn = (cat, msg) => (warns[cat] = warns[cat] || []).push(msg);
const label = (b, i) => `#${i} "${(b && b.titolo) || '?'}" - ${(b && b.artista) || '?'}`;

const REQUIRED_STR = ['titolo', 'artista', 'trackId', 'genere', 'epoca', 'key'];
const METRICHE = ['Energia', 'Ballabilità', 'Intimità', 'Oscurità'];
const TRACK_RE = /^[0-9A-Za-z]{22}$/; // id Spotify base62
const byTrack = new Map();
const byTitle = new Map();
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

BRANI.forEach((b, i) => {
  if (!b || typeof b !== 'object') { errors.push(`#${i}: voce non e' un oggetto`); return; }
  const L = label(b, i);

  const missing = REQUIRED_STR.filter((k) => typeof b[k] !== 'string' || !b[k].trim());
  if (typeof b.bpmNum !== 'number' || !isFinite(b.bpmNum)) missing.push('bpmNum');
  if (!Array.isArray(b.mood)) missing.push('mood[]');
  if (!b.metriche || typeof b.metriche !== 'object') missing.push('metriche');
  else {
    const mk = METRICHE.filter((k) => !(k in b.metriche));
    if (mk.length) missing.push('metriche.' + mk.join('/'));
    METRICHE.filter((k) => k in b.metriche).forEach((k) => {
      const v = b.metriche[k];
      if (typeof v !== 'number' || v < 0 || v > 100) warn('metriche fuori 0-100', `${L}: ${k}=${JSON.stringify(v)}`);
    });
  }
  if (missing.length) errors.push(`${L}: campi obbligatori mancanti/vuoti: ${missing.join(', ')}`);

  if (Array.isArray(b.mood) && !b.mood.length) warn('mood vuoto', L);
  if (typeof b.bpmNum === 'number' && (b.bpmNum < 40 || b.bpmNum > 220)) warn('bpmNum sospetto (<40 o >220)', `${L}: ${b.bpmNum}`);

  if (typeof b.trackId === 'string' && b.trackId) {
    if (!TRACK_RE.test(b.trackId)) warn('trackId non in formato Spotify (22 char base62)', `${L}: "${b.trackId}"`);
    if (byTrack.has(b.trackId)) errors.push(`${L}: trackId duplicato "${b.trackId}" (gia' in #${byTrack.get(b.trackId)})`);
    else byTrack.set(b.trackId, i);
  }

  if (b.titolo && b.artista) {
    const tk = norm(b.titolo) + ' || ' + norm(b.artista);
    if (byTitle.has(tk)) warn('titolo+artista duplicati', `${L} (gia' in #${byTitle.get(tk)})`);
    else byTitle.set(tk, i);
  }

  if (Array.isArray(b.struttura) && b.struttura.length) {
    const sum = b.struttura.reduce((s, p) => s + (Array.isArray(p) ? Number(p[1]) || 0 : 0), 0);
    if (sum < 90 || sum > 110) warn('struttura con somma fuori 90-110', `${L}: somma ${sum}`);
  }

  for (const k of ['cover', 'preview']) {
    const u = b[k];
    if (u && (typeof u !== 'string' || !/^https:\/\//i.test(u))) warn(`${k} non https`, `${L}: ${String(u).slice(0, 80)}`);
  }
});

// ---- report ----
const n = BRANI.length;
const cnt = (f) => BRANI.filter(f).length;
console.log('Sonoteca - validazione dati');
console.log(`  brani: ${n}`);
console.log(`  con cover: ${cnt((b) => b && b.cover)} | con preview: ${cnt((b) => b && b.preview)} | con struttura: ${cnt((b) => b && Array.isArray(b.struttura) && b.struttura.length)} | con produttore: ${cnt((b) => b && b.produttore)}`);
console.log(`  trackId unici: ${byTrack.size}`);

const cats = Object.keys(warns);
const totW = cats.reduce((s, c) => s + warns[c].length, 0);
console.log(`\nWARNING: ${totW}`);
for (const c of cats) {
  console.log(`  [${c}] ${warns[c].length}`);
  const list = VERBOSE ? warns[c] : warns[c].slice(0, 5);
  list.forEach((w) => console.log('    - ' + w));
  if (!VERBOSE && warns[c].length > 5) console.log(`    ... altri ${warns[c].length - 5} (usa --verbose)`);
}

console.log(`\nERRORI: ${errors.length}`);
errors.forEach((e) => console.log('  - ' + e));
if (errors.length) { console.log('\nFAIL'); process.exit(1); }
console.log('\nOK');
