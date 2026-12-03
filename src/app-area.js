/* ===================== Shared UI helpers ===================== */
Object.assign(ICON, {
  search: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="7" cy="7" r="4.6"/><path d="m10.5 10.5 3.5 3.5"/></svg>',
  locate: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="8" r="4.4"/><circle cx="8" cy="8" r="1.5" fill="currentColor"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2"/></svg>',
  gear: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="2.2"/><path d="M8 1.5v1.8M8 12.7v1.8M14.5 8h-1.8M3.3 8H1.5M12.6 3.4l-1.3 1.3M4.7 11.3l-1.3 1.3M12.6 12.6l-1.3-1.3M4.7 4.7 3.4 3.4" stroke-linecap="round"/></svg>',
  help: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="6.3"/><path d="M6.3 6.2a1.8 1.8 0 1 1 2.5 1.7c-.5.2-.8.6-.8 1.1v.4"/><circle cx="8" cy="11.6" r=".5" fill="currentColor"/></svg>',
  minus: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 8h10"/></svg>',
  fit: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5.5V2h3.5M14 5.5V2h-3.5M2 10.5V14h3.5M14 10.5V14h-3.5"/></svg>',
  hand: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 8.5V3.2a1 1 0 0 1 2 0V7.5M7.5 7V2.5a1 1 0 0 1 2 0V7.5M9.5 7V3.5a1 1 0 0 1 2 0v5M11.5 7.5V6a1 1 0 0 1 2 0v3.5c0 2.8-2 5-4.8 5h-.4c-1.6 0-2.7-.6-3.6-1.8L2.4 10.3a1 1 0 0 1 1.6-1.2l1.5 1.6"/></svg>',
  trash: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4.2h11M6.2 4.2V2.6h3.6v1.6M4 4.2l.7 9.3h6.6l.7-9.3"/></svg>',
  redo: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m11 4 3 3-3 3"/><path d="M13.5 7H6a4 4 0 0 0 0 8h3"/></svg>',
  paste: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="3" y="2.8" width="10" height="11.7" rx="1.6"/><path d="M6 2.8V2h4v.8M5.8 7h4.4M5.8 9.5h4.4M5.8 12h2.6" stroke-linecap="round"/></svg>',
  sparkle: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 1.5 9.3 6.7 14.5 8 9.3 9.3 8 14.5 6.7 9.3 1.5 8l5.2-1.3z"/></svg>',
  arrow: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h10M9 4l4 4-4 4"/></svg>',
  chevron: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m5 6.5 3 3 3-3"/></svg>',
  ext: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2.5h4.5V7M13.3 2.7 7.5 8.5M12 9.5v3.2c0 .5-.4.8-.8.8H3.3a.8.8 0 0 1-.8-.8V4.8c0-.4.3-.8.8-.8h3.2"/></svg>',
  warn: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2 1.5 13.5h13z"/><path d="M8 6.5v3.2"/><circle cx="8" cy="11.6" r=".4" fill="currentColor"/></svg>',
  check: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 8.5 3 3 7-7"/></svg>',
  route: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="3.5" cy="12.5" r="1.8"/><circle cx="12.5" cy="3.5" r="1.8"/><path d="M5.3 12.5h4.2a2.5 2.5 0 0 0 0-5h-3a2.5 2.5 0 0 1 0-5h4.2"/></svg>'
});

function toastAction(text, label, fn, ms) {
  const t = h('div', { class: 'toast', role: 'status' }, h('span', null, text));
  const b = h('button', { class: 'toast-btn', type: 'button', onclick: () => { fn(); t.remove(); } }, label);
  t.append(b);
  $('#toasts').append(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 320); }, ms || 6000);
}

