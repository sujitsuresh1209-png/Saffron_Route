/* ===================== Core utilities ===================== */
const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isFramed = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();

const store = {
  get(k, d) { try { const v = localStorage.getItem('saffronroute:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('saffronroute:' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
};

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}

const ICON = {
  play: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M4 2.8v10.4c0 .6.7 1 1.2.7l8.3-5.2c.5-.3.5-1 0-1.3L5.2 2.1C4.7 1.8 4 2.2 4 2.8z"/></svg>',
  pause: '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="3.5" y="2.5" width="3.2" height="11" rx="1"/><rect x="9.3" y="2.5" width="3.2" height="11" rx="1"/></svg>',
  stop: '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="3.5" y="3.5" width="9" height="9" rx="1.5"/></svg>',
  dice: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2" width="12" height="12" rx="3"/><circle cx="5.5" cy="5.5" r=".9" fill="currentColor"/><circle cx="10.5" cy="10.5" r=".9" fill="currentColor"/><circle cx="8" cy="8" r=".9" fill="currentColor"/></svg>',
  plus: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>',
  undo: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4 2 7l3 3"/><path d="M2.5 7H10a4 4 0 0 1 0 8H7"/></svg>',
  bulb: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 12.5h4M6.5 14.5h3M8 1.5a4.5 4.5 0 0 0-2.6 8.2c.4.3.6.7.6 1.2v.6h4v-.6c0-.5.2-.9.6-1.2A4.5 4.5 0 0 0 8 1.5z"/></svg>',
  sun: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><path d="M8 1v1.6M8 13.4V15M1 8h1.6M13.4 8H15M3 3l1.1 1.1M11.9 11.9 13 13M3 13l1.1-1.1M11.9 4.1 13 3"/></svg>',
  moon: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M13.5 10.2A5.8 5.8 0 0 1 5.8 2.5a5.8 5.8 0 1 0 7.7 7.7z"/></svg>',
  report: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M4 1.8h5.5L12.5 5v9.2H4z"/><path d="M9.3 2v3.2h3.1M6.3 8.5h4M6.3 11h4"/></svg>',
  tour: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.3"/><path d="m6.5 5.5 4 2.5-4 2.5z" fill="currentColor"/></svg>',
  ai: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2"/><rect x="4" y="4" width="8" height="8" rx="2"/><circle cx="8" cy="8" r="1.4" fill="currentColor"/></svg>',
  pin: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 14.5s4.5-4.2 4.5-7.8a4.5 4.5 0 0 0-9 0c0 3.6 4.5 7.8 4.5 7.8z"/><circle cx="8" cy="6.7" r="1.6"/></svg>',
  copy: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="5" y="5" width="9" height="9" rx="2"/><path d="M11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5"/></svg>',
  download: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v8.5M4.5 7 8 10.5 11.5 7M2.5 13.5h11"/></svg>',
  close: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="m4 4 8 8M12 4l-8 8"/></svg>',
  wrench: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M10.5 2a3.5 3.5 0 0 0-3.3 4.6L2.3 11.5a1.4 1.4 0 0 0 2 2l4.9-4.9A3.5 3.5 0 0 0 13.8 5l-2.1 2.1-2-.4-.4-2L11.4 2.7A3.5 3.5 0 0 0 10.5 2z"/></svg>',
  ban: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="6"/><path d="m3.8 12.2 8.4-8.4"/></svg>',
  file: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M4 1.8h5.5L12.5 5v9.2H4z"/><path d="M9.3 2v3.2h3.1"/></svg>'
};
function icon(name) { const s = document.createElement('span'); s.style.display = 'contents'; s.innerHTML = ICON[name]; return s.firstChild; }

/* ---------- Formatting (city in ₹/km/clock; Solomon in raw units) ---------- */
const fmt = {
  isBench(inst) { return inst && inst.kind === 'solomon'; },
  money(v, inst) {
    inst = inst || S.inst;
    if (!isFinite(v)) return '–';
    if (fmt.isBench(inst)) return Math.round(v).toLocaleString('en-IN');
    return '₹' + Math.round(v).toLocaleString('en-IN');
  },
  signedMoney(v, inst) { return (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt.money(Math.abs(v), inst); },
  dist(v, inst) {
    inst = inst || S.inst;
    if (!isFinite(v)) return '–';
    return fmt.isBench(inst) ? v.toFixed(2) : v.toFixed(1) + ' km';
  },
  time(t, inst) {
    inst = inst || S.inst;
    if (fmt.isBench(inst)) return 't ' + Math.round(t);
    let m = Math.round(t);
    let hh = Math.floor(m / 60), mm = m % 60;
    const ap = (hh % 24) >= 12 ? 'PM' : 'AM';
    let h12 = hh % 12; if (h12 === 0) h12 = 12;
    return `${h12}:${String(mm).padStart(2, '0')} ${ap}`;
  },
  clockParts(t) {
    const m = Math.floor(t); const hh = Math.floor(m / 60), mm = m % 60;
    let h12 = hh % 12; if (h12 === 0) h12 = 12;
    return { hm: `${h12}:${String(mm).padStart(2, '0')}`, ap: (hh % 24) >= 12 ? 'PM' : 'AM' };
  },
  window(c, inst) { return `${fmt.time(c.ready, inst)}–${fmt.time(c.due, inst)}`; },
  mins(v) { v = Math.round(v); if (v < 60) return v + ' min'; return Math.floor(v / 60) + ' h ' + (v % 60 ? (v % 60) + ' min' : ''); },
  secs(ms) { return (ms / 1000).toFixed(ms < 10000 ? 1 : 0) + ' s'; },
  pct(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v * 100).toFixed(1) + '%'; },
  int(v) { return Math.round(v).toLocaleString('en-IN'); }
};

const ALGO = {
  nn: { name: 'Nearest neighbour', short: 'NN' },
  cw: { name: 'Clarke-Wright savings', short: 'CW' },
  sa: { name: 'Simulated annealing', short: 'SA' },
  tabu: { name: 'Tabu search', short: 'Tabu' },
  quick: { name: 'Quick search', short: 'Quick' },
  best: { name: 'Best search', short: 'Best' }
};

/* ---------- Toasts ---------- */
function toast(text, kind, ms) {
  const t = h('div', { class: 'toast ' + (kind || ''), role: 'status' }, text);
  $('#toasts').append(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 320); }, ms || 3200);
}

