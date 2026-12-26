// Loads the real 404 // ECHOES game logic (script 0 of index.html, data URIs stripped)
// into an isolated Node vm context with a do-nothing DOM, so agents can call the
// game's own action functions (chooseRoom, attack, campAct, cyberAct, ...).
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const CODE = fs.readFileSync(path.join(__dirname, 'game.stripped.js'), 'utf8');
const SCRIPT = new vm.Script(CODE, { filename: 'index.html#script0' });

function fakeEl() {
  const target = function () {};
  const store = {};
  const p = new Proxy(target, {
    get(t, k) {
      if (k === Symbol.iterator) return function* () {};
      if (k === Symbol.toPrimitive) return () => '';
      if (k === 'then') return undefined;
      if (k in store) return store[k];
      if (k === 'children' || k === 'childNodes') return [];
      if (k === 'open') return false;
      if (k === 'disabled' || k === 'hidden') return false;
      return p;
    },
    set(t, k, v) { store[k] = v; return true; },
    apply() { return p; },
    construct() { return p; }
  });
  return p;
}

// mulberry32
function prng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createGame(seed) {
  const el = fakeEl();
  const ls = new Map();
  const ctx = {
    console,
    document: { getElementById: () => fakeEl(), createElement: () => fakeEl(), querySelector: () => fakeEl(), body: fakeEl() },
    window: { scrollTo() {}, addEventListener() {} },
    navigator: {},
    localStorage: { getItem: k => ls.has(k) ? ls.get(k) : null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) },
    Image: function () { return fakeEl(); },
    URL, Blob: function () {}, setTimeout() {}, innerWidth: 400, innerHeight: 800,
    matchMedia: () => ({ matches: false })
  };
  vm.createContext(ctx);
  // Seed before the script runs (initial() and acquireSignal() use Math.random at load).
  ctx.__rand = prng(seed);
  vm.runInContext('Math.random = __rand;', ctx);
  SCRIPT.runInContext(ctx);
  // Rendering is display-only; keep the state normalizer it runs.
  vm.runInContext(`
    render = function(){ ensure(); };
    var __menu = null;
    systemMenu = function(h, m, opts){ __menu = {h, m, opts}; };
    closeSystem = function(){ __menu = null; };
    s = initial(); ensure(); if (!s.target) acquireSignal(true);
  `, ctx);
  const run = code => vm.runInContext(code, ctx);
  return { ctx, run };
}

module.exports = { createGame, prng };