function openModal(title, body, opts) {
  opts = opts || {};
  const back = h('div', { class: 'modal-back', onclick: e => { if (e.target === back && !opts.sticky) close(); } });
  const m = h('div', { class: 'modal ' + (opts.cls || ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
  const head = h('div', { class: 'modal-h' }, h('h2', null, title));
  const x = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close' }); x.innerHTML = ICON.close; x.onclick = () => close();
  head.append(x);
  const b = h('div', { class: 'modal-b' });
  if (typeof body === 'string') b.innerHTML = body; else b.append(body);
  m.append(head, b);
  back.append(m);
  document.body.append(back);
  function close() { back.remove(); opts.onClose && opts.onClose(); }
  back.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  setTimeout(() => { const f = m.querySelector('input, textarea, select, button.btn'); (f || x).focus(); }, 30);
  return { el: m, body: b, close, head };
}

function seg(options, value, onPick, label) {
  const g = h('div', { class: 'seg', role: 'group', 'aria-label': label || '' });
  for (const o of options) {
    const b = h('button', { type: 'button', 'aria-pressed': String(o.v === value), 'data-v': o.v });
    b.innerHTML = o.html || esc(o.label);
    if (o.title) b.title = o.title;
    b.onclick = () => { onPick(o.v); };
    g.append(b);
  }
  return g;
}

/* ===================== Settings & area model ===================== */
const PARCEL = { S: { units: 2, label: 'Small', hint: 'fits in a bag' }, M: { units: 5, label: 'Medium', hint: 'a box' }, L: { units: 10, label: 'Large', hint: 'a big carton' } };
const VANS = { S: { cap: 40, label: 'Small' }, M: { cap: 70, label: 'Medium' }, L: { cap: 120, label: 'Large' } };
const DEFAULT_SETTINGS = { expert: false, money: false, speedKmh: 22, unloadMin: 5, quality: 'quick' };
const S = {
  settings: Object.assign({}, DEFAULT_SETTINGS, store.get('settings', {})),
  area: null, inst: null, uids: [], W: null, plan: null, page: 'area', map: null,
  cost: Object.assign({ perKm: 12, perVehicle: 900, wageHour: 150, latePerMin: 30, latePerStop: 250, priorityMult: 3, overload: 400, balance: false }, store.get('cost', {}))
};
function saveSettings() { store.set('settings', S.settings); }

const hm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0');
const mins = s => { const [a, b] = String(s || '0:0').split(':'); return (+a) * 60 + (+b || 0); };
const uid = () => 'c' + Math.random().toString(36).slice(2, 9);

function newArea(center, name) {
  return {
    version: 2, name: name || 'My delivery area', size: 'M',
    center: { lat: center.lat, lng: center.lng },
    depot: { name: 'Warehouse', lat: center.lat, lng: center.lng },
    customers: [], vans: { count: 3, size: 'M', names: [] },
    hours: { open: '08:00', close: '20:00' }
  };
}
// All warehouses of an area: the first one (area.depot + area.vans) and any extra ones (area.hubs).
function warehouses(a) {
  a = a || S.area;
  if (!a) return [];
  return [{ uid: 'depot', name: a.depot.name || 'Warehouse', lat: a.depot.lat, lng: a.depot.lng, vans: a.vans }]
    .concat((a.hubs || []).map(h => ({ uid: h.uid, name: h.name || 'Warehouse', lat: h.lat, lng: h.lng, vans: h.vans, hub: h })));
}
// Around each warehouse, the zone where its vans help after another warehouse's van breaks down.
function helpKm() { return +(S.settings.helpKm || 1.5); }
function multiWh(a) { a = a || S.area; return !!(a && a.hubs && a.hubs.length); }
// Which warehouse serves a customer: the one chosen for it, or else the nearest by road.
function whIndexOf(a, c) {
  const W = warehouses(a);
  if (c.wh) { const k = W.findIndex(w => w.uid === c.wh); if (k >= 0) return k; }
  return nearestWh(a, c);
}
function nearestWh(a, c, list) {
  const W = warehouses(a);
  let best = 0, bd = Infinity;
  W.forEach((w, k) => {
    if (list && !list.includes(k)) return;
    const r = c.uid ? Geo.Router.km(w.uid, c.uid) : null;
    const d = r != null && isFinite(r) ? r : Geo.haversine(w, c) * 1.3;
    if (d < bd) { bd = d; best = k; }
  });
  return best;
}
// Van i (across all warehouses) -> { wh: warehouse index, k: number inside that warehouse }.
function vanSlot(i) {
  const W = warehouses();
  let base = 0;
  for (let w = 0; w < W.length; w++) { if (i < base + W[w].vans.count) return { wh: w, k: i - base }; base += W[w].vans.count; }
  return { wh: 0, k: i };
}
function vanName(i) {
  const tr = typeof DS !== 'undefined' && DS.sol && DS.sol.routes[i];
  if (tr && tr.tripOf != null) return vanName(tr.tripOf) + ' (2nd trip)';
  if (!S.area) return 'Van ' + (i + 1);
  if (!multiWh()) { const n = S.area.vans.names[i]; return n && n.trim() ? n.trim() : 'Van ' + (i + 1); }
  const sl = vanSlot(i), W = warehouses(), w = W[sl.wh] || W[0];
  const n = w.vans.names && w.vans.names[sl.k];
  return (n && n.trim()) ? n.trim() : `${w.name} · Van ${sl.k + 1}`;
}
function whColor(k) { return Theme.routes[(k * 3) % Theme.routes.length]; }
function whName(k) { const W = warehouses(); return (W[k] || W[0] || { name: 'Warehouse' }).name; }

function areaHash(a) {
  const st = S.settings;
  const s = JSON.stringify([a.depot.lat, a.depot.lng, a.customers.map(c => [c.uid, c.lat, c.lng, c.size, c.anytime, c.from, c.to, c.urgent, c.wh || '']),
    a.vans.count, a.vans.size, a.hours, st.speedKmh, st.unloadMin, Geo.Roads.status === 'ready',
    (a.hubs || []).map(h => [h.uid, h.lat, h.lng, h.vans.count, h.vans.size])]);
  let x = 0;
  for (let i = 0; i < s.length; i++) x = (Math.imul(x, 31) + s.charCodeAt(i)) | 0;
  return String(x);
}

function buildWeights(inst) {
  if (inst && inst.kind === 'solomon') return VRP.weightsFor('solomon');
  const c = S.cost;
  return VRP.weightsFor('city', {
    perKm: +c.perKm, perVehicle: +c.perVehicle, perMin: +c.wageHour / 60,
    latePerMin: +c.latePerMin, latePerStop: +c.latePerStop, priorityMult: +c.priorityMult,
    overload: +c.overload, balance: c.balance ? 6 : 0
  });
}

// Turn the area into an optimizer scenario. Only placed customers are included.
function areaSpec(a, withDist) {
  const o = a.depot, open = mins(a.hours.open), close = mins(a.hours.close);
  const placed = a.customers.filter(c => c.lat != null);
  const W = warehouses(a), hubs = W.slice(1);
  const uids = ['depot'].concat(placed.map(c => c.uid), hubs.map(h => h.uid));
  const spec = {
    name: a.name, kind: 'city',
    depot: { x: 0, y: 0, lat: o.lat, lng: o.lng, name: o.name || 'Warehouse', open, close },
    customers: placed.map((c, i) => {
      const k = Geo.toKm(c, o);
      return {
        id: i + 1, uid: c.uid, name: c.name || 'Customer ' + (i + 1), icon: c.icon || 'home',
        x: k.x, y: k.y, lat: c.lat, lng: c.lng,
        demand: PARCEL[c.size || 'M'].units, service: S.settings.unloadMin,
        ready: c.anytime ? open : clamp(mins(c.from), open, close), due: c.anytime ? close : clamp(mins(c.to), open, close),
        urgent: !!c.urgent, priority: !!c.urgent, grp: hubs.length ? whIndexOf(a, c) : 0
      };
    }).concat(hubs.map((h, k) => {
      const p = Geo.toKm(h, o);
      return { id: placed.length + k + 1, uid: h.uid, name: h.name, icon: 'warehouse', x: p.x, y: p.y, lat: h.lat, lng: h.lng,
        demand: 0, service: 0, ready: open, due: close, isDepot: true, grp: k + 1 };
    })),
    K: W.reduce((n, w) => n + w.vans.count, 0), capacity: VANS[a.vans.size].cap, speed: S.settings.speedKmh / 60,
    meta: { area: true, size: a.size, warehouses: W.length }
  };
  if (hubs.length) {
    spec.vans = [];
    W.forEach((w, k) => { for (let j = 0; j < w.vans.count; j++) spec.vans.push({ home: k === 0 ? 0 : placed.length + k, grp: k, cap: VANS[w.vans.size].cap }); });
  }
  if (withDist) {
    const M = Geo.Router.matrix(uids);
    if (M) spec.dist = Array.from(M);
  }
  return { spec, uids };
}
function areaPoints(a) {
  return [{ uid: 'depot', lat: a.depot.lat, lng: a.depot.lng }].concat(a.customers.filter(c => c.lat != null).map(c => ({ uid: c.uid, lat: c.lat, lng: c.lng })),
    (a.hubs || []).map(h => ({ uid: h.uid, lat: h.lat, lng: h.lng })));
}
// Road leg lookup for the map, by node index of an instance.
function legsFor(inst) {
  return (a, b) => {
    const ua = a === 0 ? 'depot' : inst.customers[a - 1] && inst.customers[a - 1].uid;
    const ub = b === 0 ? 'depot' : inst.customers[b - 1] && inst.customers[b - 1].uid;
    if (!ua || !ub) return null;
    return Geo.Router.leg(ua, ub);
  };
}

/* ---------- Change tracking: undo, autosave, background road distances ---------- */
const Hist = { past: [], future: [], last: null };
function commit(label) {
  const snap = JSON.stringify(S.area);
  if (snap === Hist.last) { refreshArea(); return; }
  if (Hist.last) { Hist.past.push(Hist.last); if (Hist.past.length > 60) Hist.past.shift(); }
  Hist.future = [];
  Hist.last = snap;
  refreshArea();
}
function undo() {
  if (!Hist.past.length) return;
  Hist.future.push(Hist.last); Hist.last = Hist.past.pop();
  S.area = JSON.parse(Hist.last); refreshArea(); toast('Undone.');
}
function redo() {
  if (!Hist.future.length) return;
  Hist.past.push(Hist.last); Hist.last = Hist.future.pop();
  S.area = JSON.parse(Hist.last); refreshArea(); toast('Redone.');
}
let roadTimer = 0, roadJob = 0;
function refreshArea() {
  if (!S.area) return;
  rebuildInst();
  store.set('area', S.area);
  clearTimeout(roadTimer);
  if (Geo.Router.active()) roadTimer = setTimeout(() => precomputeRoads(), 500);
  Bus.emit('area');
}
function rebuildInst() {
  const { spec, uids } = areaSpec(S.area, true);
  S.inst = VRP.makeInstance(spec);
  S.uids = uids;
  S.W = buildWeights(S.inst);
}
async function precomputeRoads(onProgress) {
  if (!Geo.Router.active() || !S.area) return false;
  const job = ++roadJob;
  const pts = areaPoints(S.area);
  await Geo.Router.ensure(pts, onProgress);
  if (job === roadJob) { rebuildInst(); Bus.emit('roads'); }
  return true;
}

/* ---------- Validation in plain words ---------- */
function travelMin(c) {
  const a = S.area, w = warehouses(a)[c.lat != null ? whIndexOf(a, c) : 0], d = Geo.Router.km(w.uid, c.uid);
  const km = d != null ? d : Geo.haversine(w, c) * 1.3;
  return km / S.settings.speedKmh * 60;
}
function validate(a) {
  const out = [];
  const placed = a.customers.filter(c => c.lat != null);
  const open = mins(a.hours.open), close = mins(a.hours.close);
  if (close - open < 60) out.push({ level: 'error', text: 'Working hours must be at least one hour long.' });
  if (!placed.length) out.push({ level: 'error', text: 'Add at least one customer on the map.' });
  const unplaced = a.customers.filter(c => c.lat == null);
  if (unplaced.length) out.push({ level: 'warn', text: `${unplaced.length} customer${unplaced.length > 1 ? 's are' : ' is'} not on the map yet and will be left out. Use "Place" next to ${unplaced.length > 1 ? 'each one' : 'it'}.` });
  warehouses(a).forEach((w, k) => {
    const mine = multiWh(a) ? placed.filter(c => whIndexOf(a, c) === k) : placed;
    const need = mine.reduce((s, c) => s + PARCEL[c.size || 'M'].units, 0), cap = VANS[w.vans.size].cap;
    if (need > cap * w.vans.count) {
      const vansNeeded = Math.ceil(need / cap), at = multiWh(a) ? ` at ${w.name}` : '';
      out.push({ level: 'error', text: `The parcels don't fit${at}: ${w.vans.count} van${w.vans.count > 1 ? 's' : ''} carry ${cap * w.vans.count} units but the parcels need ${need}.`,
        fix: vansNeeded <= 20 ? { label: `Use ${vansNeeded} vans${at}`, fn: () => { w.vans.count = vansNeeded; commit(); } } : null });
    }
  });
  if (Geo.Roads.status === 'ready') {
    const out_ = placed.filter(c => !Geo.Roads.covers(c));
    if (out_.length) out.push({ level: 'warn', text: `${out_.length} customer${out_.length > 1 ? 's are' : ' is'} outside the delivery area, so ${out_.length > 1 ? 'their' : 'its'} roads may be missing.`,
      fix: { label: 'Remove them', fn: () => { const ids = new Set(out_.map(c => c.uid)); S.area.customers = S.area.customers.filter(c => !ids.has(c.uid)); commit(); } } });
  }
  const tooEarly = [];
  for (const c of placed) {
    if (c.anytime) continue;
    if (mins(c.to) <= mins(c.from)) { out.push({ level: 'error', text: `${c.name}: the delivery time ends before it starts.` }); continue; }
    if (mins(c.to) < open + travelMin(c) - 1 || mins(c.from) >= close) tooEarly.push(c);
  }
  if (tooEarly.length) out.push({ level: 'warn', text: `${tooEarly.map(c => c.name).slice(0, 3).join(', ')}${tooEarly.length > 3 ? ` and ${tooEarly.length - 3} more` : ''}: the delivery time can't be reached within working hours.`,
    fix: { label: 'Make them "any time"', fn: () => { const ids = new Set(tooEarly.map(c => c.uid)); S.area.customers.forEach(c => { if (ids.has(c.uid)) c.anytime = true; }); commit(); } } });
  return out;
}

/* ---------- Sample customers from real places nearby ---------- */
function slotFor(rng, c, open, close) {
  const r = rng();
  if (r < 0.3) return { anytime: true, from: hm(open + 60), to: hm(open + 180) };
  const len = r < 0.75 ? 120 : 60;
  const earliest = open + Math.ceil(travelMin(c) / 30) * 30 + 30;
  const latest = close - len - 30;
  const start = earliest + Math.floor(rng() * Math.max(1, (latest - earliest) / 30)) * 30;
  return { anytime: false, from: hm(Math.min(start, latest)), to: hm(Math.min(start, latest) + len) };
}
function addSamples(n) {
  const a = S.area, rng = VRP.rngFrom((Date.now() & 0xffff) + a.customers.length);
  const open = mins(a.hours.open), close = mins(a.hours.close);
  const km = Geo.Roads.status === 'ready' ? Geo.Roads.radiusKm() * 0.9 : Geo.SIZES[a.size].km * 0.9;
  const center = Geo.Roads.center || a.depot;
  const taken = a.customers.filter(c => c.lat != null);
  const far = p => taken.every(c => Geo.haversine(c, p) > 0.12) && Geo.haversine(a.depot, p) > 0.15;
  const added = [];
  let pool = Geo.Roads.pois().filter(p => Geo.haversine(center, p) <= km);
  for (let i = pool.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const usedNames = new Set(a.customers.map(c => c.name));
  for (const p of pool) {
    if (added.length >= n) break;
    if (usedNames.has(p.name)) continue;
    const s = Geo.Roads.snap(p);
    if (!far(s)) continue;
    const c = { uid: uid(), name: p.name, icon: p.icon, lat: s.lat, lng: s.lng, size: rng() < 0.5 ? 'S' : rng() < 0.75 ? 'M' : 'L', urgent: rng() < 0.12 };
    added.push(c); taken.push(c); usedNames.add(p.name);
  }
  let homeNo = a.customers.filter(c => /^Home \d+$/.test(c.name)).length;
  for (let tries = 0; added.length < n && tries < 600; tries++) {
    let p;
    if (Geo.Roads.status === 'ready') p = Geo.Roads.randomNode(rng, { c: center, km });
    else { const ang = rng() * Math.PI * 2, d = Math.sqrt(rng()) * km; p = Geo.fromKm(Math.cos(ang) * d, Math.sin(ang) * d, center); }
    if (!p || !far(p)) continue;
    const icon = ['home', 'home', 'home', 'shop', 'office'][(rng() * 5) | 0];
    const c = { uid: uid(), name: icon === 'home' ? 'Home ' + (++homeNo) : icon === 'shop' ? 'Corner Shop ' + (++homeNo) : 'Office ' + (++homeNo), icon, lat: p.lat, lng: p.lng, size: rng() < 0.5 ? 'S' : rng() < 0.75 ? 'M' : 'L', urgent: rng() < 0.1 };
    added.push(c); taken.push(c);
  }
  for (const c of added) Object.assign(c, slotFor(rng, c, open, close));
  a.customers.push(...added);
  const need = a.customers.reduce((s, c) => s + PARCEL[c.size || 'M'].units, 0);
  while (need > VANS[a.vans.size].cap * a.vans.count * 0.85 && a.vans.count < 20) a.vans.count++;
  return added.length;
}

/* ---------- Loading an area: streets first, then everything else ---------- */
async function loadStreets(silent) {
  const a = S.area;
  if (!a) return;
  if (a.streets === false) { Geo.Roads.useSimple(a.center, a.size); return; }
  const ok = await Geo.Roads.load(a.center, a.size, step => { if (!silent) Area.status(step); });
  if (S.area !== a) return;
  if (ok) {
    // Snap everything onto the streets that just arrived.
    const d = Geo.Roads.snap(a.depot); a.depot.lat = d.lat; a.depot.lng = d.lng;
    for (const hb of a.hubs || []) { const q = Geo.Roads.snap(hb); hb.lat = q.lat; hb.lng = q.lng; }
    for (const c of a.customers) if (c.lat != null) { const s = Geo.Roads.snap(c); c.lat = s.lat; c.lng = s.lng; }
    Hist.last = JSON.stringify(a);
    refreshArea();
    await precomputeRoads(f => { if (!silent) Area.status('Measuring road distances… ' + Math.round(f * 100) + '%'); });
  } else refreshArea();
  Area.status();
}

function startArea(center, name, opts) {
  opts = opts || {};
  S.area = newArea(center, name);
  if (opts.simple) S.area.streets = false;
  S.plan = null; store.set('plan', null);
  Hist.past = []; Hist.future = []; Hist.last = JSON.stringify(S.area);
  refreshArea();
  S.map.fit([S.area.depot].concat(circlePoints(center, Geo.SIZES[S.area.size].km * 0.7)), { maxZoom: 16 });
  return loadStreets().then(() => {
    if (opts.samples && S.area) {
      const n = addSamples(opts.samples);
      Hist.last = JSON.stringify(S.area);
      refreshArea();
      fitArea();
      if (n) toast(`Added ${n} nearby places as example customers.`, 'good');
    }
  });
}
function circlePoints(c, km) {
  return [0, 1, 2, 3].map(k => Geo.fromKm(Math.cos(k * Math.PI / 2) * km, Math.sin(k * Math.PI / 2) * km, c));
}
function fitArea() {
  const a = S.area; if (!a) return;
  const pts = [a.depot].concat(a.hubs || [], a.customers.filter(c => c.lat != null));
  if (pts.length < 3) pts.push(...circlePoints(a.depot, Geo.SIZES[a.size].km * 0.6));
  S.map.fit(pts, { maxZoom: 16.5 });
}

/* ===================== Step 1: Your area ===================== */
const Area = {
  tool: 'move', selected: null, open: null, placing: null, drag: null, statusText: '',
  mount() {
    const panel = $('#panel');
    panel.innerHTML = '';
    panel.append(Area.dom());
    S.map.setProvider(() => Area.model());
    S.map.setHandlers(Area.handlers());
    Area.render();
  },
  model() {
    if (!S.inst) return null;
    const a = S.area;
    return {
      inst: S.inst, disp: null, legs: legsFor(S.inst),
      opts: {
        selected: Area.selected ? S.uids.indexOf(Area.selected) : null,
        circle: Geo.Roads.status === 'ready' ? { center: Geo.Roads.center, km: Geo.Roads.radiusKm() } : null,
        drag: Area.drag && Area.drag.p ? { px: Area.drag.p.x, py: Area.drag.p.y, color: Area.drag.wh ? Theme.c.ink : Theme.c.pin, icon: Area.drag.icon } : null,
        depotRing: Area.drag && Area.drag.wh ? Area.drag.node : false, labels: a.customers.length <= 25 ? 'all' : undefined,
        rings: multiWh(a) ? warehouses(a).map((w, k) => ({ center: w, km: helpKm(), color: whColor(k) })) : null,
        pinColor: multiWh(a) ? (node => { const c = S.inst.customers[node - 1]; return whColor(c && c.grp || 0); }) : null
      },
      tooltip: hit => {
        if (hit.type === 'depot') { const w = warehouses(a)[Area.whOfNode(hit.node)]; return `<b>${esc(w ? w.name : 'Warehouse')}</b><br>${w ? w.vans.count + ' ' + VANS[w.vans.size].label.toLowerCase() + ' van' + (w.vans.count > 1 ? 's' : '') + ' · ' : ''}Drag to move`; }
        const c = S.inst.customers[hit.node - 1];
        const ac = a.customers.find(x => x.uid === c.uid);
        return `<b>${esc(c.name)}</b><br>${PARCEL[ac.size].label} parcel · ${ac.anytime ? 'any time' : fmt.time(mins(ac.from)) + '–' + fmt.time(mins(ac.to))}${ac.urgent ? ' · urgent' : ''}${multiWh(a) ? '<br>From ' + esc(whName(whIndexOf(a, ac))) : ''}`;
      }
    };
  },
  handlers() {
    return {
      armed: () => Area.tool === 'add' || Area.tool === 'addWh' || !!Area.placing,
      cursorFor: hit => Area.tool === 'remove' && hit.type === 'customer' ? 'not-allowed' : Area.tool === 'move' ? 'grab' : 'pointer',
      click(hit, m) {
        const p = S.map.toLatLng(m);
        if (Area.placing) { Area.placeAt(Area.placing, p); return; }
        if (Area.tool === 'add' && !hit) { Area.addAt(p); return; }
        if (Area.tool === 'addWh' && !hit) { Area.addWhAt(p); return; }
        if (Area.tool === 'remove' && hit && hit.type === 'customer') { Area.remove(S.uids[hit.node]); return; }
        if (hit && hit.type === 'customer') { Area.select(S.uids[hit.node], true); return; }
        if (hit && hit.type === 'depot') { Area.select(null); Area.scrollTo('#arWarehouse'); return; }
        Area.select(null);
      },
      dragStart(hit) {
        if (Area.placing || Area.tool !== 'move' || !hit || (hit.type !== 'customer' && hit.type !== 'depot')) return false;
        const node = hit.type === 'depot' ? (hit.node || 0) : hit.node;
        Area.drag = { node, wh: hit.type === 'depot', p: null, icon: hit.type === 'depot' ? 'warehouse' : S.inst.customers[node - 1].icon };
        return true;
      },
      dragMove(m, p) { Area.drag.p = p; S.map.requestDraw(); },
      dragEnd(m, p, moved) {
        const d = Area.drag; Area.drag = null;
        if (!d || !m || !moved) { S.map.requestDraw(); if (d && !moved && d.node && !d.wh) Area.select(S.uids[d.node], true); return; }
        const ll = S.map.toLatLng({ x: m.x, y: m.y + 18 / S.map.scale() });
        if (d.node === 0) Area.moveDepot(ll);
        else if (d.wh) {
          const hb = (S.area.hubs || []).find(x => x.uid === S.uids[d.node]);
          if (hb) { if (Geo.Roads.status === 'ready' && !Geo.Roads.covers(ll)) { toast('That spot is outside the delivery area (dashed circle).', 'bad'); S.map.requestDraw(); return; }
            const q = Geo.Roads.snap(ll); hb.lat = q.lat; hb.lng = q.lng; commit(); }
        }
        else {
          const c = S.area.customers.find(x => x.uid === S.uids[d.node]);
          if (Geo.Roads.status === 'ready' && !Geo.Roads.covers(ll)) { toast('That spot is outside the delivery area (dashed circle).', 'bad'); S.map.requestDraw(); return; }
          const s = Geo.Roads.snap(ll); c.lat = s.lat; c.lng = s.lng;
          commit(); Area.select(c.uid);
        }
      }
    };
  },
  moveDepot(ll) {
    const a = S.area;
    const s = Geo.Roads.snap(ll);
    a.depot.lat = s.lat; a.depot.lng = s.lng;
    const center = Geo.Roads.center || a.center;
    if (Geo.haversine(center, s) > Geo.SIZES[a.size].km * 0.35) {
      a.center = { lat: ll.lat, lng: ll.lng };
      commit();
      toast('Warehouse moved. Loading the streets around its new spot…');
      loadStreets();
    } else commit();
  },
  whOfNode(node) { if (!node) return 0; const u = S.uids[node]; return Math.max(0, warehouses().findIndex(w => w.uid === u)); },
  addWhAt(p) {
    const a = S.area;
    if (Geo.Roads.status === 'ready' && !Geo.Roads.covers(p)) { toast('That spot is outside the delivery area (dashed circle).', 'bad', 4000); return; }
    const q = Geo.Roads.snap(p);
    a.hubs = a.hubs || [];
    const n = a.hubs.length + 2;
    a.hubs.push({ uid: 'w' + Math.random().toString(36).slice(2, 8), name: 'Warehouse ' + n, lat: q.lat, lng: q.lng, vans: { count: 2, size: a.vans.size, names: [] } });
    if (a.depot.name === 'Warehouse') a.depot.name = 'Warehouse 1';
    Area.setTool('move');
    commit();
    S.map.pulse(q, Theme.c.primary, 900);
    toast(`Warehouse ${n} added with 2 vans. Customers now go to their nearest warehouse.`, 'good', 4500);
    Area.scrollTo('#arWarehouse');
  },
  removeWh(uid) {
    const a = S.area, hb = (a.hubs || []).find(x => x.uid === uid); if (!hb) return;
    a.hubs = a.hubs.filter(x => x.uid !== uid);
    a.customers.forEach(c => { if (c.wh === uid) c.wh = ''; });
    commit();
    toastAction(`Removed ${hb.name}.`, 'Undo', undo);
  },
  addAt(p) {
    const a = S.area;
    if (Geo.Roads.status === 'ready' && !Geo.Roads.covers(p)) { toast('That spot is outside the delivery area (dashed circle). Make the area bigger below the map settings.', 'bad', 4500); return; }
    const s = Geo.Roads.snap(p);
    const n = a.customers.length + 1;
    const c = { uid: uid(), name: 'Customer ' + n, icon: 'home', lat: s.lat, lng: s.lng, size: 'M', anytime: true, from: '10:00', to: '12:00', urgent: false };
    a.customers.push(c);
    commit();
    Area.select(c.uid, false, true);
    S.map.pulse(c, Theme.c.primary, 700);
  },
  placeAt(id, p) {
    const c = S.area.customers.find(x => x.uid === id);
    Area.placing = null;
    if (!c) return;
    if (Geo.Roads.status === 'ready' && !Geo.Roads.covers(p)) { toast('That spot is outside the delivery area.', 'bad'); Area.placing = id; return; }
    const s = Geo.Roads.snap(p); c.lat = s.lat; c.lng = s.lng;
    commit(); Area.select(c.uid);
    toast(`${c.name} placed.`, 'good');
  },
  remove(id) {
    const a = S.area, c = a.customers.find(x => x.uid === id);
    if (!c) return;
    a.customers = a.customers.filter(x => x.uid !== id);
    if (Area.selected === id) Area.selected = null;
    commit();
    toastAction(`Removed ${c.name}.`, 'Undo', undo);
  },
  select(id, scroll, openEditor) {
    Area.selected = id;
    Area.open = id;
    Area.renderList();
    S.map.requestDraw();
    if (id && scroll) Area.scrollTo(`[data-cid="${id}"]`);
    if (id && openEditor) setTimeout(() => { const inp = $(`[data-cid="${id}"] input[name="cname"]`); if (inp) { inp.focus(); inp.select(); } }, 30);
  },
  scrollTo(sel) { const el = $(sel, $('#panel')); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); },
  status(text) {
    Area.statusText = text || '';
    const el = $('#arStreets'); if (el) el.innerHTML = Area.streetsHTML();
    const b = $('#mapBusy');
    if (b) { b.hidden = !text; b.textContent = text || ''; }
  },
  streetsHTML() {
    const R = Geo.Roads, a = S.area;
    if (Area.statusText) return `<span class="dotlive"></span> ${esc(Area.statusText)}`;
    if (R.status === 'ready') return `${ICON.check} <span>Streets loaded${R.source === 'saved' ? ' (saved copy)' : ''}. Routes follow the roads.</span>`;
    if (R.status === 'loading') return `<span class="dotlive"></span> Loading streets…`;
    if (a && a.streets === false) return `<span>Simple map: distances are straight lines.</span> <button class="linkbtn" type="button" data-act="streets-on">Use real streets</button>`;
    if (R.status === 'failed') return `${ICON.warn} <span>Streets couldn't load${navigator.onLine === false ? ' (you are offline)' : ''}. Distances are straight lines for now.</span> <button class="linkbtn" type="button" data-act="retry">Try again</button>`;
    return '';
  },
  dom() {
    const w = h('div', { class: 'page' });
    w.innerHTML = `
      <header class="page-h"><span class="stepno">1</span><div><h1>Your area</h1><p>Put your warehouse and customers on the map. Drag anything to move it.</p></div></header>
      <div class="streets" id="arStreets"></div>
      <section class="card" id="arWarehouse">
        <div class="card-h">${svgIcon('warehouse', 'ic-ink')}<h2>Warehouses and vans</h2></div>
        <div id="arWhList" class="whlist"></div>
        <button class="btn block" type="button" id="arAddWh">${ICON.plus} Add another warehouse</button>
        <p class="hint" id="arWhHint"></p>
      </section>
      <section class="card">
        <div class="card-h">${svgIcon('truck', 'ic-ink')}<h2>Working hours</h2></div>
        <div class="field"><div class="row-2 tight"><select id="arOpen" aria-label="Start"></select><select id="arClose" aria-label="End"></select></div></div>
      </section>
      <section class="card">
        <div class="card-h">${svgIcon('home', 'ic-ink')}<h2>Customers <span class="count" id="arCount"></span></h2></div>
        <div class="row-3" id="arAdd">
          <button class="btn" type="button" id="arAddMap">${ICON.plus} Add on map</button>
          <button class="btn" type="button" id="arSamples">${ICON.sparkle} Add nearby places</button>
          <button class="btn" type="button" id="arPaste">${ICON.paste} Paste a list</button>
        </div>
        <div id="arList" class="clist"></div>
      </section>
      <section class="card quiet">
        <div class="card-h"><h2>Delivery area size</h2></div>
        <div id="arSize"></div>
        <p class="hint" id="arSizeHint"></p>
      </section>
      <div id="arIssues"></div>
      <div class="page-foot"><button class="btn primary big block" type="button" id="arNext">Next: plan the routes ${ICON.arrow}</button></div>`;
    const q = s => $(s, w);
    q('#arAddWh').onclick = () => { Area.setTool(Area.tool === 'addWh' ? 'move' : 'addWh'); };
    q('#arOpen').onchange = e => { S.area.hours.open = e.target.value; commit(); };
    q('#arClose').onchange = e => { S.area.hours.close = e.target.value; commit(); };
    q('#arAddMap').onclick = () => { Area.setTool(Area.tool === 'add' ? 'move' : 'add'); };
    q('#arSamples').onclick = () => {
      const n = addSamples(S.settings.expert ? 20 : 12);
      commit(); fitArea();
      toast(n ? `Added ${n} customers from places nearby. Change any of them below.` : 'No more places found nearby.', n ? 'good' : 'bad');
    };
    q('#arPaste').onclick = () => Importer.open();
    q('#arNext').onclick = () => go('plan');
    w.addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'retry') loadStreets();
      if (b.dataset.act === 'streets-on') { S.area.streets = true; commit(); loadStreets(); }
    });
    return w;
  },
  setTool(t) {
    Area.tool = t; Area.placing = null;
    const tb = $('#mapTools');
    if (tb) $$('[data-tool]', tb).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === t)));
    const ab = $('#arAddMap'); if (ab) ab.classList.toggle('armed', t === 'add');
    const wb = $('#arAddWh'); if (wb) wb.classList.toggle('armed', t === 'addWh');
    if (t === 'add') toast('Click the map wherever a customer is. Press Move when you are done.', '', 3500);
    if (t === 'addWh') toast('Click the map where the new warehouse is.', '', 3500);
    if (t === 'remove') toast('Click a customer on the map to remove it.', '', 3000);
    S.map.requestDraw();
  },
  render() {
    if (S.page !== 'area' || !$('#arNext')) return;
    const a = S.area;
    $('#arStreets').innerHTML = Area.streetsHTML();
    Area.renderWh();
    const open = mins(a.hours.open), close = mins(a.hours.close);
    $('#arOpen').innerHTML = timeOpts(300, 840, open);
    $('#arClose').innerHTML = timeOpts(open + 60, 1410, close);
    $('#arSize').replaceChildren(seg(Object.entries(Geo.SIZES).map(([v, o]) => ({ v, label: o.label })), a.size, v => {
      if (v === S.area.size) return;
      S.area.size = v; S.area.center = { lat: S.area.depot.lat, lng: S.area.depot.lng }; commit(); loadStreets(); fitArea();
    }, 'Delivery area size'));
    $('#arSizeHint').textContent = `Streets are loaded for ${Geo.SIZES[a.size].note}.`;
    $('#arSamples').disabled = Geo.Roads.status === 'loading';
    $('#arAddMap').classList.toggle('armed', Area.tool === 'add');
    Area.renderList();
    Area.renderIssues();
    Area.renderTools();
  },
  renderWh() {
    const box = $('#arWhList'); if (!box) return;
    if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    const a = S.area, W = warehouses(a), multi = W.length > 1;
    const placed = a.customers.filter(c => c.lat != null);
    box.innerHTML = '';
    W.forEach((w, k) => {
      const first = k === 0, n = multi ? placed.filter(c => whIndexOf(a, c) === k).length : placed.length;
      const b = h('div', { class: 'whb' + (multi ? ' multi' : ''), 'data-wh': w.uid });
      b.innerHTML = `
        <div class="whb-h">${multi ? `<span class="whno" style="background:${whColor(k)}">${k + 1}</span>` : ''}<label class="field grow"><span class="lbl">${multi ? 'Warehouse name' : 'Name'}</span><input type="text" maxlength="40" ${first ? 'id="arDepotName"' : ''} name="whname"></label></div>
        <div class="field"><span class="lbl">Vans</span><div class="stepper"><button type="button" ${first ? 'id="arVanMinus"' : ''} data-a="minus" aria-label="One van fewer">${ICON.minus}</button><output ${first ? 'id="arVanN"' : ''}>${w.vans.count}</output><button type="button" ${first ? 'id="arVanPlus"' : ''} data-a="plus" aria-label="One more van">${ICON.plus}</button></div></div>
        <div class="field"><span class="lbl">Van size</span><div data-a="size"></div></div>
        <p class="hint">${multi ? `${n} customer${n === 1 ? '' : 's'} · ` : ''}each ${VANS[w.vans.size].label.toLowerCase()} van carries about ${Math.round(VANS[w.vans.size].cap / PARCEL.M.units)} medium parcels${first && !multi ? '. Vans start and finish here; drag the dark square on the map to move it' : ''}.</p>
        ${first ? '' : `<button class="btn sm quiet danger" type="button" data-a="remove">${ICON.trash} Remove this warehouse</button>`}`;
      const inp = $('input[name="whname"]', b); inp.value = w.name;
      inp.addEventListener('change', () => { const v = inp.value.trim() || ('Warehouse ' + (k + 1)); if (first) a.depot.name = v; else w.hub.name = v; commit(); });
      $('[data-a="minus"]', b).onclick = () => { if (w.vans.count > 1) { w.vans.count--; commit(); } };
      $('[data-a="plus"]', b).onclick = () => { if (w.vans.count < 20) { w.vans.count++; commit(); } };
      $('[data-a="size"]', b).append(seg(Object.entries(VANS).map(([v, o]) => ({ v, label: o.label })), w.vans.size, v => { w.vans.size = v; commit(); }, 'Van size'));
      const rm = $('[data-a="remove"]', b); if (rm) rm.onclick = () => Area.removeWh(w.uid);
      box.append(b);
    });
    $('#arWhHint').textContent = multi ? `Each warehouse has its own vans. Customers go to their nearest warehouse unless you pick one for them. The shaded circles (${helpKm()} km) show where a warehouse helps out after a breakdown.` : 'Have more than one warehouse? Add it here, then click its spot on the map.';
    $('#arAddWh').classList.toggle('armed', Area.tool === 'addWh');
  },
  renderTools() {
    const tb = $('#mapTools');
    if (!tb || S.page !== 'area') return;
    if (!$('[data-tool]', tb)) {
      tb.innerHTML = `<div class="toolbar" role="toolbar" aria-label="Map tools">
        <button type="button" data-tool="move" title="Move things on the map">${ICON.hand}<span>Move</span></button>
        <button type="button" data-tool="add" title="Click the map to add a customer">${ICON.plus}<span>Add</span></button>
        <button type="button" data-tool="remove" title="Click a customer to remove it">${ICON.trash}<span>Remove</span></button>
        <i class="sep"></i>
        <button type="button" id="tbUndo" title="Undo">${ICON.undo}</button>
        <button type="button" id="tbRedo" title="Redo">${ICON.redo}</button></div>`;
      $$('[data-tool]', tb).forEach(b => b.onclick = () => Area.setTool(b.dataset.tool));
      $('#tbUndo', tb).onclick = undo; $('#tbRedo', tb).onclick = redo;
    }
    $$('[data-tool]', tb).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === Area.tool)));
    $('#tbUndo', tb).disabled = !Hist.past.length; $('#tbRedo', tb).disabled = !Hist.future.length;
  },
  renderList() {
    const list = $('#arList'); if (!list) return;
    const a = S.area;
    $('#arCount').textContent = a.customers.length ? a.customers.length : '';
    if (!a.customers.length) {
      list.innerHTML = `<div class="empty-cta"><p><b>No customers yet.</b></p><p>Press <b>Add nearby places</b> to try it with real shops around you, or <b>Add on map</b> and click where each customer is.</p></div>`;
      return;
    }
    const keep = document.activeElement && list.contains(document.activeElement) ? document.activeElement.name : null;
    list.innerHTML = '';
    a.customers.forEach((c, i) => {
      const open = Area.open === c.uid;
      const row = h('div', { class: 'crow' + (open ? ' open' : '') + (Area.selected === c.uid ? ' sel' : ''), 'data-cid': c.uid });
      const head = h('button', { type: 'button', class: 'crow-h', 'aria-expanded': String(open) });
      head.innerHTML = `<span class="cic">${svgIcon(c.icon || 'home')}</span>
        <span class="ctext"><b>${esc(c.name)}</b><small>${PARCEL[c.size || 'M'].label} parcel · ${c.anytime ? 'Any time' : fmt.time(mins(c.from)) + ' – ' + fmt.time(mins(c.to))}${c.urgent ? ' · <span class="urg">' + svgIcon('bolt') + 'Urgent</span>' : ''}${multiWh(a) && c.lat != null ? ' · ' + esc(whName(whIndexOf(a, c))) : ''}</small></span>
        ${c.lat == null ? '<span class="badge late">not on map</span>' : ''}<span class="chev">${ICON.chevron}</span>`;
      head.onclick = () => {
        if (Area.open === c.uid) { Area.open = null; Area.renderList(); return; }
        Area.select(c.uid);
        if (c.lat != null) { const sp = S.map.toScreen(Geo.merc(c.lat, c.lng)); const { w, h: hh } = S.map.size(); if (sp.x < 30 || sp.y < 60 || sp.x > w - 30 || sp.y > hh - 30) { S.map.view.cx = Geo.merc(c.lat, c.lng).x; S.map.view.cy = Geo.merc(c.lat, c.lng).y; S.map.requestDraw(); } }
      };
      row.append(head);
      if (open) row.append(Area.editor(c));
      list.append(row);
    });
    if (keep && Area.open) { const el = $(`[data-cid="${Area.open}"] [name="${keep}"]`, list); if (el) el.focus(); }
  },
  editor(c) {
    const a = S.area;
    const ed = h('div', { class: 'ced' });
    const name = h('input', { type: 'text', name: 'cname', maxlength: '50', value: c.name, 'aria-label': 'Customer name' });
    name.addEventListener('change', () => { c.name = name.value.trim() || 'Customer'; commit(); });
    const types = h('div', { class: 'types', role: 'group', 'aria-label': 'Type of place' });
    for (const t of CUSTOMER_TYPES) {
      const b = h('button', { type: 'button', 'aria-pressed': String((c.icon || 'home') === t.id), title: t.label });
      b.innerHTML = svgIcon(t.id) + `<span>${t.label}</span>`;
      b.onclick = () => { c.icon = t.id; commit(); };
      types.append(b);
    }
    const size = seg(Object.entries(PARCEL).map(([v, o]) => ({ v, label: o.label, title: o.hint })), c.size || 'M', v => { c.size = v; commit(); }, 'Parcel size');
    const when = seg([{ v: 'any', label: 'Any time' }, { v: 'slot', label: 'Between…' }], c.anytime ? 'any' : 'slot', v => {
      c.anytime = v === 'any';
      if (!c.anytime && mins(c.to) <= mins(c.from)) { c.from = '10:00'; c.to = '12:00'; }
      commit();
    }, 'Delivery time');
    const open = mins(a.hours.open), close = mins(a.hours.close);
    const times = h('div', { class: 'row-2 tight' });
    if (!c.anytime) {
      const f = h('select', { name: 'cfrom', 'aria-label': 'From' }); f.innerHTML = timeOpts(open, close - 30, mins(c.from));
      const t = h('select', { name: 'cto', 'aria-label': 'To' }); t.innerHTML = timeOpts(mins(c.from) + 30, close, mins(c.to));
      f.onchange = () => { c.from = f.value; if (mins(c.to) <= mins(c.from)) c.to = hm(Math.min(close, mins(c.from) + 60)); commit(); };
      t.onchange = () => { c.to = t.value; commit(); };
      times.append(f, t);
    }
    const urg = h('label', { class: 'switch' });
    urg.innerHTML = `<span class="txt"><b>Urgent</b><small>Being late here counts three times as much</small></span>`;
    const ui = h('input', { type: 'checkbox', name: 'curgent' }); ui.checked = !!c.urgent; ui.onchange = () => { c.urgent = ui.checked; commit(); };
    urg.append(ui);
    let whField = null;
    if (multiWh(a)) {
      const sel = h('select', { name: 'cwh', 'aria-label': 'Delivered from' });
      const near = c.lat != null ? whName(nearestWh(a, c)) : '';
      sel.innerHTML = `<option value="">Nearest warehouse${near ? ' (' + esc(near) + ')' : ''}</option>` + warehouses(a).map(w => `<option value="${esc(w.uid)}">${esc(w.name)}</option>`).join('');
      sel.value = c.wh && warehouses(a).some(w => w.uid === c.wh) ? c.wh : '';
      sel.onchange = () => { c.wh = sel.value; commit(); };
      whField = h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Delivered from'), sel);
    }
    const foot = h('div', { class: 'row-2 tight' });
    if (c.lat == null) {
      const pl = h('button', { class: 'btn sm', type: 'button' }); pl.innerHTML = ICON.pin + ' Place on map';
      pl.onclick = () => { Area.placing = c.uid; Area.tool = 'move'; Area.renderTools(); toast(`Click the map where ${c.name} is.`, '', 4000); S.map.requestDraw(); };
      foot.append(pl);
    } else foot.append(h('span'));
    const rm = h('button', { class: 'btn sm quiet danger', type: 'button' }); rm.innerHTML = ICON.trash + ' Remove';
    rm.onclick = () => Area.remove(c.uid);
    foot.append(rm);
    ed.append(
      h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'Name'), name),
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Type of place'), types),
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Parcel size'), size),
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Deliver'), when, times),
      ...(whField ? [whField] : []), urg, foot);
    return ed;
  },
  renderIssues() {
    const box = $('#arIssues'); if (!box) return;
    const issues = validate(S.area);
    box.innerHTML = '';
    if (issues.length) {
      const card = h('section', { class: 'issues' });
      for (const it of issues) {
        const row = h('div', { class: 'issue ' + it.level });
        row.innerHTML = `${it.level === 'error' ? ICON.warn : ICON.help}<span>${esc(it.text)}</span>`;
        if (it.fix) { const b = h('button', { class: 'btn sm', type: 'button' }, it.fix.label); b.onclick = it.fix.fn; row.append(b); }
        card.append(row);
      }
      box.append(card);
    }
    $('#arNext').disabled = issues.some(i => i.level === 'error');
  }
};
function timeOpts(from, to, sel) {
  let out = '';
  for (let m = Math.ceil(from / 30) * 30; m <= to; m += 30) out += `<option value="${hm(m)}"${Math.abs(m - sel) < 15 ? ' selected' : ''}>${fmt.time(m)}</option>`;
  return out;
}
Bus.on('area', () => { if (S.page === 'area') Area.render(); S.map && S.map.requestDraw(); });
Bus.on('roads', () => { if (S.page === 'area') { Area.renderIssues(); S.map.requestDraw(); } });
Geo.Roads.on(() => { if (S.page === 'area') Area.status(Area.statusText); });