/* ---------- Copy & download helpers ---------- */
async function copyText(text, what) {
  try { await navigator.clipboard.writeText(text); toast((what || 'Text') + ' copied to the clipboard.', 'good'); }
  catch (e) {
    const ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0' }); ta.value = text; document.body.append(ta);
    ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    ta.remove();
    toast(ok ? (what || 'Text') + ' copied to the clipboard.' : 'Copying is blocked here. Open the downloaded index.html file to export.', ok ? 'good' : 'bad', 4500);
  }
}
function downloadText(name, text, type) {
  const blob = new Blob([text], { type: type || 'text/plain' });
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function exportButtons(name, getText, label, type) {
  // One clear button: download where the browser allows it, otherwise copy.
  if (!isFramed) return [h('button', { class: 'btn sm', type: 'button', onclick: () => downloadText(name, getText(), type) }, icon('download'), 'Download ' + label)];
  return [h('button', { class: 'btn sm', type: 'button', onclick: () => copyText(getText(), label) }, icon('copy'), 'Copy ' + label)];
}

/* ---------- Theme ---------- */
const Theme = {
  current() {
    const a = document.documentElement.getAttribute('data-theme');
    if (a) return a;
    return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  },
  init() {
    const saved = store.get('theme', null);
    if (saved) document.documentElement.setAttribute('data-theme', saved);
    if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => Theme.changed());
    Theme.read();
  },
  toggle() {
    const next = Theme.current() === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    store.set('theme', next);
    Theme.changed();
  },
  changed() { Theme.read(); Bus.emit('theme'); updateThemeButton(); },
  read() {
    const cs = getComputedStyle(document.documentElement);
    const g = n => cs.getPropertyValue(n).trim();
    Theme.c = {
      bg: g('--bg'), surface: g('--surface'), surface2: g('--surface-2'), surface3: g('--surface-3'),
      ink: g('--ink'), ink2: g('--ink-2'), muted: g('--muted'), line: g('--line'), line2: g('--line-2'),
      primary: g('--primary'), accent: g('--accent'), ok: g('--ok'), late: g('--late'), warn: g('--warn'),
      mapBg: g('--map-bg'), grid: g('--map-grid'), gridLabel: g('--map-label'), pin: g('--pin'),
      mono: g('--font-mono'), body: g('--font-body')
    };
    Theme.routes = [];
    for (let i = 1; i <= 12; i++) Theme.routes.push(g('--r' + i));
  },
  route(i) {
    const tr = i >= 0 && typeof DS !== 'undefined' && DS.sol && DS.sol.routes[i];
    if (tr && tr.tripOf != null) i = tr.tripOf;
    return i < 0 ? Theme.c.muted : Theme.routes[i % Theme.routes.length];
  }
};
function updateThemeButton() {
  const b = $('#themeBtn'); if (!b) return;
  const dark = Theme.current() === 'dark';
  b.innerHTML = dark ? ICON.sun : ICON.moon;
  b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  b.title = dark ? 'Light mode' : 'Dark mode';
}

