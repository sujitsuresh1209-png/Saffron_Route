/* SaffronRoute engine: VRPTW model, construction heuristics, metaheuristics,
   dynamic re-optimization helpers and a job runtime used by the Web Worker.
   No dependencies. Works in the browser (global VRP) and in Node (module.exports). */
(function (root) {
'use strict';

const now = (typeof performance !== 'undefined' && performance.now)
  ? () => performance.now() : () => Date.now();

/* ---------------- Random numbers (seeded, reproducible) ---------------- */
function rngFrom(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(rng) {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/* ---------------- Time and traffic ---------------- */
const DAY_OPEN = 480;   // 08:00
const DAY_CLOSE = 1200; // 20:00

// Multiplier on travel time for a leg that departs at minute t.
// Midday peak around 13:00 (+80%) and evening peak around 18:15 (+60%).
function rushFactor(t) {
  const a = 0.8 * Math.exp(-Math.pow((t - 780) / 55, 2));
  const b = 0.6 * Math.exp(-Math.pow((t - 1095) / 45, 2));
  return 1 + a + b;
}

/* ---------------- Instances ---------------- */
function labelFor(c) { return c.name ? String(c.name) : (c.urgent ? 'U' : 'C') + c.id; }

function makeInstance(spec) {
  const inst = {
    name: spec.name || 'Scenario',
    kind: spec.kind || 'city',
    depot: Object.assign({}, spec.depot),
    customers: spec.customers.map(c => {
      const o = Object.assign({ priority: false, urgent: false, cancelled: false }, c);
      o.label = labelFor(o);
      return o;
    }),
    K: spec.K,
    capacity: spec.capacity,
    speed: spec.speed,
    rush: !!spec.rush,
    rushSince: spec.rushSince == null ? -1e9 : spec.rushSince,
    meta: Object.assign({}, spec.meta || {}),
    // Several warehouses: vans[i] = { home: node of its warehouse, grp: warehouse index, cap }.
    vans: spec.vans ? spec.vans.map(v => ({ home: v.home || 0, grp: v.grp || 0, cap: v.cap || spec.capacity })) : null
  };
  // Optional road distance matrix (km), row-major over [depot, customers...].
  inst.pk = inst.customers.some(c => c.pickup);
  const N0 = inst.customers.length + 1;
  if (spec.dist && spec.dist.length === N0 * N0) inst.road = Float64Array.from(spec.dist);
  return prepare(inst);
}

function prepare(inst) {
  const pts = [inst.depot].concat(inst.customers);
  const N = pts.length;
  if (inst.road && inst.road.length === N * N) {
    inst.N = N; inst.n = N - 1; inst.D = inst.road;
    return inst;
  }
  inst.road = null;
  const D = new Float64Array(N * N);
  for (let i = 0; i < N; i++) {
    for (let j = i + 1; j < N; j++) {
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
      D[i * N + j] = d; D[j * N + i] = d;
    }
  }
  inst.N = N; inst.n = N - 1; inst.D = D;
  return inst;
}

function specOf(inst) {
  return {
    name: inst.name, kind: inst.kind, depot: Object.assign({}, inst.depot),
    customers: inst.customers.map(c => {
      const o = Object.assign({}, c);
      delete o.label;
      o.priority = !!c.priority; o.urgent = !!c.urgent; o.cancelled = !!c.cancelled;
      return o;
    }),
    K: inst.K, capacity: inst.capacity, speed: inst.speed,
    rush: inst.rush, rushSince: inst.rushSince, meta: Object.assign({}, inst.meta), vans: inst.vans ? inst.vans.map(v => Object.assign({}, v)) : null,
    dist: inst.road ? Array.from(inst.road) : null
  };
}

// `row` (optional) gives road distances from the new customer to every
// existing node [depot, customers...]; without it the matrix falls back to
// straight lines for everyone.
function addCustomer(inst, c, row) {
  let maxId = 0;
  for (const x of inst.customers) maxId = Math.max(maxId, x.id);
  const o = Object.assign({ priority: false, urgent: false, cancelled: false }, c);
  o.id = c.id != null ? c.id : maxId + 1;
  o.label = labelFor(o);
  const oldN = inst.customers.length + 1;
  if (inst.road && row && row.length >= oldN) {
    const N = oldN + 1, R = new Float64Array(N * N);
    for (let i = 0; i < oldN; i++) for (let j = 0; j < oldN; j++) R[i * N + j] = inst.road[i * oldN + j];
    for (let i = 0; i < oldN; i++) { R[i * N + oldN] = row[i]; R[oldN * N + i] = row[i]; }
    inst.road = R;
  } else inst.road = null;
  inst.customers.push(o);
  prepare(inst);
  return inst.customers.length; // node index
}

function activeCount(inst) {
  let n = 0;
  for (const c of inst.customers) if (!c.cancelled && !c.pickup && !c.isDepot) n++;
  return n;
}

// Warehouse of van i (several warehouses) and the route fields that follow from it.
function vanInfo(inst, i) { return (inst.vans && inst.vans[i]) || { home: 0, grp: 0, cap: inst.capacity }; }
function capOf(inst, r) { return r.cap || inst.capacity; }
function grpOf(inst, node) { const c = inst.customers[node - 1]; return c && c.grp ? c.grp : 0; }
function newRoute(inst, i, seq) { const v = vanInfo(inst, i); return { seq: seq || [], earliest: 0, locked: 0, closed: false, broken: false, home: v.home, grp: v.grp, cap: v.cap }; }
// Fill in the warehouse of every route that does not know it yet (plans read back from storage).
function withHomes(inst, sol) {
  sol.routes.forEach((r, i) => {
    if (r.home != null && r.cap) return;
    const v = r.tripOf != null && sol.routes[r.tripOf] ? sol.routes[r.tripOf] : vanInfo(inst, i);
    r.home = v.home || 0; r.grp = v.grp || 0; r.cap = v.cap || inst.capacity;
  });
  return sol;
}

// Vans leave the depot just in time for their first window (never before
// `earliest`, which dispatch sets to the current time for vans still waiting).
function routeStart(inst, route) {
  const base = Math.max(inst.depot.open, route.earliest || 0);
  if (!route.seq.length) return base;
  const c = inst.customers[route.seq[0] - 1];
  let tt = inst.D[(route.home || 0) * inst.N + route.seq[0]] / inst.speed;
  const guess = c.ready - tt;
  if (inst.rush && guess >= inst.rushSince) tt *= rushFactor(guess);
  return Math.max(base, Math.floor(c.ready - tt * 1.02));
}

function travelTime(inst, a, b, t) {
  let tt = inst.D[a * inst.N + b] / inst.speed;
  if (inst.rush && t >= inst.rushSince) tt *= rushFactor(t);
  return tt;
}

/* Scenario generator modelled on Solomon's classes:
   layout R (random), C (clustered), RC (mixed); windows tight or loose.
   Tight windows are built the way Solomon built his clustered sets: around a
   hidden, feasible set of sweep tours, so a tidy on-time plan always exists. */
function generate(opts) {
  const o = Object.assign({
    n: 30, K: 6, capacity: 60, layout: 'R', windows: 'tight', seed: 7,
    size: 30, speedKmh: 30, priorityShare: 0.15
  }, opts || {});
  const rng = rngFrom(o.seed);
  const S = o.size;
  const depot = { x: S / 2, y: S / 2, open: DAY_OPEN, close: DAY_CLOSE };
  const speed = o.speedKmh / 60;
  const nClusters = Math.max(3, Math.min(7, Math.round(o.n / 12)));
  const centers = [];
  for (let k = 0; k < nClusters; k++) {
    centers.push({ x: S * (0.12 + 0.76 * rng()), y: S * (0.12 + 0.76 * rng()) });
  }
  const pts = [];
  for (let i = 0; i < o.n; i++) {
    const clustered = o.layout === 'C' || (o.layout === 'RC' && rng() < 0.5);
    let x, y;
    if (clustered) {
      const c = centers[(rng() * centers.length) | 0];
      x = c.x + gauss(rng) * S * 0.05;
      y = c.y + gauss(rng) * S * 0.05;
    } else {
      x = S * (0.04 + 0.92 * rng());
      y = S * (0.04 + 0.92 * rng());
    }
    x = Math.round(Math.min(S - 0.4, Math.max(0.4, x)) * 100) / 100;
    y = Math.round(Math.min(S - 0.4, Math.max(0.4, y)) * 100) / 100;
    pts.push({ x, y, demand: 2 + ((rng() * 11) | 0), service: 5 + ((rng() * 6) | 0) });
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const center = new Array(o.n);
  if (o.windows === 'tight') {
    // Sweep the customers by angle into groups that fill a van, order each
    // group by nearest neighbour, then spread its arrival times over the day.
    const order = pts.map((p, i) => i).sort((a, b) =>
      Math.atan2(pts[a].y - depot.y, pts[a].x - depot.x) - Math.atan2(pts[b].y - depot.y, pts[b].x - depot.x));
    const total = pts.reduce((s, p) => s + p.demand, 0);
    const groupsN = Math.min(o.K, Math.max(2, Math.ceil(total / (o.capacity * 0.85))));
    const target = total / groupsN;
    const rot = (rng() * order.length) | 0;
    const rotated = order.slice(rot).concat(order.slice(0, rot));
    const groups = [[]];
    let acc = 0;
    for (const i of rotated) {
      if (acc + pts[i].demand > Math.min(o.capacity, target * 1.08) && groups[groups.length - 1].length && groups.length < groupsN) { groups.push([]); acc = 0; }
      groups[groups.length - 1].push(i); acc += pts[i].demand;
    }
    for (const g of groups) {
      const left = new Set(g), tour = [];
      let cur = depot;
      while (left.size) {
        let best = -1, bd = Infinity;
        for (const i of left) { const d = dist(cur, pts[i]); if (d < bd) { bd = d; best = i; } }
        tour.push(best); left.delete(best); cur = pts[best];
      }
      let t = DAY_OPEN; cur = depot;
      const arr = [];
      for (const i of tour) { t += dist(cur, pts[i]) / speed; arr.push(t); t += pts[i].service; cur = pts[i]; }
      const span = Math.max(1, arr[arr.length - 1] - DAY_OPEN);
      const avail = DAY_CLOSE - DAY_OPEN - 90 - dist(cur, depot) / speed;
      const f = Math.max(1, Math.min(3.5, avail / span));
      const offset = (rng() * 0.25) * Math.max(0, avail - span * f);
      tour.forEach((i, k) => { center[i] = DAY_OPEN + offset + (arr[k] - DAY_OPEN) * f + (rng() - 0.5) * 16; });
    }
  }
  const customers = pts.map((p, i) => {
    const t0 = dist(p, depot) / speed;
    let ready, due;
    if (o.windows === 'tight') {
      const w = 30 + rng() * 30;
      ready = Math.floor((center[i] - w / 2) / 5) * 5;
      due = Math.ceil((center[i] + w / 2) / 5) * 5;
    } else {
      const w = 120 + rng() * 120;
      const lo = DAY_OPEN + t0 + w / 2 + 10, hi = DAY_CLOSE - t0 - p.service - w / 2 - 10;
      const c = lo + rng() * Math.max(0, hi - lo);
      ready = Math.round((c - w / 2) / 5) * 5;
      due = Math.round((c + w / 2) / 5) * 5;
    }
    ready = Math.max(DAY_OPEN, ready);
    due = Math.min(Math.floor(DAY_CLOSE - t0 - p.service), Math.max(due, ready + 20));
    return { id: i + 1, x: p.x, y: p.y, demand: p.demand, ready, due, service: p.service, priority: false };
  });
  // An exact share of priority customers, chosen at random.
  const idx = customers.map((c, i) => i);
  for (let i = idx.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
  idx.slice(0, Math.round(o.n * o.priorityShare)).forEach(i => { customers[i].priority = true; });
  return makeInstance({
    name: `${o.layout}${o.windows === 'tight' ? '1' : '2'}-${o.n} · seed ${o.seed}`,
    kind: 'city', depot, customers, K: o.K, capacity: o.capacity, speed,
    meta: { layout: o.layout, windows: o.windows, seed: o.seed, size: S, speedKmh: o.speedKmh }
  });
}

/* Solomon format reader/writer (standard VRPTW benchmark text files). */
function parseSolomon(text) {
  const lines = String(text).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!lines.length) throw new Error('The file is empty.');
  const name = lines[0];
  let K = null, Q = null;
  const rows = [];
  let afterVehicle = false;
  for (const line of lines) {
    if (/^VEHICLE/i.test(line)) { afterVehicle = true; continue; }
    const nums = line.split(/\s+/).map(Number);
    if (afterVehicle && K == null && nums.length === 2 && nums.every(Number.isFinite)) {
      K = nums[0]; Q = nums[1]; continue;
    }
    if (nums.length === 7 && nums.every(Number.isFinite)) rows.push(nums);
  }
  if (K == null || Q == null) throw new Error('Could not find the VEHICLE NUMBER and CAPACITY line.');
  if (rows.length < 2) throw new Error('Could not find the customer table (7 numbers per row).');
  const d = rows[0];
  const depot = { x: d[1], y: d[2], open: d[4], close: d[5] };
  const customers = rows.slice(1).map(r => ({
    id: r[0], x: r[1], y: r[2], demand: r[3], ready: r[4], due: r[5], service: r[6]
  }));
  return makeInstance({ name, kind: 'solomon', depot, customers, K, capacity: Q, speed: 1, meta: { source: 'solomon' } });
}

function toSolomon(inst) {
  const pad = (v, w) => String(v).padStart(w);
  const num = v => Number.isInteger(v) ? v : Math.round(v * 100) / 100;
  const out = [];
  out.push(inst.name.replace(/[^A-Za-z0-9-]+/g, '_').replace(/_+/g, '_'));
  out.push('');
  out.push('VEHICLE');
  out.push('NUMBER     CAPACITY');
  out.push(pad(inst.K, 4) + pad(inst.capacity, 13));
  out.push('');
  out.push('CUSTOMER');
  out.push('CUST NO.  XCOORD.   YCOORD.    DEMAND   READY TIME  DUE DATE   SERVICE   TIME');
  out.push('');
  const scale = inst.kind === 'city' ? inst.speed : 1;
  const row = (id, x, y, dem, r, du, s) =>
    pad(id, 5) + pad(num(x), 11) + pad(num(y), 10) + pad(dem, 10) + pad(num(r), 12) + pad(num(du), 11) + pad(num(s), 10);
  const t = v => inst.kind === 'city' ? Math.round((v - DAY_OPEN) * scale * 100) / 100 : v;
  out.push(row(0, inst.depot.x, inst.depot.y, 0, t(inst.depot.open), t(inst.depot.close), 0));
  let id = 1;
  for (const c of inst.customers) {
    if (c.cancelled) continue;
    out.push(row(id++, c.x, c.y, c.demand, t(c.ready), t(c.due), Math.round(c.service * scale * 100) / 100));
  }
  return out.join('\n') + '\n';
}

/* ---------------- Cost model ---------------- */
const CITY_WEIGHTS = {
  perKm: 12, perVehicle: 900, perMin: 2.5,
  latePerMin: 30, latePerStop: 250, priorityMult: 3,
  overload: 400, balance: 0,
  maxVehicles: Infinity, limitPenalty: 20000, unassignedPenalty: 50000
};
const BENCH_WEIGHTS = {
  perKm: 1, perVehicle: 2000, perMin: 0,
  latePerMin: 200, latePerStop: 2000, priorityMult: 1,
  overload: 2000, balance: 0,
  maxVehicles: Infinity, limitPenalty: 20000, unassignedPenalty: 50000
};
function weightsFor(kind, overrides) {
  return Object.assign({}, kind === 'solomon' ? BENCH_WEIGHTS : CITY_WEIGHTS, overrides || {});
}

function emptyEval(start) {
  return { used: false, dist: 0, dur: 0, late: 0, lateW: 0, lateStops: 0, lateStopsW: 0,
    load: 0, over: 0, cost: 0, pen: 0, start, end: start };
}

// Largest load the van carries at any moment. Normally the parcels loaded at the warehouse;
// after a breakdown rescue the van also takes over parcels at a transfer stop.
function boardLoad(inst, seq) {
  const cust = inst.customers;
  let own = 0, fetch = null;
  for (const node of seq) {
    const c = cust[node - 1];
    if (c.pickup) continue;
    if (c.viaPickup) { fetch = fetch || {}; fetch[c.viaPickup] = (fetch[c.viaPickup] || 0) + c.demand; }
    else own += c.demand;
  }
  let board = own, max = own;
  for (const node of seq) {
    const c = cust[node - 1];
    if (c.pickup) { if (fetch && fetch[node]) { board += fetch[node]; if (board > max) max = board; } continue; }
    board -= c.demand;
  }
  return max;
}

// Evaluate one route. Soft time windows: service starts at arrival (after
// waiting for the window to open); arriving after `due` is lateness.
function evalRoute(inst, route, W) {
  const seq = route.seq;
  const start = routeStart(inst, route);
  if (seq.length === 0) return emptyEval(start);
  const D = inst.D, N = inst.N, cust = inst.customers, sp = inst.speed;
  const rush = inst.rush, rs = inst.rushSince;
  const home = route.home || 0;
  let t = start, prev = home, dist = 0, late = 0, lateW = 0, lateStops = 0, lateStopsW = 0, load = 0;
  for (let i = 0; i < seq.length; i++) {
    const node = seq[i];
    const d = D[prev * N + node];
    dist += d;
    let tt = d / sp;
    if (rush && t >= rs) tt *= rushFactor(t);
    t += tt;
    const c = cust[node - 1];
    if (t < c.ready) t = c.ready;
    if (t > c.due + 1e-9) {
      const m = t - c.due, w = c.priority ? W.priorityMult : 1;
      late += m; lateW += m * w; lateStops++; lateStopsW += w;
    }
    t += c.service;
    load += c.demand;
    prev = node;
  }
  const d = D[prev * N + home];
  dist += d;
  let tt = d / sp;
  if (rush && t >= rs) tt *= rushFactor(t);
  t += tt;
  if (t > inst.depot.close + 1e-9) { const m = t - inst.depot.close; late += m; lateW += m; }
  if (inst.pk) load = boardLoad(inst, seq);
  const over = Math.max(0, load - (route.cap || inst.capacity));
  const pen = W.latePerMin * lateW + W.latePerStop * lateStopsW + W.overload * over;
  return {
    used: true, dist, dur: t - start, late, lateW, lateStops, lateStopsW, load, over,
    pen, cost: W.perKm * dist + W.perMin * (t - start) + W.perVehicle + pen, start, end: t
  };
}

function globalTerms(evs, W, unassigned, ia, ea, ib, eb) {
  let used = 0, sum = 0, sum2 = 0;
  for (let i = 0; i < evs.length; i++) {
    const e = i === ia ? ea : (i === ib ? eb : evs[i]);
    if (e.used) { used++; sum += e.dur; sum2 += e.dur * e.dur; }
  }
  const sd = used > 1 ? Math.sqrt(Math.max(0, sum2 / used - (sum / used) * (sum / used))) : 0;
  let cost = (W.balance || 0) * sd;
  const cap = W.maxVehicles == null ? Infinity : W.maxVehicles;
  if (used > cap) cost += (used - cap) * W.limitPenalty;
  cost += (unassigned || 0) * W.unassignedPenalty;
  return { cost, sd, used };
}

function evaluate(inst, sol, W) {
  if (inst.vans) withHomes(inst, sol);
  const evs = sol.routes.map(r => evalRoute(inst, r, W));
  const ua = sol.unassigned ? sol.unassigned.length : 0;
  const g = globalTerms(evs, W, ua);
  const s = { cost: g.cost, dist: 0, dur: 0, late: 0, lateStops: 0, used: 0, over: 0, pen: 0, load: 0,
    unassigned: ua, balanceSd: g.sd, evs };
  for (const e of evs) {
    s.cost += e.cost; s.dist += e.dist; s.dur += e.dur; s.late += e.late;
    s.lateStops += e.lateStops; s.used += e.used ? 1 : 0; s.over += e.over; s.pen += e.pen; s.load += e.load;
  }
  s.n = activeCount(inst);
  s.onTime = s.n - s.lateStops - ua;
  s.feasible = s.late < 1e-6 && s.over === 0 && ua === 0;
  return s;
}

// Detailed timetable for display and for dispatch (vehicle positions, locks).
function schedule(inst, route) {
  const seq = route.seq;
  const start = routeStart(inst, route);
  const home = route.home || 0;
  const out = { start, end: start, stops: [], lastDepart: start, lateReturn: 0, home };
  if (!seq.length) return out;
  let t = start, prev = home, load = 0;
  for (const node of seq) {
    const depart = t;
    t += travelTime(inst, prev, node, t);
    const arrive = t;
    const c = inst.customers[node - 1];
    const begin = Math.max(arrive, c.ready);
    const late = Math.max(0, begin - c.due);
    t = begin + c.service;
    load += c.demand;
    out.stops.push({ node, from: prev, depart, arrive, begin, wait: begin - arrive, late, end: t, load });
    prev = node;
  }
  out.lastDepart = t;
  out.lastFrom = prev;
  t += travelTime(inst, prev, home, t);
  out.end = t;
  out.lateReturn = Math.max(0, t - inst.depot.close);
  return out;
}

/* Independent checker: recomputes everything from coordinates, without the
   distance matrix or the evaluator, and checks every customer is served once. */
function checkSolution(inst, sol) {
  const problems = [];
  const seen = new Map();
  const note = (node, where) => { seen.set(node, (seen.get(node) || 0) + 1); if (seen.get(node) === 2) problems.push(`${inst.customers[node - 1] ? inst.customers[node - 1].label : node} appears more than once (${where})`); };
  sol.routes.forEach((r, i) => r.seq.forEach(node => {
    if (node < 1 || node > inst.n) problems.push(`Van ${i + 1} has an unknown stop ${node}`);
    else note(node, `Van ${i + 1}`);
  }));
  (sol.unassigned || []).forEach(node => note(node, 'unassigned'));
  inst.customers.forEach((c, i) => {
    const node = i + 1, k = seen.get(node) || 0;
    if (c.cancelled && k) problems.push(`${c.label} was cancelled but is still planned`);
    if (c.isDepot) { if (k) problems.push(`${c.label} is a warehouse but is planned as a stop`); return; }
    if (!c.cancelled && k === 0) problems.push(`${c.label} is missing from the plan`);
  });
  let dist = 0, lateStops = 0, lateMin = 0, overload = 0;
  const pt = n => n === 0 ? inst.depot : inst.customers[n - 1];
  const NN = inst.customers.length + 1;
  const leg = (i, j) => {
    if (inst.road && inst.road.length === NN * NN) return inst.road[i * NN + j];
    const a = pt(i), b = pt(j);
    return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
  };
  for (const r of sol.routes) {
    if (!r.seq.length) continue;
    const home = r.home || 0;
    let t = routeStart(inst, r), prev = home, load = 0;
    for (const node of r.seq) {
      const b = pt(node);
      const d = leg(prev, node);
      dist += d;
      let tt = d / inst.speed;
      if (inst.rush && t >= inst.rushSince) tt *= rushFactor(t);
      t += tt;
      if (t < b.ready) t = b.ready;
      if (t > b.due + 1e-9) { lateStops++; lateMin += t - b.due; }
      t += b.service; load += b.demand; prev = node;
    }
    dist += leg(prev, home);
    if (inst.pk) load = boardLoad(inst, r.seq);
    overload += Math.max(0, load - (r.cap || inst.capacity));
  }
  return { ok: problems.length === 0, problems, dist, lateStops, lateMin, overload };
}

/* ---------------- Solutions ---------------- */
function emptyRoute() { return { seq: [], earliest: 0, locked: 0, closed: false, broken: false }; }
function cloneSol(sol) {
  return {
    routes: sol.routes.map(r => ({ seq: r.seq.slice(), earliest: r.earliest || 0, locked: r.locked || 0,
      closed: !!r.closed, broken: !!r.broken, brokenAt: r.brokenAt || null, tripOf: r.tripOf == null ? null : r.tripOf,
      home: r.home || 0, grp: r.grp || 0, cap: r.cap || 0 })),
    unassigned: (sol.unassigned || []).slice()
  };
}
function solFromSeqs(seqs, template, inst) {
  const routes = seqs.map((s, i) => {
    const t = template && template.routes[i];
    if (!t && inst) return newRoute(inst, i, s.slice());
    return { seq: s.slice(), earliest: t ? t.earliest : 0, locked: t ? t.locked : 0,
      closed: t ? t.closed : false, broken: t ? t.broken : false, brokenAt: t ? t.brokenAt : null, tripOf: t && t.tripOf != null ? t.tripOf : null,
      home: t ? t.home || 0 : 0, grp: t ? t.grp || 0 : 0, cap: t ? t.cap || 0 : 0 };
  });
  return { routes, unassigned: template ? template.unassigned.slice() : [] };
}
function padRoutes(routes, K, inst) {
  while (routes.length < K) routes.push(inst ? newRoute(inst, routes.length) : emptyRoute());
  return routes;
}

/* ---------------- Construction heuristics ---------------- */
// Greedy nearest neighbour: each van drives to the closest customer it can
// still carry whose window has not closed yet. It does not look ahead at the
// drive time, so some stops end up late; leftovers go to the least-loaded van.
// That short-sightedness is what produces the messy "before" plan.
function nearestNeighbor(inst) {
  const unserved = new Set();
  inst.customers.forEach((c, i) => { if (!c.cancelled && !c.isDepot && !c.pickup) unserved.add(i + 1); });
  const routes = [];
  for (let v = 0; v < inst.K; v++) {
    const r = newRoute(inst, v), cap = capOf(inst, r);
    let load = 0, t = inst.depot.open, prev = r.home;
    while (unserved.size) {
      let best = -1, bd = Infinity;
      for (const u of unserved) {
        const c = inst.customers[u - 1];
        if ((c.grp || 0) !== r.grp) continue;   // each warehouse serves its own customers
        if (load + c.demand > cap) continue;
        if (t > c.due) continue; // short-sighted: only checks the window is still open now
        const d = inst.D[prev * inst.N + u];
        if (d < bd) { bd = d; best = u; }
      }
      if (best < 0) break;
      const c = inst.customers[best - 1];
      t = Math.max(t + travelTime(inst, prev, best, t), c.ready) + c.service;
      load += c.demand; prev = best; r.seq.push(best); unserved.delete(best);
    }
    routes.push(r);
  }
  for (const u of unserved) {
    const g = grpOf(inst, u);
    let bi = -1, bl = Infinity;
    routes.forEach((r, i) => {
      if (r.grp !== g && routes.some(q => q.grp === g)) return;
      const l = r.seq.reduce((s, n) => s + inst.customers[n - 1].demand, 0);
      if (l < bl) { bl = l; bi = i; }
    });
    routes[Math.max(0, bi)].seq.push(u);
  }
  return { routes, unassigned: [] };
}

// Parallel Clarke-Wright savings with capacity and time-window checks, run separately for
// every warehouse (its own customers, its own vans).
function savingsGroup(inst, W, custs, home, cap, K) {
  const N = inst.N, D = inst.D;
  const R = [], routeOf = new Map();
  for (const i of custs) { routeOf.set(i, R.length); R.push([i]); }
  const list = [];
  for (const i of custs) for (const j of custs) {
    if (i === j) continue;
    list.push([D[home * N + i] + D[j * N + home] - D[i * N + j], i, j]);
  }
  list.sort((a, b) => b[0] - a[0]);
  const loads = R.map(s => inst.customers[s[0] - 1].demand);
  const tmp = { seq: null, earliest: 0, home, cap };
  for (const [sv, i, j] of list) {
    if (sv <= 0) break;
    const ri = routeOf.get(i), rj = routeOf.get(j);
    if (ri === rj) continue;
    const A = R[ri], B = R[rj];
    if (A[A.length - 1] !== i || B[0] !== j) continue;
    if (loads[ri] + loads[rj] > cap) continue;
    tmp.seq = A.concat(B);
    const e = evalRoute(inst, tmp, W);
    if (e.late > 1e-9) continue;
    R[ri] = tmp.seq; loads[ri] += loads[rj];
    for (const x of B) routeOf.set(x, ri);
    R[rj] = null;
  }
  let routes = R.filter(Boolean);
  const ev = seq => evalRoute(inst, { seq, home, cap }, W).cost;
  // Too many routes for the fleet: merge the cheapest pairs, accepting lateness.
  while (routes.length > Math.max(1, K)) {
    let best = null;
    for (let p = 0; p < routes.length; p++) {
      for (let q = 0; q < routes.length; q++) {
        if (p === q) continue;
        const merged = routes[p].concat(routes[q]);
        const delta = ev(merged) - ev(routes[p]) - ev(routes[q]);
        if (!best || delta < best.delta) best = { p, q, merged, delta };
      }
    }
    routes = routes.filter((_, k) => k !== best.p && k !== best.q);
    routes.push(best.merged);
  }
  return routes;
}
function savings(inst, W) {
  const routes = [];
  for (let v = 0; v < inst.K; v++) routes.push(newRoute(inst, v));
  const groups = new Map();
  routes.forEach((r, i) => { if (!groups.has(r.grp)) groups.set(r.grp, []); groups.get(r.grp).push(i); });
  const custOf = new Map();
  inst.customers.forEach((c, i) => {
    if (c.cancelled || c.isDepot || c.pickup) return;
    const g = groups.has(c.grp || 0) ? (c.grp || 0) : routes[0].grp;
    if (!custOf.has(g)) custOf.set(g, []); custOf.get(g).push(i + 1);
  });
  for (const [g, vans] of groups) {
    const custs = custOf.get(g) || [];
    if (!custs.length) continue;
    const r0 = routes[vans[0]];
    const seqs = savingsGroup(inst, W, custs, r0.home, capOf(inst, r0), vans.length);
    seqs.forEach((seq, k) => { routes[vans[k]].seq = seq; });
  }
  return { routes, unassigned: [] };
}

function construct(method, inst, W) {
  return method === 'cw' ? savings(inst, W) : nearestNeighbor(inst);
}

/* Cheapest insertion of one customer, respecting locked prefixes. */
function cheapestInsertion(inst, sol, node, W) {
  let best = null;
  const g = grpOf(inst, node), own = sol.routes.some(r => !r.closed && (r.grp || 0) === g);
  sol.routes.forEach((r, ri) => {
    if (r.closed) return;
    if (own && (r.grp || 0) !== g) return;   // a customer is served by vans of its own warehouse
    const base = evalRoute(inst, r, W).cost;
    for (let pos = r.locked; pos <= r.seq.length; pos++) {
      const seq = r.seq.slice(); seq.splice(pos, 0, node);
      const e = evalRoute(inst, { seq, earliest: r.earliest, home: r.home, cap: r.cap }, W);
      const delta = e.cost - base;
      if (!best || delta < best.delta) best = { route: ri, pos, delta };
    }
  });
  if (!best) { sol.unassigned.push(node); return null; }
  sol.routes[best.route].seq.splice(best.pos, 0, node);
  return best;
}

function repairUnassigned(inst, sol, W) {
  const pending = sol.unassigned.slice();
  sol.unassigned = [];
  const placed = [];
  for (const node of pending) {
    const r = cheapestInsertion(inst, sol, node, W);
    if (r) placed.push(Object.assign({ node }, r));
  }
  return placed;
}

/* ---------------- Dynamic dispatch helpers ---------------- */
// Lock every stop the van has already committed to (it has left for it).
// Empty vans wait at the depot and may only leave from `now` onwards.
function updateLocks(inst, sol, t) {
  let changed = false;
  for (const r of sol.routes) {
    if (r.closed) continue;
    if (!r.locked) {
      const e = Math.max(inst.depot.open, t);
      if (r.earliest < e) r.earliest = e;
      if (!r.seq.length) continue;
    }
    const sc = schedule(inst, r);
    let k = 0;
    while (k < sc.stops.length && sc.stops[k].depart <= t + 1e-9) k++;
    if (k > r.locked) { r.locked = k; changed = true; }
    if (r.locked === r.seq.length && t >= sc.lastDepart) { r.closed = true; changed = true; }
  }
  return changed;
}

/* ---------------- Neighbourhood moves ---------------- */
const OPS = ['relocate', 'swap', '2opt', '2optx', 'oropt'];
const OP_LABELS = { relocate: 'Relocate', swap: 'Swap', '2opt': '2-opt', '2optx': '2-opt*', oropt: 'Or-opt' };

function unlockedCount(r) { return r.closed ? 0 : r.seq.length - r.locked; }
function pickUnlocked(R, rng, min) {
  min = min || 1;
  for (let k = 0; k < 12; k++) {
    const i = (rng() * R.length) | 0;
    if (unlockedCount(R[i]) >= min) return i;
  }
  const c = [];
  for (let i = 0; i < R.length; i++) if (unlockedCount(R[i]) >= min) c.push(i);
  return c.length ? c[(rng() * c.length) | 0] : -1;
}
// Any open route, but at most one empty one (so idle vans are an option, not noise).
function pickTarget(R, rng, exclude, grp) {
  const c = [];
  let empty = false;
  for (let i = 0; i < R.length; i++) {
    const r = R[i];
    if (r.closed || i === exclude) continue;
    if (grp != null && (r.grp || 0) !== grp) continue;
    if (!r.seq.length) { if (empty) continue; empty = true; }
    c.push(i);
  }
  return c.length ? c[(rng() * c.length) | 0] : -1;
}

function genMove(op, R, rng) {
  switch (op) {
    case 'relocate': {
      const a = pickUnlocked(R, rng); if (a < 0) return null;
      const A = R[a].seq, la = R[a].locked;
      const p = la + ((rng() * (A.length - la)) | 0);
      const node = A[p];
      const b = pickTarget(R, rng, -1, R[a].grp || 0); if (b < 0) return null;
      if (b === a) {
        if (A.length - la < 2) return null;
        const S = A.slice(); S.splice(p, 1);
        const q = la + ((rng() * (S.length - la + 1)) | 0);
        if (q === p) return null;
        S.splice(q, 0, node);
        return { op, a, b: -1, A: S, node };
      }
      const B = R[b].seq, lb = R[b].locked;
      const q = lb + ((rng() * (B.length - lb + 1)) | 0);
      const NA = A.slice(); NA.splice(p, 1);
      const NB = B.slice(); NB.splice(q, 0, node);
      return { op, a, b, A: NA, B: NB, node };
    }
    case 'swap': {
      const a = pickUnlocked(R, rng); if (a < 0) return null;
      const b = pickUnlocked(R, rng);
      if (b < 0 || (R[b].grp || 0) !== (R[a].grp || 0)) return null;
      const A = R[a].seq, la = R[a].locked, B = R[b].seq, lb = R[b].locked;
      const p = la + ((rng() * (A.length - la)) | 0);
      const q = lb + ((rng() * (B.length - lb)) | 0);
      if (a === b) {
        if (p === q) return null;
        const S = A.slice(); S[p] = A[q]; S[q] = A[p];
        return { op, a, b: -1, A: S, n1: A[p], n2: A[q] };
      }
      const NA = A.slice(), NB = B.slice(); NA[p] = B[q]; NB[q] = A[p];
      return { op, a, b, A: NA, B: NB, n1: A[p], n2: B[q] };
    }
    case '2opt': {
      const a = pickUnlocked(R, rng, 2); if (a < 0) return null;
      const A = R[a].seq, la = R[a].locked, m = A.length - la;
      let i = la + ((rng() * m) | 0), j = la + ((rng() * m) | 0);
      if (i === j) return null;
      if (i > j) { const t = i; i = j; j = t; }
      const S = A.slice();
      for (let x = i, y = j; x < y; x++, y--) { const t = S[x]; S[x] = S[y]; S[y] = t; }
      return { op, a, b: -1, A: S, n1: A[i], n2: A[j] };
    }
    case '2optx': {
      const a = pickUnlocked(R, rng); if (a < 0) return null;
      const b = pickTarget(R, rng, a, R[a].grp || 0); if (b < 0) return null;
      const A = R[a].seq, B = R[b].seq, la = R[a].locked, lb = R[b].locked;
      const i = la + ((rng() * (A.length - la + 1)) | 0);
      const j = lb + ((rng() * (B.length - lb + 1)) | 0);
      if (i === A.length && j === B.length) return null;
      const NA = A.slice(0, i).concat(B.slice(j));
      const NB = B.slice(0, j).concat(A.slice(i));
      return { op, a, b, A: NA, B: NB, n1: i < A.length ? A[i] : null, n2: j < B.length ? B[j] : null };
    }
    case 'oropt': {
      const a = pickUnlocked(R, rng, 2); if (a < 0) return null;
      const A = R[a].seq, la = R[a].locked, ul = A.length - la;
      const L = (ul >= 3 && rng() < 0.5) ? 3 : 2;
      const p = la + ((rng() * (ul - L + 1)) | 0);
      let seg = A.slice(p, p + L);
      if (rng() < 0.25) seg = seg.slice().reverse();
      const rest = A.slice(0, p).concat(A.slice(p + L));
      const b = pickTarget(R, rng, -1, R[a].grp || 0); if (b < 0) return null;
      if (b === a) {
        const q = la + ((rng() * (rest.length - la + 1)) | 0);
        if (q === p) return null;
        const S = rest.slice(); S.splice(q, 0, ...seg);
        return { op, a, b: -1, A: S, seg };
      }
      const B = R[b].seq, lb = R[b].locked;
      const q = lb + ((rng() * (B.length - lb + 1)) | 0);
      const NB = B.slice(); NB.splice(q, 0, ...seg);
      return { op, a, b, A: rest, B: NB, seg };
    }
  }
  return null;
}

// Short, structured description of a move for the explanation log.
function describeMove(inst, mv) {
  const L = n => (n == null ? '–' : inst.customers[n - 1].label);
  const van = i => 'Van ' + (i + 1);
  switch (mv.op) {
    case 'relocate': return mv.b < 0 ? `Moved ${L(mv.node)} to a new position in ${van(mv.a)}`
      : `Moved ${L(mv.node)} from ${van(mv.a)} to ${van(mv.b)}`;
    case 'swap': return mv.b < 0 ? `Swapped ${L(mv.n1)} and ${L(mv.n2)} within ${van(mv.a)}`
      : `Swapped ${L(mv.n1)} (${van(mv.a)}) with ${L(mv.n2)} (${van(mv.b)})`;
    case '2opt': return `Reversed ${L(mv.n1)}…${L(mv.n2)} in ${van(mv.a)} to untangle the route`;
    case '2optx': return `Exchanged route endings between ${van(mv.a)} and ${van(mv.b)}`;
    case 'oropt': return mv.b < 0 ? `Moved the chain ${mv.seg.map(L).join('–')} within ${van(mv.a)}`
      : `Moved the chain ${mv.seg.map(L).join('–')} from ${van(mv.a)} to ${van(mv.b)}`;
  }
  return mv.op;
}

/* ---------------- Local search base ---------------- */
function Search(inst, sol, W, opts) {
  this.inst = inst; this.W = W; this.opts = opts || {};
  this.rng = rngFrom(this.opts.seed || 1);
  this.cur = cloneSol(inst.vans ? withHomes(inst, sol) : sol);
  this.budgetMs = this.opts.budgetMs || 0;
  this.maxIters = this.opts.iters || 0;
  this.adaptivePenalty = this.opts.adaptivePenalty !== false;
  this.elapsed = 0; this.iter = 0; this.alpha = 1; this.done = false;
  this.log = []; this.curve = []; this.bestCount = 0;
  this.lastBestLog = -1e9; this.lastWorseLog = -1e9;
  this.opUse = {}; OPS.forEach(o => { this.opUse[o] = 0; });
  this.recompute();
  this.best = cloneSol(this.cur);
  this.bestTrue = this.curTrue;
  this.bestInfo = this.info();
  this.logged = { cost: this.bestTrue, dist: this.bestInfo.dist, lateStops: this.bestInfo.lateStops, used: this.bestInfo.used };
  this.startTrue = this.curTrue;
  this.curve.push({ t: 0, cur: this.curTrue, best: this.bestTrue });
}
Search.prototype.recompute = function () {
  this.evs = this.cur.routes.map(r => evalRoute(this.inst, r, this.W));
  this.sumCost = 0; this.sumPen = 0;
  for (const e of this.evs) { this.sumCost += e.cost; this.sumPen += e.pen; }
  this.glob = globalTerms(this.evs, this.W, this.cur.unassigned.length).cost;
  this.curTrue = this.sumCost + this.glob;
  this.curSearch = this.curTrue + (this.alpha - 1) * this.sumPen;
};
Search.prototype.info = function () {
  let dist = 0, lateStops = 0, used = 0;
  for (const e of this.evs) { dist += e.dist; lateStops += e.lateStops; used += e.used ? 1 : 0; }
  return { dist, lateStops, used };
};
Search.prototype.score = function (mv) {
  const R = this.cur.routes, evs = this.evs;
  const eA = evalRoute(this.inst, { seq: mv.A, earliest: R[mv.a].earliest, home: R[mv.a].home, cap: R[mv.a].cap }, this.W);
  let eB = null;
  let sc = this.sumCost - evs[mv.a].cost + eA.cost;
  let sp = this.sumPen - evs[mv.a].pen + eA.pen;
  if (mv.b >= 0) {
    eB = evalRoute(this.inst, { seq: mv.B, earliest: R[mv.b].earliest, home: R[mv.b].home, cap: R[mv.b].cap }, this.W);
    sc += eB.cost - evs[mv.b].cost;
    sp += eB.pen - evs[mv.b].pen;
  }
  const g = globalTerms(evs, this.W, this.cur.unassigned.length, mv.a, eA, mv.b, eB).cost;
  const tru = sc + g;
  return { eA, eB, sc, sp, g, tru, search: tru + (this.alpha - 1) * sp };
};
Search.prototype.apply = function (mv, s) {
  const R = this.cur.routes;
  R[mv.a].seq = mv.A; this.evs[mv.a] = s.eA;
  if (mv.b >= 0) { R[mv.b].seq = mv.B; this.evs[mv.b] = s.eB; }
  this.sumCost = s.sc; this.sumPen = s.sp; this.glob = s.g;
  this.curTrue = s.tru; this.curSearch = s.search;
  this.opUse[mv.op]++;
};
Search.prototype.finished = function () {
  if (this.maxIters && this.iter >= this.maxIters) return true;
  return this.budgetMs ? this.elapsed >= this.budgetMs : !this.maxIters;
};
Search.prototype.updateAlpha = function () {
  if (!this.adaptivePenalty) return;
  this.alpha = this.sumPen > 1e-9 ? Math.min(this.alpha * 1.05, 3) : Math.max(this.alpha / 1.05, 0.5);
  this.curSearch = this.curTrue + (this.alpha - 1) * this.sumPen;
};
Search.prototype.newBest = function (mv) {
  this.best = cloneSol(this.cur);
  this.bestTrue = this.curTrue;
  this.bestInfo = this.info();
  this.bestCount++;
  if (this.elapsed - this.lastBestLog >= 160) {
    const b = this.bestInfo, L = this.logged;
    this.log.push({
      t: this.elapsed, kind: 'best', text: describeMove(this.inst, mv), op: mv.op,
      cost: this.bestTrue, dCost: this.bestTrue - L.cost, dDist: b.dist - L.dist,
      dLate: b.lateStops - L.lateStops, dUsed: b.used - L.used
    });
    this.logged = { cost: this.bestTrue, dist: b.dist, lateStops: b.lateStops, used: b.used };
    this.lastBestLog = this.elapsed;
  }
};
Search.prototype.pushCurve = function () {
  const last = this.curve[this.curve.length - 1];
  if (!last || this.elapsed - last.t >= 30 || this.done) {
    this.curve.push({ t: this.elapsed, cur: this.curTrue, best: this.bestTrue });
  }
};
Search.prototype.takeLog = function () { const l = this.log; this.log = []; return l; };
Search.prototype.snapshot = function () {
  return {
    algo: this.name, iter: this.iter, elapsed: this.elapsed, budgetMs: this.budgetMs,
    T: this.T || 0, alpha: this.alpha, curTrue: this.curTrue, bestTrue: this.bestTrue,
    startTrue: this.startTrue, done: this.done,
    cur: this.cur.routes.map(r => r.seq), best: this.best.routes.map(r => r.seq),
    opUse: Object.assign({}, this.opUse), weights: this.weights ? Object.assign({}, this.weights) : null
  };
};
// Re-evaluate after the instance changed (rush hour, new customer).
Search.prototype.refresh = function () {
  this.recompute();
  const bs = evaluate(this.inst, this.best, this.W);
  this.bestTrue = bs.cost;
  if (this.curTrue < this.bestTrue) { this.best = cloneSol(this.cur); this.bestTrue = this.curTrue; }
  this.bestInfo = this.info();
  this.logged = { cost: this.bestTrue, dist: this.bestInfo.dist, lateStops: this.bestInfo.lateStops, used: this.bestInfo.used };
};
Search.prototype.insertNode = function (node) {
  const r1 = cheapestInsertion(this.inst, this.cur, node, this.W);
  cheapestInsertion(this.inst, this.best, node, this.W);
  this.recompute();
  this.bestTrue = evaluate(this.inst, this.best, this.W).cost;
  if (this.curTrue < this.bestTrue) { this.best = cloneSol(this.cur); this.bestTrue = this.curTrue; }
  this.bestInfo = this.info();
  this.logged = { cost: this.bestTrue, dist: this.bestInfo.dist, lateStops: this.bestInfo.lateStops, used: this.bestInfo.used };
  return r1;
};

/* ---------------- Simulated annealing ---------------- */
function SA(inst, sol, W, opts) {
  Search.call(this, inst, sol, W, opts);
  this.name = 'sa';
  this.weights = {}; this.segScore = {}; this.segUse = {};
  OPS.forEach(o => { this.weights[o] = 1; this.segScore[o] = 0; this.segUse[o] = 0; });
  this.phase = 0;
  this.calibrate();
}
SA.prototype = Object.create(Search.prototype);
// Start temperature: a typical uphill move is accepted with probability 1/2.
SA.prototype.calibrate = function () {
  const ds = [];
  for (let k = 0; k < 240 && ds.length < 120; k++) {
    const mv = genMove(OPS[(this.rng() * OPS.length) | 0], this.cur.routes, this.rng);
    if (!mv) continue;
    const d = this.score(mv).search - this.curSearch;
    if (d > 1e-9) ds.push(d);
  }
  ds.sort((a, b) => a - b);
  const med = ds.length ? ds[ds.length >> 1] : 1;
  this.T0 = Math.max(1e-6, med / Math.LN2) * (this.opts.tempScale || 1);
  this.Tend = this.T0 * (this.opts.endRatio || 1e-3);
  this.T = this.T0;
};
SA.prototype.frac = function () {
  if (this.maxIters) return this.iter / this.maxIters;
  return this.budgetMs ? this.elapsed / this.budgetMs : 1;
};
SA.prototype.pickOp = function () {
  let tot = 0;
  for (const o of OPS) tot += this.weights[o];
  let x = this.rng() * tot;
  for (const o of OPS) { x -= this.weights[o]; if (x <= 0) return o; }
  return OPS[OPS.length - 1];
};
SA.prototype.updateWeights = function () {
  let mx = 0;
  for (const o of OPS) {
    if (this.segUse[o] > 0) this.weights[o] = 0.8 * this.weights[o] + 0.2 * (this.segScore[o] / this.segUse[o]);
    this.segScore[o] = 0; this.segUse[o] = 0;
    mx = Math.max(mx, this.weights[o]);
  }
  for (const o of OPS) this.weights[o] = Math.max(this.weights[o], 0.06 * mx, 1e-6);
};
SA.prototype.step = function (ms) {
  if (this.done) return;
  const t0 = now(), base = this.elapsed;
  for (;;) {
    if ((this.iter & 31) === 0) {
      this.elapsed = base + (now() - t0);
      if (this.finished()) { this.done = true; break; }
      if (now() - t0 >= ms) break;
      const f = Math.min(1, this.frac());
      this.T = this.T0 * Math.pow(this.Tend / this.T0, f);
      if (this.phase === 0 && f > 0.33) { this.phase = 1; this.log.push({ t: this.elapsed, kind: 'phase', stage: 1, T: this.T }); }
      if (this.phase === 1 && f > 0.75) { this.phase = 2; this.log.push({ t: this.elapsed, kind: 'phase', stage: 2, T: this.T }); }
    }
    this.iter++;
    const op = this.pickOp();
    const mv = genMove(op, this.cur.routes, this.rng);
    if (!mv) continue;
    this.segUse[op]++;
    const s = this.score(mv);
    const d = s.search - this.curSearch;
    let sc = 0, worse = false, acc = false;
    if (d <= 0) { acc = true; sc = d < -1e-9 ? 10 : 1; }
    else if (this.rng() < Math.exp(-d / this.T)) { acc = true; worse = true; sc = 3; }
    if (acc) {
      const before = this.curTrue;
      this.apply(mv, s);
      if (this.curTrue < this.bestTrue - 1e-9) { sc = 30; this.newBest(mv); }
      else if (worse && this.elapsed - this.lastWorseLog >= 900 && this.curTrue - before > 1e-6) {
        this.log.push({ t: this.elapsed, kind: 'worse', text: describeMove(this.inst, mv), op: mv.op, d: this.curTrue - before, T: this.T });
        this.lastWorseLog = this.elapsed;
      }
    }
    this.segScore[op] += sc;
    if (this.iter % 250 === 0) this.updateWeights();
    if (this.iter % 100 === 0) this.updateAlpha();
  }
  this.elapsed = base + (now() - t0);
  if (this.finished()) this.done = true;
  this.pushCurve();
};

/* ---------------- Tabu search ---------------- */
function Tabu(inst, sol, W, opts) {
  Search.call(this, inst, sol, W, opts);
  this.name = 'tabu';
  const n = Math.max(1, inst.n);
  this.tenure = 7 + Math.floor(n / 10);
  this.sample = Math.min(240, Math.max(60, 8 * n));
  this.tabu = new Map();
  this.noImp = 0;
  this.divAfter = Math.max(120, 2 * n);
}
Tabu.prototype = Object.create(Search.prototype);
Tabu.prototype.isTabu = function (mv) {
  const it = this.iter, m = this.tabu;
  const g = k => (m.get(k) || 0) > it;
  switch (mv.op) {
    case 'relocate': return mv.b < 0 ? g('i' + mv.node) : g(mv.node + ':' + mv.b);
    case 'swap': return mv.b < 0 ? (g('i' + mv.n1) || g('i' + mv.n2)) : (g(mv.n1 + ':' + mv.b) || g(mv.n2 + ':' + mv.a));
    case '2opt': return g('r' + Math.min(mv.n1, mv.n2) + '-' + Math.max(mv.n1, mv.n2));
    case '2optx': return (mv.n1 != null && g(mv.n1 + ':' + mv.b)) || (mv.n2 != null && g(mv.n2 + ':' + mv.a));
    case 'oropt': return mv.b < 0 ? g('i' + mv.seg[0]) : g(mv.seg[0] + ':' + mv.b);
  }
  return false;
};
Tabu.prototype.setTabu = function (mv) {
  const ten = this.tenure + ((this.rng() * 5) | 0);
  const exp = this.iter + ten, m = this.tabu;
  switch (mv.op) {
    case 'relocate': m.set(mv.b < 0 ? 'i' + mv.node : mv.node + ':' + mv.a, exp); break;
    case 'swap':
      if (mv.b < 0) { m.set('i' + mv.n1, exp); m.set('i' + mv.n2, exp); }
      else { m.set(mv.n1 + ':' + mv.a, exp); m.set(mv.n2 + ':' + mv.b, exp); }
      break;
    case '2opt': m.set('r' + Math.min(mv.n1, mv.n2) + '-' + Math.max(mv.n1, mv.n2), exp); break;
    case '2optx':
      if (mv.n1 != null) m.set(mv.n1 + ':' + mv.a, exp);
      if (mv.n2 != null) m.set(mv.n2 + ':' + mv.b, exp);
      break;
    case 'oropt': m.set(mv.b < 0 ? 'i' + mv.seg[0] : mv.seg[0] + ':' + mv.a, exp); break;
  }
  if (m.size > 6000) for (const [k, v] of m) if (v <= this.iter) m.delete(k);
  return ten;
};
Tabu.prototype.diversify = function () {
  this.cur = cloneSol(this.best);
  const kicks = 3 + Math.floor(this.inst.n / 15);
  for (let k = 0; k < kicks; k++) {
    const mv = genMove('relocate', this.cur.routes, this.rng);
    if (mv) { this.cur.routes[mv.a].seq = mv.A; if (mv.b >= 0) this.cur.routes[mv.b].seq = mv.B; }
  }
  this.recompute();
  this.tabu.clear();
  this.noImp = 0;
  this.log.push({ t: this.elapsed, kind: 'diversify', kicks });
};
Tabu.prototype.step = function (ms) {
  if (this.done) return;
  const t0 = now(), base = this.elapsed;
  for (;;) {
    this.elapsed = base + (now() - t0);
    if (this.finished()) { this.done = true; break; }
    if (now() - t0 >= ms) break;
    this.iter++;
    let bm = null, bs = null, bv = Infinity, viaAsp = false;
    for (let k = 0; k < this.sample; k++) {
      const mv = genMove(OPS[(this.rng() * OPS.length) | 0], this.cur.routes, this.rng);
      if (!mv) continue;
      const s = this.score(mv);
      const tabu = this.isTabu(mv);
      const asp = s.tru < this.bestTrue - 1e-9;
      if (tabu && !asp) continue;
      if (s.search < bv) { bv = s.search; bm = mv; bs = s; viaAsp = tabu && asp; }
    }
    if (!bm) continue;
    const before = this.curTrue;
    this.apply(bm, bs);
    const ten = this.setTabu(bm);
    if (this.curTrue < this.bestTrue - 1e-9) {
      this.newBest(bm);
      this.noImp = 0;
      if (viaAsp) this.log.push({ t: this.elapsed, kind: 'aspiration', text: describeMove(this.inst, bm), op: bm.op });
    } else {
      this.noImp++;
      if (this.curTrue - before > 1e-6 && this.elapsed - this.lastWorseLog >= 900) {
        this.log.push({ t: this.elapsed, kind: 'tabuWorse', text: describeMove(this.inst, bm), op: bm.op, d: this.curTrue - before, tenure: ten });
        this.lastWorseLog = this.elapsed;
      }
    }
    if (this.iter % 20 === 0) this.updateAlpha();
    if (this.noImp >= this.divAfter) this.diversify();
  }
  this.elapsed = base + (now() - t0);
  if (this.finished()) this.done = true;
  this.pushCurve();
};


/* ---------------- Quick and Best: a portfolio of searches ----------------
   The app runs Quick with a time-only cost (fastest routes: least time on the road, every
   parcel on time, distance not counted) and Best with the full cost (time and distance).
   Quick: one annealing run from the better of the two quick plans.
   Best : several different starts (nearest neighbour, savings), then tabu search
          on the winner, then a gentle annealing polish. Every stage keeps the
          overall best plan, so Best is never worse than its own first stage. */
const QUICK_ITERS_PER_STOP = 2500;
function Portfolio(inst, sol, W, opts) {
  this.inst = inst; this.W = W; this.opts = opts || {};
  this.level = this.opts.level === 'best' ? 'best' : 'quick';
  this.name = this.level;
  this.budgetMs = this.opts.budgetMs || 0; this.maxIters = this.opts.iters || 0;
  this.seed = this.opts.seed || 1;
  const nn = cloneSol(sol);
  const locked = sol.routes.some(r => r.locked > 0 || r.closed);
  this.starts = { nn };
  if (!locked) { try { this.starts.cw = savings(inst, W); } catch (e) { /* keep nn only */ } }
  const cost = x => evaluate(inst, x, W).cost;
  const better = this.starts.cw && cost(this.starts.cw) < cost(nn) ? 'cw' : 'nn';
  this.stages = this.level === 'best' && this.starts.cw
    ? [{ algo: 'sa', from: 'nn', frac: 0.3, label: 'Trying the nearest-neighbour start' },
       { algo: 'sa', from: 'cw', frac: 0.3, label: 'Trying a second, different start (savings)' },
       { algo: 'tabu', from: 'best', frac: 0.25, label: 'Tabu search on the best plan so far' },
       { algo: 'sa', from: 'best', frac: 0.15, label: 'Final polish of the winner', tempScale: 0.12 }]
    : this.level === 'best'
      ? [{ algo: 'sa', from: 'nn', frac: 0.6, label: 'Searching' }, { algo: 'tabu', from: 'best', frac: 0.25, label: 'Tabu search on the best plan so far' }, { algo: 'sa', from: 'best', frac: 0.15, label: 'Final polish of the winner', tempScale: 0.12 }]
      : [{ algo: 'sa', from: better, frac: 1, label: 'Searching from the better quick plan' }];
  this.idx = 0; this.inner = null; this.base = 0; this.itersDone = 0; this.done = false; this.results = [];
  this.cur = cloneSol(nn); this.curTrue = cost(nn);
  this.best = cloneSol(this.starts[better]); this.bestTrue = cost(this.best);
  const nnT = cost(nn); if (nnT < this.bestTrue) { this.best = cloneSol(nn); this.bestTrue = nnT; }
  this.startTrue = nnT;
  this.log = []; this.curve = [{ t: 0, cur: nnT, best: this.bestTrue }];
  this.lastCurve = 0;
}
Portfolio.prototype.begin = function () {
  const st = this.stages[this.idx];
  const from = st.from === 'best' ? this.best : this.starts[st.from] || this.starts.nn;
  const o = { seed: this.seed + this.idx * 977, tempScale: st.tempScale };
  if (this.maxIters) o.iters = Math.max(50, Math.round(this.maxIters * st.frac));
  if (this.budgetMs) o.budgetMs = Math.max(30, this.budgetMs * st.frac);
  this.inner = makeSolver(st.algo, this.inst, from, this.W, o);
  this.log.push({ t: this.base, kind: 'stage', text: st.label, algo: st.algo, index: this.idx, of: this.stages.length });
};
Portfolio.prototype.step = function (ms) {
  if (this.done) return;
  const t0 = now();
  for (;;) {
    if (!this.inner) this.begin();
    this.inner.step(Math.max(1, ms - (now() - t0)));
    this.cur = this.inner.cur; this.curTrue = this.inner.curTrue;
    if (this.inner.bestTrue < this.bestTrue - 1e-9) { this.best = cloneSol(this.inner.best); this.bestTrue = this.inner.bestTrue; }
    for (const l of this.inner.takeLog()) this.log.push(Object.assign({}, l, { t: this.base + l.t }));
    const el = this.base + this.inner.elapsed;
    if (el - this.lastCurve >= 30 || this.inner.done) { this.curve.push({ t: el, cur: this.curTrue, best: this.bestTrue }); this.lastCurve = el; }
    if (this.inner.done) {
      this.results.push({ label: this.stages[this.idx].label, algo: this.stages[this.idx].algo, cost: this.inner.bestTrue, overall: this.bestTrue });
      this.base += this.inner.elapsed; this.itersDone += this.inner.iter; this.inner = null; this.idx++;
      if (this.idx >= this.stages.length) { this.done = true; break; }
    }
    if (now() - t0 >= ms) break;
  }
};
Portfolio.prototype.takeLog = function () { const l = this.log; this.log = []; return l; };
Portfolio.prototype.snapshot = function () {
  const sn = this.inner ? this.inner.snapshot() : {};
  const st = this.stages[Math.min(this.idx, this.stages.length - 1)];
  return Object.assign(sn, {
    algo: this.name, iter: this.itersDone + (this.inner ? this.inner.iter : 0), elapsed: this.base + (this.inner ? this.inner.elapsed : 0),
    budgetMs: this.budgetMs, maxIters: this.maxIters, curTrue: this.curTrue, bestTrue: this.bestTrue, startTrue: this.startTrue, done: this.done,
    cur: this.cur.routes.map(r => r.seq), best: this.best.routes.map(r => r.seq), stage: this.idx + 1, stages: this.stages.length, stageLabel: st.label, results: this.results.slice()
  });
};
Portfolio.prototype.refresh = function () { if (this.inner) this.inner.refresh(); this.bestTrue = evaluate(this.inst, this.best, this.W).cost; };
Portfolio.prototype.insertNode = function (node) { const r = this.inner ? this.inner.insertNode(node) : cheapestInsertion(this.inst, this.cur, node, this.W); cheapestInsertion(this.inst, this.best, node, this.W); this.bestTrue = evaluate(this.inst, this.best, this.W).cost; return r; };

/* ---------------- Breakdown rescue ----------------
   When a van breaks down its undelivered parcels are still inside it, at the spot where it
   stopped. Another van has to drive there, take the parcels over, and deliver them:
   1. a van that is on the road (the cheapest one that can carry them) detours there after
      the stop it is already driving to;
   2. if no van on the road can take them, a van that is at the warehouse (not yet left, or
      never needed) goes out; if every van has finished, one of them makes a second trip;
   The van returns to the warehouse after the last delivery as usual. */
const TRANSFER_MIN = 8;
function vanState(inst, sol, ri, t) {
  const r = sol.routes[ri];
  if (r.broken) return 'broken';
  if (!r.seq.length) return r.closed ? 'done' : 'idle';
  const sc = schedule(inst, r);
  if (t >= sc.end - 1e-9) return 'done';
  if (r.closed) return 'returning';
  return r.locked > 0 ? 'running' : 'waiting';
}
function routeLoad(inst, seq) { let l = 0; for (const n of seq) l += inst.customers[n - 1].demand; return l; }
function bestBlock(inst, prefix, tail, pickup, nodes, earliest, W, r) {
  const ev = seq => evalRoute(inst, { seq, earliest, home: r ? r.home : 0, cap: r ? r.cap : 0 }, W).cost;
  let bestSeq = null, bestC = Infinity;
  const tryPerm = perm => { const seq = prefix.concat([pickup], perm, tail); const c = ev(seq); if (c < bestC) { bestC = c; bestSeq = seq; } };
  if (nodes.length <= 6) {
    const a = nodes.slice(), rec = k => {
      if (k === a.length) { tryPerm(a.slice()); return; }
      for (let i = k; i < a.length; i++) { [a[k], a[i]] = [a[i], a[k]]; rec(k + 1); [a[k], a[i]] = [a[i], a[k]]; }
    };
    rec(0);
  } else {
    let perm = [];
    for (const n of nodes) {
      let bp = 0, bc = Infinity;
      for (let q = 0; q <= perm.length; q++) { const p2 = perm.slice(); p2.splice(q, 0, n); const c = ev(prefix.concat([pickup], p2, tail)); if (c < bc) { bc = c; bp = q; } }
      perm.splice(bp, 0, n);
    }
    tryPerm(perm);
  }
  return { seq: bestSeq, cost: bestC };
}
// spot: { lat, lng, x, y, row (road km from the spot to every existing node, or null) }
// opts: { fromName, transferMin }. Mutates inst (adds one transfer stop per rescuing van) and sol.
function rescue(inst, sol, W, t, spot, nodes, opts) {
  opts = opts || {};
  const transfer = opts.transferMin == null ? TRANSFER_MIN : opts.transferMin;
  const out = { assignments: [], unserved: [], t };
  inst.pk = true;
  const helped = new Set();   // each van visits the spot once (a second visit only as a last resort)
  let retried = false;
  let pending = nodes.slice();
  let row = spot.row ? Array.from(spot.row) : null;
  if (!row && inst.road) { row = [Math.hypot(spot.x - inst.depot.x, spot.y - inst.depot.y) * 1.3].concat(inst.customers.map(c => Math.hypot(spot.x - c.x, spot.y - c.y) * 1.3)); }
  for (let guard = 0; pending.length && guard < sol.routes.length + 6; guard++) {
    const cands = [];
    const mk = (ri, kind) => {
      if (helped.has(ri) || sol.routes[ri].off) return;
      const r = sol.routes[ri];
      const baseCost = kind !== 'second' && r.seq.length ? evalRoute(inst, { seq: r.seq, earliest: r.earliest || 0, home: r.home, cap: r.cap }, W).cost : 0;
      const order = pending.slice().sort((a, b) => inst.customers[a - 1].due - inst.customers[b - 1].due);
      // A van on the road may go right after its current stop, or later once it has made room.
      const splits = kind === 'running' ? Array.from({ length: r.seq.length - r.locked + 1 }, (_, k) => r.locked + k) : [0];
      for (const p of splits) {
        const prefix = kind === 'second' ? [] : r.seq.slice(0, p), tail = kind === 'second' ? [] : r.seq.slice(p);
        const earliest = kind === 'running' ? (r.earliest || 0) : kind === 'second' ? Math.max(t, schedule(inst, r).end) : Math.max(t, r.earliest || 0);
        // what fits (earliest deadline first): parcels still on board after the hand-over + the new ones
        let load = routeLoad(inst, tail);
        const take = [];
        for (const n of order) { const d = inst.customers[n - 1].demand; if (load + d <= capOf(inst, r)) { take.push(n); load += d; } }
        if (take.length) cands.push({ ri, kind, prefix, tail, earliest, baseCost, take, r });
      }
    };
    // Which warehouses to ask, in order (a breakdown near another warehouse asks that one first).
    const order = opts.groups && opts.groups.length ? opts.groups : [null];
    let pool = [];
    for (const g of order) {
      const mine = ri => !sol.routes[ri].off && (g == null || (sol.routes[ri].grp || 0) === g);
      const idx = sol.routes.map((_, i) => i).filter(mine);
      // 1. a van that is on the road
      idx.forEach(ri => { if (vanState(inst, sol, ri, t) === 'running') mk(ri, 'running'); });
      pool = cands.slice();
      if (!pool.length) {
        // 2. a van at the warehouse (not left yet, or not needed today)
        idx.forEach(ri => { const st = vanState(inst, sol, ri, t); if (st === 'idle' || st === 'waiting') mk(ri, st); });
        pool = cands.slice();
        // 3. a van that has finished makes a second trip
        if (!pool.length) {
          idx.forEach(ri => { const st = vanState(inst, sol, ri, t); if ((st === 'done' || st === 'returning') && sol.routes[ri].tripOf == null && !sol.routes.some(q => q.tripOf === ri && !q.closed)) mk(ri, 'second'); });
          pool = cands.slice();
        }
      }
      if (pool.length) break;
    }
    if (!pool.length && !retried && helped.size) { retried = true; helped.clear(); continue; }
    if (!pool.length) break;
    // one transfer stop at the breakdown spot; score every candidate with it and keep the cheapest
    const pk = addCustomer(inst, { x: spot.x, y: spot.y, lat: spot.lat, lng: spot.lng, demand: 0, ready: t, due: 1e5, service: transfer, pickup: true, name: 'Collect parcels' + (opts.fromName ? ' from ' + opts.fromName : ''), icon: 'wrench', cancelled: false, spotOf: opts.fromName || '', uid: opts.uid, fromVan: opts.fromVan }, row);
    if (row) row.push(0);
    let best = null;
    for (const c of pool) {
      const blk = bestBlock(inst, c.prefix, c.tail, pk, c.take, c.earliest, W, c.r);
      const delta = blk.cost - c.baseCost;
      const score = delta - W.unassignedPenalty * c.take.length;
      if (!best || score < best.score) best = { c, score, delta, blk };
    }
    const c = best.c, blk = best.blk;
    let ri = c.ri, created = false;
    helped.add(c.ri);
    if (c.kind === 'second') {
      sol.routes.push({ seq: [], earliest: c.earliest, locked: 0, closed: false, broken: false, brokenAt: null, tripOf: c.ri, home: c.r.home || 0, grp: c.r.grp || 0, cap: c.r.cap || inst.capacity });
      ri = sol.routes.length - 1; created = true;
    }
    const r = sol.routes[ri];
    const ownFirst = c.kind === 'running' ? c.prefix.length - r.locked : 0;
    r.seq = blk.seq; r.locked = c.prefix.length + 1 + c.take.length;
    if (c.kind !== 'running') r.earliest = Math.max(r.earliest || 0, c.earliest);
    for (const n of c.take) { inst.customers[n - 1].viaPickup = pk; }
    pending = pending.filter(n => !c.take.includes(n));
    const sc = schedule(inst, r);
    const stop = sc.stops.find(x => x.node === pk);
    out.assignments.push({ route: ri, kind: c.kind, created, pickup: pk, nodes: c.take.slice(), arrive: stop ? stop.begin : t, delta: best.delta, ownFirst, tripOf: c.kind === 'second' ? c.ri : null, grp: r.grp || 0, home: r.home || 0 });
  }
  for (const n of pending) { sol.unassigned.push(n); out.unserved.push(n); }
  return out;
}

function makeSolver(algo, inst, sol, W, opts) {
  if (algo === 'quick' || algo === 'best') return new Portfolio(inst, sol, W, Object.assign({}, opts, { level: algo }));
  return algo === 'tabu' ? new Tabu(inst, sol, W, opts) : new SA(inst, sol, W, opts);
}

// Run a solver to completion synchronously (tests, statistics, Pareto).
function solve(algo, inst, sol, W, opts) {
  const s = makeSolver(algo, inst, sol, W, opts);
  while (!s.done) s.step(50);
  return s;
}

// Best single relocation (used for the "Hint" button in challenge mode).
function bestRelocation(inst, sol, W) {
  const base = evaluate(inst, sol, W).cost;
  let best = null;
  sol.routes.forEach((ra, a) => {
    for (let p = ra.locked; p < ra.seq.length; p++) {
      const node = ra.seq[p];
      sol.routes.forEach((rb, b) => {
        if (rb.closed) return;
        for (let q = rb.locked; q <= rb.seq.length - (a === b ? 1 : 0); q++) {
          if (a === b && q === p) continue;
          const t = cloneSol(sol);
          t.routes[a].seq.splice(p, 1);
          t.routes[b].seq.splice(q, 0, node);
          const c = evaluate(inst, t, W).cost;
          if (!best || c < best.cost) best = { node, from: a, to: b, pos: q, cost: c, delta: c - base };
        }
      });
    }
  });
  return best && best.delta < -1e-6 ? best : null;
}

/* ---------------- Job runtime (Web Worker or main-thread fallback) ---------------- */
function summaryOf(inst, sol, W) {
  const s = evaluate(inst, sol, W);
  return { cost: s.cost, dist: s.dist, late: s.late, lateStops: s.lateStops, used: s.used,
    onTime: s.onTime, n: s.n, over: s.over, feasible: s.feasible };
}
function downsample(curve, max) {
  if (curve.length <= max) return curve;
  const out = [], step = curve.length / max;
  for (let i = 0; i < max; i++) out.push(curve[Math.floor(i * step)]);
  out.push(curve[curve.length - 1]);
  return out;
}

function createRuntime(post) {
  let job = null;
  const SLICE = 32;

  function schedule_(fn) { setTimeout(fn, 0); }

  function runLoop(j) {
    if (job !== j || j.cancelled || j.paused) return;
    j.tick();
    if (!j.finished) schedule_(() => runLoop(j));
  }

  function startRun(m) {
    const inst = makeInstance(m.inst);
    const W = m.W;
    const sol = m.sol ? solFromSeqs(m.sol, null, inst) : construct(m.init || 'nn', inst, W);
    const solver = makeSolver(m.algo, inst, sol, W, { seed: m.seed, budgetMs: m.budgetMs });
    let sentCurve = 0;
    const j = {
      id: m.jobId, inst, solver, finished: false, cancelled: false, paused: false,
      tick() {
        solver.step(SLICE);
        const snap = solver.snapshot();
        snap.curve = solver.curve.slice(sentCurve); sentCurve = solver.curve.length;
        snap.log = solver.takeLog();
        post({ type: 'progress', jobId: j.id, snap });
        if (solver.done) {
          j.finished = true;
          post({ type: 'done', jobId: j.id, snap });
        }
      }
    };
    return j;
  }

  function startStats(m) {
    const inst = makeInstance(m.inst);
    const W = m.W;
    const runs = [];
    for (const algo of m.algos) for (let r = 0; r < m.runs; r++) runs.push({ algo, r });
    let idx = 0, solver = null, t0 = 0;
    const j = {
      id: m.jobId, finished: false, cancelled: false, paused: false,
      tick() {
        const start = now();
        while (now() - start < 40) {
          if (!solver) {
            if (idx >= runs.length) { j.finished = true; post({ type: 'statsDone', jobId: j.id }); return; }
            const { algo, r } = runs[idx];
            const sol = construct(m.init || 'nn', inst, W);
            solver = makeSolver(algo, inst, sol, W, { seed: (m.seed || 1) + r * 7919, budgetMs: m.budgetMs });
            t0 = now();
          }
          solver.step(Math.min(40, m.budgetMs));
          if (solver.done) {
            const { algo, r } = runs[idx];
            const s = summaryOf(inst, solver.best, W);
            post({ type: 'statsRun', jobId: j.id, algo, run: r, total: runs.length, index: idx,
              result: Object.assign(s, { ms: now() - t0, iters: solver.iter,
                curve: downsample(solver.curve, 60).map(p => [p.t, p.best]) }) });
            idx++; solver = null;
          }
        }
        post({ type: 'statsTick', jobId: j.id, index: idx, total: runs.length,
          frac: solver ? Math.min(1, solver.elapsed / m.budgetMs) : 0 });
      }
    };
    return j;
  }

  function startPareto(m) {
    const inst = makeInstance(m.inst);
    const base = m.W;
    const variants = [];
    for (const f of [0.02, 0.1, 0.4, 1, 4]) {
      variants.push({ method: 'weighted', param: f, label: `Late charges × ${f}`,
        W: Object.assign({}, base, { latePerMin: base.latePerMin * f, latePerStop: base.latePerStop * f }) });
    }
    for (const f of [0, 0.3, 3]) {
      variants.push({ method: 'weighted', param: f, label: `Van cost × ${f}`, W: Object.assign({}, base, { perVehicle: base.perVehicle * f }) });
    }
    const totalDemand = inst.customers.reduce((s, c) => s + (c.cancelled ? 0 : c.demand), 0);
    const kMin = Math.max(1, Math.ceil(totalDemand / inst.capacity));
    for (let k = kMin; k <= Math.min(inst.K, kMin + 3); k++) {
      variants.push({ method: 'epsilon', param: k, label: `At most ${k} vans`,
        W: Object.assign({}, base, { perVehicle: 0, maxVehicles: k, limitPenalty: Math.max(base.perVehicle, 500) * 40 }) });
    }
    let idx = 0, solver = null;
    const start = construct('cw', inst, base);
    const j = {
      id: m.jobId, finished: false, cancelled: false, paused: false,
      tick() {
        const t = now();
        while (now() - t < 40) {
          if (!solver) {
            if (idx >= variants.length) { j.finished = true; post({ type: 'paretoDone', jobId: j.id }); return; }
            solver = makeSolver('sa', inst, start, variants[idx].W, { seed: (m.seed || 1) + idx * 101, budgetMs: m.budgetMs });
          }
          solver.step(40);
          if (solver.done) {
            const v = variants[idx];
            const s = summaryOf(inst, solver.best, base);
            post({ type: 'paretoPoint', jobId: j.id, index: idx, total: variants.length,
              point: Object.assign(s, { method: v.method, param: v.param, label: v.label, routes: solver.best.routes.map(r => r.seq) }) });
            idx++; solver = null;
          }
        }
        post({ type: 'paretoTick', jobId: j.id, index: idx, total: variants.length, frac: solver ? Math.min(1, solver.elapsed / m.budgetMs) : 0 });
      }
    };
    return j;
  }

  return function onMessage(m) {
    switch (m.type) {
      case 'run': case 'stats': case 'pareto': {
        if (job) job.cancelled = true;
        try {
          job = m.type === 'run' ? startRun(m) : m.type === 'stats' ? startStats(m) : startPareto(m);
        } catch (err) {
          post({ type: 'error', jobId: m.jobId, message: String(err && err.message || err) });
          return;
        }
        runLoop(job);
        break;
      }
      case 'pause': if (job) job.paused = true; break;
      case 'resume': if (job && job.paused) { job.paused = false; runLoop(job); } break;
      case 'stop':
        if (job && job.solver && !job.finished) {
          job.solver.done = true; job.paused = false;
          job.finished = true;
          const snap = job.solver.snapshot();
          snap.curve = []; snap.log = job.solver.takeLog();
          post({ type: 'done', jobId: job.id, snap, stopped: true });
        } else if (job) { job.cancelled = true; }
        break;
      case 'addOrder':
        if (job && job.solver) {
          const node = addCustomer(job.inst, m.customer, m.row);
          const r = job.solver.insertNode(node);
          job.solver.log.push({ t: job.solver.elapsed, kind: 'event', event: 'order', node,
            route: r ? r.route : -1, delta: r ? r.delta : 0 });
          if (job.paused || job.finished) post({ type: 'progress', jobId: job.id, snap: Object.assign(job.solver.snapshot(), { curve: [], log: job.solver.takeLog() }) });
        }
        break;
      case 'setRush':
        if (job && job.solver) {
          job.inst.rush = m.on; job.inst.rushSince = m.since == null ? -1e9 : m.since;
          job.solver.refresh();
          job.solver.log.push({ t: job.solver.elapsed, kind: 'event', event: m.on ? 'rushOn' : 'rushOff' });
          if (job.paused || job.finished) post({ type: 'progress', jobId: job.id, snap: Object.assign(job.solver.snapshot(), { curve: [], log: job.solver.takeLog() }) });
        }
        break;
    }
  };
}

const VRP = {
  DAY_OPEN, DAY_CLOSE, OPS, OP_LABELS, CITY_WEIGHTS, BENCH_WEIGHTS,
  rngFrom, rushFactor, routeStart, makeInstance, prepare, specOf, addCustomer, activeCount, travelTime,
  generate, parseSolomon, toSolomon, weightsFor, evalRoute, evaluate, schedule, checkSolution,
  emptyRoute, cloneSol, solFromSeqs, nearestNeighbor, savings, construct, cheapestInsertion,
  repairUnassigned, updateLocks, genMove, describeMove, SA, Tabu, makeSolver, solve,
  bestRelocation, summaryOf, createRuntime, now, Portfolio, rescue, vanState, routeLoad, TRANSFER_MIN,
  vanInfo, withHomes, newRoute, grpOf
};
if (typeof module !== 'undefined' && module.exports) module.exports = VRP;
else root.VRP = VRP;
})(typeof self !== 'undefined' ? self : this);