/* ===================== Paste a list (from Excel / Google Sheets / CSV) ===================== */
const Importer = {
  template: 'Name\tAddress\tParcel\tFrom\tTo\tUrgent\nSharma Stores\t100 Feet Road, Indiranagar, Bengaluru\tMedium\t10:00\t12:00\tno\nCity Clinic\t12.9716, 77.6412\tSmall\tany\t\tyes\nGreen Valley School\t\tLarge\t14:00\t15:00\tno\n',
  open() {
    const body = h('div', { class: 'importer' });
    body.innerHTML = `
      <p class="lead">Copy rows from Excel or Google Sheets and paste them below. The first row should hold the column names.</p>
      <div class="cols">
        <div><b>Name</b><small>required</small></div><div><b>Address</b><small>or "latitude, longitude"</small></div>
        <div><b>Parcel</b><small>Small, Medium or Large</small></div><div><b>From / To</b><small>e.g. 10:00 and 12:00, or "any"</small></div><div><b>Urgent</b><small>yes or no</small></div>
      </div>
      <textarea id="imText" rows="8" placeholder="Paste here"></textarea>
      <div class="row-3 tight">
        <button class="btn sm" type="button" id="imSample">Fill in an example</button>
        <label class="btn sm" for="imFile">${ICON.file} Open a CSV file</label><input type="file" id="imFile" accept=".csv,.tsv,.txt,text/csv" hidden>
        <span id="imTpl"></span>
      </div>
      <div id="imPreview"></div>
      <div class="row-2 tight"><span></span><button class="btn primary" type="button" id="imAdd" disabled>Add customers</button></div>`;
    const md = openModal('Paste a list of customers', body, { cls: 'wide' });
    const q = s => $(s, body);
    q('#imTpl').append(...exportButtons('saffronroute-customers.csv', () => Importer.template.replace(/\t/g, ','), 'template', 'text/csv'));
    let rows = [];
    const update = () => { rows = Importer.parse(q('#imText').value); Importer.preview(q('#imPreview'), rows); q('#imAdd').disabled = !rows.length; q('#imAdd').textContent = rows.length ? `Add ${rows.length} customer${rows.length > 1 ? 's' : ''}` : 'Add customers'; };
    q('#imText').addEventListener('input', update);
    q('#imSample').onclick = () => { q('#imText').value = Importer.template; update(); };
    q('#imFile').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(t => { q('#imText').value = t; update(); }); };
    q('#imAdd').onclick = async () => {
      q('#imAdd').disabled = true;
      const added = await Importer.add(rows, msg => { q('#imAdd').textContent = msg; });
      md.close();
      const lost = added.filter(c => c.lat == null).length;
      fitArea();
      toast(`Added ${added.length} customer${added.length === 1 ? '' : 's'}.${lost ? ` ${lost} could not be found on the map; use "Place" next to ${lost > 1 ? 'them' : 'it'}.` : ''}`, lost ? '' : 'good', 6000);
    };
  },
  parse(text) {
    const lines = String(text).replace(/\r/g, '').split('\n').filter(l => l.trim());
    if (lines.length < 2) return [];
    const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
    const split = l => {
      if (sep !== ',') return l.split(sep).map(s => s.trim());
      const out = []; let cur = '', q = false;
      for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur.trim()); cur = ''; } else cur += ch; }
      out.push(cur.trim()); return out;
    };
    const head = split(lines[0]).map(s => s.toLowerCase());
    const col = re => head.findIndex(x => re.test(x));
    const ci = { name: col(/name|customer|shop/), addr: col(/addr|location|place/), lat: col(/^lat/), lng: col(/^(lng|lon|long)/), size: col(/parcel|size|package/), from: col(/from|start|open|earliest/), to: col(/^to$|until|end|latest|close/), urg: col(/urgent|priority/) };
    if (ci.name < 0) ci.name = 0;
    const rows = [];
    for (const l of lines.slice(1)) {
      const v = split(l);
      const name = (v[ci.name] || '').trim();
      if (!name) continue;
      const r = { name, address: ci.addr >= 0 ? v[ci.addr] || '' : '' };
      const ll = r.address.match(/^\s*(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)\s*$/);
      if (ci.lat >= 0 && ci.lng >= 0 && v[ci.lat] && v[ci.lng]) { r.lat = +v[ci.lat]; r.lng = +v[ci.lng]; }
      else if (ll) { r.lat = +ll[1]; r.lng = +ll[2]; r.address = ''; }
      const sz = (ci.size >= 0 ? v[ci.size] || '' : '').toLowerCase();
      r.size = /^s|small/.test(sz) ? 'S' : /^l|large|big/.test(sz) ? 'L' : /^\d+(\.\d+)?$/.test(sz) ? (+sz <= 3 ? 'S' : +sz <= 7 ? 'M' : 'L') : 'M';
      const tf = ci.from >= 0 ? Importer.time(v[ci.from]) : null, tt = ci.to >= 0 ? Importer.time(v[ci.to]) : null;
      if (tf != null && tt != null && tt > tf) { r.anytime = false; r.from = hm(tf); r.to = hm(tt); } else r.anytime = true;
      r.urgent = ci.urg >= 0 && /^(y|yes|true|1|urgent|high)/i.test(v[ci.urg] || '');
      rows.push(r);
    }
    return rows;
  },
  time(s) {
    s = String(s || '').trim().toLowerCase();
    const m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/);
    if (!m) return null;
    let hh = +m[1]; const mm = +(m[2] || 0);
    if (m[3] === 'pm' && hh < 12) hh += 12;
    if (m[3] === 'am' && hh === 12) hh = 0;
    return hh > 23 || mm > 59 ? null : hh * 60 + mm;
  },
  preview(box, rows) {
    if (!rows.length) { box.innerHTML = '<p class="hint">Nothing recognised yet. Make sure the first row has column names such as Name and Address.</p>'; return; }
    box.innerHTML = `<div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Where</th><th>Parcel</th><th>Deliver</th><th>Urgent</th></tr></thead><tbody>${rows.slice(0, 50).map(r =>
      `<tr><td>${esc(r.name)}</td><td>${r.lat != null ? 'map point' : r.address ? esc(r.address.slice(0, 40)) : '<span class="muted">place by hand</span>'}</td><td>${PARCEL[r.size].label}</td><td>${r.anytime ? 'Any time' : fmt.time(mins(r.from)) + '–' + fmt.time(mins(r.to))}</td><td>${r.urgent ? 'Yes' : ''}</td></tr>`).join('')}</tbody></table></div>${rows.length > 50 ? `<p class="hint">and ${rows.length - 50} more</p>` : ''}`;
  },
  async add(rows, progress) {
    const a = S.area, added = [];
    let i = 0;
    for (const r of rows) {
      i++;
      const c = { uid: uid(), name: r.name, icon: /clinic|hospital|pharma|medical/i.test(r.name) ? 'health' : /school|college/i.test(r.name) ? 'school' : /store|shop|mart|bakery/i.test(r.name) ? 'shop' : /office|ltd|pvt|bank/i.test(r.name) ? 'office' : /cafe|restaurant|hotel|kitchen/i.test(r.name) ? 'food' : 'home',
        size: r.size, anytime: r.anytime, from: r.from || '10:00', to: r.to || '12:00', urgent: r.urgent, lat: null, lng: null };
      let p = r.lat != null ? { lat: r.lat, lng: r.lng } : null;
      if (!p && r.address) {
        progress(`Finding addresses… ${i} of ${rows.length}`);
        try { const res = await Geo.Places.search(r.address, a.depot); if (res[0] && Geo.haversine(a.depot, res[0]) < 40) p = res[0]; } catch (e) { /* offline */ }
        await new Promise(res => setTimeout(res, 350));
      }
      if (p) { const s = Geo.Roads.snap(p); c.lat = s.lat; c.lng = s.lng; }
      a.customers.push(c); added.push(c);
    }
    commit();
    return added;
  }
};