/* ---------- Tiny event bus ---------- */
const Bus = {
  m: {},
  on(e, f) { (this.m[e] = this.m[e] || []).push(f); },
  emit(e, a) { (this.m[e] || []).forEach(f => f(a)); }
};

/* ---------- Engine host: Web Worker, with a main-thread fallback ---------- */
function workerBoot() {
  const rt = VRP.createRuntime(m => postMessage(m));
  onmessage = e => rt(e.data);
}
function fallbackWorker() {
  const fake = { onmessage: null, onerror: null, terminate() {} };
  const rt = VRP.createRuntime(m => setTimeout(() => fake.onmessage && fake.onmessage({ data: m }), 0));
  fake.postMessage = m => { const c = typeof structuredClone === 'function' ? structuredClone(m) : m; setTimeout(() => rt(c), 0); };
  fake.fallback = true;
  return fake;
}
let ENGINE_SRC = '';
class EngineHost {
  constructor(name) {
    this.name = name;
    this.handler = null;
    this.jobId = 0;
    this.lastJob = null;
    this.gotMessage = false;
    this.w = this.spawn();
  }
  spawn() {
    let w;
    try {
      const src = ENGINE_SRC + '\n;(' + workerBoot.toString() + ')();';
      w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      w.onerror = () => { if (!this.gotMessage) this.toFallback(); };
    } catch (e) {
      w = fallbackWorker();
    }
    w.onmessage = e => this.receive(e.data);
    return w;
  }
  toFallback() {
    try { this.w.terminate(); } catch (e) { /* ignore */ }
    this.w = fallbackWorker();
    this.w.onmessage = e => this.receive(e.data);
    if (this.lastJob) this.w.postMessage(this.lastJob);
  }
  receive(m) {
    this.gotMessage = true;
    if (m.jobId != null && m.jobId !== this.jobId) return;
    if (this.handler) this.handler(m);
  }
  start(type, payload, handler) {
    this.jobId = ++EngineHost.seq;
    this.handler = handler;
    const msg = Object.assign({ type, jobId: this.jobId }, payload);
    this.lastJob = msg;
    this.w.postMessage(msg);
    return this.jobId;
  }
  send(m) { this.w.postMessage(m); }
  cancel() { this.handler = null; this.jobId = ++EngineHost.seq; this.w.postMessage({ type: 'stop' }); }
}
EngineHost.seq = 0;

/* ---------- Display model for a plan ---------- */
function planDisplay(inst, sol) {
  if (inst.vans) VRP.withHomes(inst, sol);
  const scheds = sol.routes.map(r => VRP.schedule(inst, r));
  const late = new Set(), routeOf = new Map(), stopOf = new Map();
  scheds.forEach((sc, ri) => sc.stops.forEach((st, k) => {
    routeOf.set(st.node, ri); stopOf.set(st.node, st);
    if (st.late > 1e-6) late.add(st.node);
  }));
  return { inst, sol, scheds, late, routeOf, stopOf };
}

/* ---------- Nice axis ticks ---------- */
function niceTicks(lo, hi, count) {
  if (!(hi > lo)) { hi = lo + 1; }
  const span = hi - lo, step0 = span / Math.max(1, count);
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const norm = step0 / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const t0 = Math.ceil(lo / step) * step, out = [];
  for (let v = t0; v <= hi + step * 1e-9; v += step) out.push(+v.toFixed(10));
  return { ticks: out, step };
}
function compactMoney(v, inst) {
  if (fmt.isBench(inst)) return Math.abs(v) >= 10000 ? (v / 1000).toFixed(0) + 'k' : Math.round(v).toString();
  if (Math.abs(v) >= 100000) return '₹' + (v / 100000).toFixed(1) + 'L';
  if (Math.abs(v) >= 1000) return '₹' + (v / 1000).toFixed(Math.abs(v) >= 10000 ? 0 : 1) + 'k';
  return '₹' + Math.round(v);
}

/* ---------- Canvas helper ---------- */
function setupCanvas(cv) {
  const r = cv.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const w = Math.max(1, Math.round(r.width)), hh = Math.max(1, Math.round(r.height));
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(hh * dpr)) {
    cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr);
  }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h: hh };
}
