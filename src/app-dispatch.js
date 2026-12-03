/* ===================== Live day: the plan plays out on the roads ===================== */
const DS = {
  inst: null, sol: null, disp: null, sum: null, t: 480, playing: false, speed: store.get('liveSpeed', 12),
  reopt: true, auto: false, solver: null, log: [], lastAuto: 480, autoGap: 45,
  selected: null, armed: false, ended: false, highlight: -1,
  rng: VRP.rngFrom(4242), served: new Set(), vans: [], driven: 0, bgEntry: null, whSel: -1,
  raf: 0, lastFrame: 0, rushOn: false, lateServed: 0, ready: false, key: '', busy: false, orderNo: 0
};
const DAY_END = 1380;
const SPEEDS = [{ v: 2, label: 'Very slow' }, { v: 5, label: 'Slow' }, { v: 12, label: 'Normal' }, { v: 40, label: 'Fast' }];

function dsLog(kind, title, sub) { DS.log.unshift({ kind, title, sub, t: fmt.time(DS.t) }); }

function dispatchReset() {
  DS.ready = false;
  if (!planIsCurrent()) { DS.inst = null; return; }
  const spec = VRP.specOf(S.inst);
  spec.rush = false;
  DS.inst = VRP.makeInstance(spec);
  DS.sol = VRP.solFromSeqs(S.plan.routes, null, DS.inst);
  // Several warehouses: simulate all of them, or only the one chosen.
  const nW = warehouses().length;
  if (DS.whSel == null || DS.whSel >= nW) DS.whSel = -1;
  if (nW > 1 && DS.whSel >= 0) {
    DS.sol.routes.forEach(r => { if ((r.grp || 0) !== DS.whSel) { r.seq = []; r.closed = true; r.off = true; } });
    DS.inst.customers.forEach(c => { if (!c.isDepot && (c.grp || 0) !== DS.whSel) { c.cancelled = true; c.off = true; } });
  }
  Object.assign(DS, { t: DS.inst.depot.open, playing: false, ended: false, log: [], selected: null, armed: false, highlight: -1,
    lastAuto: DS.inst.depot.open, served: new Set(), servedAll: new Set(), vans: [], driven: 0, bgEntry: null, solver: null, rushOn: false, ready: true, orderNo: 0, brkNo: 0, events: [], summaryShown: false });
  DS.key = S.plan.hash;
  dsLog('info', 'Ready to start the day', 'Press Play. Vans leave just in time for their first stop.');
  dsRecalc();
}
function dsRecalc() {
  DS.sum = VRP.evaluate(DS.inst, DS.sol, S.W);
  DS.disp = planDisplay(DS.inst, DS.sol);
  dsVans();
}
function dsLegs() { return legsFor(DS.inst); }

// Where each van is at the current clock time, moving along the actual road shape.
function dsVans() {
  const inst = DS.inst, t = DS.t, vans = [], served = new Set(), all = new Set(), legs = dsLegs();
  if (inst.vans) VRP.withHomes(inst, DS.sol);
  let driven = 0, lateServed = 0;
  const M = { inst, legs };
  DS.disp.scheds.forEach((sc, ri) => {
    const r = DS.sol.routes[ri];
    for (const st of sc.stops) if (st.end <= t) {
      all.add(st.node);
      if (!inst.customers[st.node - 1].pickup) { served.add(st.node); if (st.late > 0.5) lateServed++; }
    }
    if (r.broken) {
      vans.push({ m: r.brokenAt, ri, broken: true, driven: r.drivenAtBreak || 0 });
      driven += r.drivenAtBreak || 0;
      return;
    }
    if (!r.seq.length || r.off) return;
    const home = r.home || 0;
    const L = sc.stops.map(st => ({ from: st.from, to: st.node, d: st.depart, a: st.arrive, e: st.end }));
    L.push({ from: sc.lastFrom, to: home, d: sc.lastDepart, a: sc.end, e: sc.end });
    let pos = nodeMerc(inst, home), dv = 0;
    const done = t >= sc.end;
    for (const leg of L) {
      const dist = inst.D[leg.from * inst.N + leg.to];
      if (t <= leg.d) { pos = nodeMerc(inst, leg.from); break; }
      if (t < leg.a) {
        const f = (t - leg.d) / Math.max(1e-6, leg.a - leg.d);
        pos = polySplit(legFlat(M, leg.from, leg.to), f).pt;
        dv += dist * f;
        break;
      }
      dv += dist; pos = nodeMerc(inst, leg.to);
      if (t < leg.e) break;
    }
    if (done) pos = nodeMerc(inst, home);
    driven += dv;
    // a second trip that has not started yet is the same van waiting at the warehouse: don't draw it twice
    if (r.tripOf != null && t < sc.start) return;
    if (r.tripOf == null && done && DS.sol.routes.some(q => q.tripOf === ri && t >= VRP.schedule(inst, q).start - 1e-9)) return;
    vans.push({ m: pos, ri, done, driven: dv });
  });
  DS.vans = vans; DS.served = served; DS.servedAll = all; DS.driven = driven; DS.lateServed = lateServed;
}

function dsRestartSolver() {
  if (!DS.reopt) { DS.solver = null; return; }
  let free = 0;
  for (const r of DS.sol.routes) free += r.closed ? 0 : r.seq.length - r.locked;
  if (free < 1) { DS.solver = null; return; }
  DS.solver = new VRP.SA(DS.inst, DS.sol, S.W, { seed: 1 + ((DS.t * 13) | 0), budgetMs: 1200, tempScale: 0.08, adaptivePenalty: false });
}
function dsAdopt() {
  const sv = DS.solver;
  if (!sv || sv.bestTrue >= DS.sum.cost - 0.5) return;
  const cand = VRP.cloneSol(sv.best);
  let bad = false;
  cand.routes.forEach((r, i) => {
    const cur = DS.sol.routes[i];
    r.locked = cur.locked; r.closed = cur.closed; r.broken = cur.broken; r.brokenAt = cur.brokenAt;
    if (cur.locked === 0) r.earliest = Math.max(r.earliest, cur.earliest);
    if (r.seq.slice(0, cur.locked).join() !== cur.seq.slice(0, cur.locked).join()) bad = true;
  });
  if (bad) return;
  const before = DS.sum;
  const cs = VRP.evaluate(DS.inst, cand, S.W);
  if (cs.cost >= before.cost - 0.5) return;
  DS.sol = cand; dsRecalc();
  const km = before.dist - DS.sum.dist, fixed = before.lateStops - DS.sum.lateStops;
  const what = [km > 0.05 ? fmt.dist(km) + ' shorter' : '', fixed > 0 ? fixed + ' fewer late' : ''].filter(Boolean).join(', ') || 'slightly better';
  if (DS.bgEntry && DS.t - DS.bgEntry.at < 45 && DS.log[0] === DS.bgEntry.e) {
    DS.bgEntry.km += km; DS.bgEntry.e.sub = `Changed stops vans haven't left for yet: ${DS.bgEntry.km > 0.05 ? fmt.dist(DS.bgEntry.km) + ' shorter so far' : what}`;
  } else {
    dsLog('best', 'Routes re-planned in the background', `Changed stops vans haven't left for yet: ${what}`);
    DS.bgEntry = { at: DS.t, km, e: DS.log[0] };
  }
}

function dsFrame(ts) {
  DS.raf = 0;
  if (S.page !== 'live' || !DS.inst) return;
  const dt = DS.lastFrame ? Math.min(100, ts - DS.lastFrame) : 16;
  DS.lastFrame = ts;
  if (DS.playing && !DS.ended && !DS.busy) {
    DS.t += dt / 1000 * DS.speed;
    if (DS.auto) dsAutoEvent();
    if (VRP.updateLocks(DS.inst, DS.sol, DS.t)) { dsRecalc(); dsRestartSolver(); }
    const allHome = DS.sol.routes.every((r, i) => r.broken || !r.seq.length || (r.closed && DS.t >= DS.disp.scheds[i].end));
    if (DS.t >= DAY_END || (allHome && DS.t > DS.inst.depot.open + 30 && DS.served.size >= DS.sum.n - DS.sum.unassigned)) dsEndDay();
  }
  if (DS.solver && !DS.solver.done) { DS.solver.step(5); dsAdopt(); }
  dsVans();
  Live.render();
  dsLoop();
}
function dsLoop() {
  if (DS.raf) return;
  if ((DS.playing && !DS.ended) || (DS.solver && !DS.solver.done)) DS.raf = requestAnimationFrame(dsFrame);
  else DS.lastFrame = 0;
}
function dsEndDay() {
  DS.playing = false; DS.ended = true;
  dsRecalc();
  const s = DS.sum;
  dsLog('best', 'Day complete', `${s.onTime} of ${s.n} delivered on time · ${s.used} vans · ${fmt.dist(s.dist)}`);
  toast(`Day complete: ${s.onTime} of ${s.n} on time, ${fmt.dist(DS.driven)} driven.`, 'good', 5000);
  Live.render(true);
  if (!DS.summaryShown) { DS.summaryShown = true; openDaySummary(); }
}

async function dsUrgent(at) {
  if (!DS.ready || DS.ended || DS.busy) return;
  const inst = DS.inst, rng = DS.rng;
  const t = Math.max(DS.t, inst.depot.open);
  const ready = Math.ceil((t + 20 + rng() * 30) / 5) * 5;
  const due = Math.min(inst.depot.close - 20, ready + 60 + Math.round(rng() * 6) * 5);
  if (due <= ready + 15) { toast('It is too late in the day for a new order.', 'bad'); return; }
  let p = at;
  if (!p) {
    const km = Geo.SIZES[S.area.size].km * 0.85;
    const pool = Geo.Roads.pois().filter(q => Geo.haversine(inst.depot, q) <= km && !inst.customers.some(c => c.label === q.name));
    const poi = pool.length ? pool[(rng() * pool.length) | 0] : null;
    p = poi ? { lat: poi.lat, lng: poi.lng, name: poi.name, icon: poi.icon } : (Geo.Roads.status === 'ready' ? Geo.Roads.randomNode(rng, { c: inst.depot, km }) : (() => { const a = rng() * 6.283, d = Math.sqrt(rng()) * km; return Geo.fromKm(Math.cos(a) * d, Math.sin(a) * d, inst.depot); })());
  }
  if (!p) return;
  const s = Geo.Roads.snap(p);
  const k = Geo.toKm(s, inst.depot);
  const c = { uid: uid(), name: p.name || 'New order ' + (++DS.orderNo), icon: p.icon || 'home', lat: s.lat, lng: s.lng, x: k.x, y: k.y,
    demand: PARCEL.M.units, ready, due, service: S.settings.unloadMin, urgent: true, priority: true };
  let row = null;
  if (Geo.Router.active() && inst.road) {
    DS.busy = true; Live.render(true);
    const pts = [{ uid: 'depot', lat: inst.depot.lat, lng: inst.depot.lng }].concat(inst.customers.map(x => ({ uid: x.uid, lat: x.lat, lng: x.lng })), [{ uid: c.uid, lat: c.lat, lng: c.lng }]);
    await Geo.Router.ensure(pts);
    row = ['depot'].concat(inst.customers.map(x => x.uid)).map(u => Geo.Router.km(c.uid, u));
    DS.busy = false;
    if (row.some(v => v == null || !isFinite(v))) row = null;
  }
  if (DS.inst !== inst) return;
  if (warehouses().length > 1) c.grp = DS.whSel >= 0 ? DS.whSel : nearestWh(S.area, c);
  const node = VRP.addCustomer(inst, c, row);
  VRP.updateLocks(inst, DS.sol, DS.t);
  const r = VRP.cheapestInsertion(inst, DS.sol, node, S.W);
  dsRecalc();
  S.map.pulse(nodeMerc(inst, node), Theme.c.primary, 1500);
  DS.events.push({ t: DS.t, kind: 'order', name: c.name, van: r ? r.route : -1 });
  if (r) dsLog('event', `New urgent order: ${c.name}, ${fmt.time(ready)}–${fmt.time(due)}`, `Given to ${vanName(r.route)} as stop ${r.pos + 1}. ${DS.disp.late.has(node) ? 'It will arrive late.' : 'It will arrive on time.'}`);
  else dsLog('bad', `New order ${c.name} could not be placed`, 'Every van has finished or broken down.');
  dsRestartSolver(); dsLoop(); Live.render(true);
}
function dsCancel(node) {
  const c = DS.inst.customers[node - 1];
  if (!c || c.cancelled) return;
  if (c.pickup) { toast('This is where a van collects parcels from a broken-down van. It cannot be cancelled.', 'bad', 4200); return; }
  if (DS.served.has(node)) { toast(`${c.label} already has the parcel.`, 'bad'); return; }
  const ri = DS.disp.routeOf.get(node), r = DS.sol.routes[ri], pos = r.seq.indexOf(node);
  if (pos < r.locked) { toast(`Too late to cancel: ${vanName(ri)} is already on its way to ${c.label}.`, 'bad', 4200); return; }
  r.seq.splice(pos, 1); c.cancelled = true;
  dsRecalc();
  DS.events.push({ t: DS.t, kind: 'cancel', name: c.label });
  dsLog('event', `${c.label} cancelled the order`, `Taken off ${vanName(ri)}'s route.`);
  DS.selected = null;
  dsRestartSolver(); dsLoop(); Live.render(true);
}
// Which warehouses are asked to help after a breakdown at point p, in order. A breakdown inside
// another warehouse's zone (helpKm around it) is handled by that warehouse first; then the van's
// own warehouse; then the others by distance.
function helpOrder(own, p) {
  const W = warehouses();
  if (W.length < 2) return { groups: null, inZone: false };
  const live = W.map((w, k) => k).filter(k => DS.whSel < 0 || k === DS.whSel);
  const d = k => Geo.haversine(W[k], p);
  const byDist = live.slice().sort((a, b) => d(a) - d(b));
  const near = byDist[0];
  const inZone = near !== own && d(near) <= helpKm() && d(near) < d(own);
  const groups = inZone ? [near, own] : [own];
  for (const k of byDist) if (!groups.includes(k)) groups.push(k);
  return { groups: groups.filter(k => live.includes(k)), inZone };
}
// A van breaks down. Its parcels are still inside it, so another van must drive to it,
// take them over and deliver them (VRP.rescue picks which van and in what order).
async function dsBreakdown(ri) {
  const r = DS.sol.routes[ri];
  if (!r || r.broken || !r.seq.length || DS.busy) return;
  const sc = DS.disp.scheds[ri];
  if (DS.t >= sc.end) { toast(`${vanName(ri)} has already finished.`, 'bad'); return; }
  if (DS.t < sc.start) { toast(`${vanName(ri)} hasn't left the warehouse yet.`, 'bad'); return; }
  const inst = DS.inst, t = DS.t;
  const v = DS.vans.find(x => x.ri === ri);
  const before = VRP.evaluate(inst, DS.sol, S.W);
  const keep = sc.stops.filter(st => st.end <= t).map(st => st.node);
  const left = r.seq.filter(n => !keep.includes(n));
  r.seq = keep; r.locked = keep.length; r.closed = true; r.broken = true; r.brokenT = t;
  r.brokenAt = v ? v.m : nodeMerc(inst, 0); r.drivenAtBreak = v ? v.driven : 0;
  // Where are the parcels? Normally in the broken van; parcels it was still on its way to
  // collect from an earlier breakdown are still at that earlier spot.
  const here = [], older = new Map();
  for (const n of left) {
    const c = inst.customers[n - 1];
    if (c.pickup) { c.cancelled = true; continue; }
    const pk = c.viaPickup;
    if (pk && left.includes(pk)) { if (!older.has(pk)) older.set(pk, []); older.get(pk).push(n); }
    else here.push(n);
  }
  const name = vanName(ri);
  const parcels = here.length + [...older.values()].reduce((a, x) => a + x.length, 0);
  dsLog('bad', `${name} broke down`, parcels ? `It stopped with ${parcels} parcel${parcels > 1 ? 's' : ''} still to deliver. Sending a van to collect ${parcels > 1 ? 'them' : 'it'}…` : 'It had no parcels left.');
  S.map.pulse(r.brokenAt, Theme.c.late, 1500);
  const outs = [];
  if (here.length) {
    const ll = Geo.unmerc(r.brokenAt.x, r.brokenAt.y), k = Geo.toKm(ll, inst.depot);
    const uid = 'breakdown-' + (++DS.brkNo);
    let row = null;
    if (Geo.Router.active() && inst.road) {
      DS.busy = true; Live.render(true);
      try {
        const pts = [{ uid: 'depot', lat: inst.depot.lat, lng: inst.depot.lng }].concat(inst.customers.filter(x => x.uid).map(x => ({ uid: x.uid, lat: x.lat, lng: x.lng })), [{ uid, lat: ll.lat, lng: ll.lng }]);
        await Geo.Router.ensure(pts);
        row = ['depot'].concat(inst.customers.map(x => x.uid)).map(u => u ? Geo.Router.km(uid, u) : null);
        if (row.some(x => x == null || !isFinite(x))) row = null;
      } catch (e) { row = null; }
      DS.busy = false;
    }
    if (DS.inst !== inst) return;
    VRP.updateLocks(inst, DS.sol, t);
    const help = helpOrder(r.grp || 0, ll);
    DS.lastHelp = help;
    outs.push(VRP.rescue(inst, DS.sol, S.W, t, { lat: ll.lat, lng: ll.lng, x: k.x, y: k.y, row }, here, { fromName: name, uid, fromVan: ri, groups: help.groups }));
  }
  for (const [pk, nodes] of older) {
    const p = inst.customers[pk - 1];
    const row = inst.road ? Array.from(inst.D.subarray(pk * inst.N, pk * inst.N + inst.N)) : null;
    VRP.updateLocks(inst, DS.sol, t);
    outs.push(VRP.rescue(inst, DS.sol, S.W, t, { lat: p.lat, lng: p.lng, x: p.x, y: p.y, row }, nodes, { fromName: p.spotOf || name, uid: p.uid, fromVan: p.fromVan, groups: helpOrder(r.grp || 0, p).groups }));
  }
  dsRecalc();
  const after = DS.sum;
  const helpers = [];
  for (const out of outs) for (const a of out.assignments) {
    const n = a.nodes.length, what = `${n} parcel${n > 1 ? 's' : ''}`;
    const who = vanName(a.route);
    const other = warehouses().length > 1 && (a.grp || 0) !== (r.grp || 0);
    const via = other ? ` (${whName(a.grp || 0)} is the nearest warehouse${DS.lastHelp && DS.lastHelp.inZone ? `: the breakdown is inside its ${helpKm()} km zone` : ''}; the van returns there afterwards)` : '';
    const how = (a.kind === 'running' ? `${who} drives to ${name} ${a.ownFirst > 0 ? `after ${a.ownFirst} more of its own stop${a.ownFirst > 1 ? 's' : ''} (to make room)` : 'right after its current stop'}, collects ${what} at about ${fmt.time(a.arrive)} and delivers ${n > 1 ? 'them' : 'it'}.`
      : a.kind === 'second' ? `No van is out on the road, so ${vanName(a.tripOf)} leaves the warehouse again (2nd trip), collects ${what} at about ${fmt.time(a.arrive)}, delivers ${n > 1 ? 'them' : 'it'} and returns.`
      : `${who} leaves ${other ? whName(a.grp || 0) : 'the warehouse'} now, collects ${what} at about ${fmt.time(a.arrive)}, delivers ${n > 1 ? 'them' : 'it'} and returns.`) + via;
    dsLog('event', `${who} goes to collect parcels from ${name}`, how);
    helpers.push({ route: a.route, kind: a.kind, nodes: a.nodes.slice(), arrive: a.arrive, grp: a.grp || 0, other });
  }
  const lost = outs.reduce((x, o) => x + o.unserved.length, 0);
  if (lost) dsLog('bad', `${lost} parcel${lost > 1 ? 's' : ''} could not be collected`, 'No van has room for them today.');
  DS.events.push({ t, kind: 'breakdown', van: ri, grp: r.grp || 0, name, parcels, helpers, lost, extraKm: after.dist - before.dist, lateBefore: before.lateStops, lateAfter: after.lateStops });
  dsRestartSolver(); dsLoop(); Live.render(true);
}
function dsTraffic(on) {
  DS.rushOn = on; DS.inst.rush = on; DS.inst.rushSince = on ? DS.t : -1e9;
  DS.events.push({ t: DS.t, kind: on ? 'rushOn' : 'rushOff' });
  const before = DS.sum; dsRecalc();
  dsLog('event', on ? 'Heavy traffic from now on' : 'Traffic back to normal', on ? `Trips around 1 PM and 6 PM now take up to 80% longer. ${DS.sum.lateStops > before.lateStops ? `${DS.sum.lateStops - before.lateStops} more deliveries may be late; re-planning…` : 'Re-planning…'}` : 'Re-planning with normal travel times.');
  dsRestartSolver(); dsLoop(); Live.render(true);
}
function dsAutoEvent() {
  if (DS.t - DS.lastAuto < DS.autoGap || DS.t > DS.inst.depot.close - 120) return;
  DS.lastAuto = DS.t; DS.autoGap = 35 + DS.rng() * 40;
  if (DS.rng() < 0.75) dsUrgent(null);
  else {
    const pending = [];
    DS.sol.routes.forEach(r => r.seq.forEach((n, k) => { if (k >= r.locked && !r.closed && !DS.inst.customers[n - 1].pickup) pending.push(n); }));
    if (pending.length > 3) dsCancel(pending[(DS.rng() * pending.length) | 0]);
  }
}

const Live = {
  lastPane: 0,
  mount() {
    const panel = $('#panel'); panel.innerHTML = '';
    $('#mapTools').innerHTML = '';
    if (!planIsCurrent()) {
      panel.innerHTML = `<div class="page"><header class="page-h"><span class="stepno alt">${ICON.play}</span><div><h1>Live day</h1><p>Watch your vans drive their routes and handle surprises.</p></div></header>
        <section class="card"><p class="big-line">Plan your routes first.</p><p class="hint">The live day plays out the routes from step 3.</p><button class="btn primary big block" type="button" id="lvGo">Go to step 2 ${ICON.arrow}</button></section></div>`;
      $('#lvGo').onclick = () => go('plan');
      S.map.setProvider(() => S.inst ? { inst: S.inst, disp: null, opts: {} } : null);
      S.map.setHandlers({});
      return;
    }
    if (!DS.inst || DS.key !== S.plan.hash || Live.stale) { dispatchReset(); Live.stale = false; }
    panel.append(Live.dom());
    fitArea();
    S.map.setProvider(() => Live.model());
    S.map.setHandlers({
      armed: () => DS.armed,
      click(hit, m) {
        if (DS.armed && !hit) { DS.armed = false; dsUrgent(S.map.toLatLng(m)); return; }
        if (hit && hit.type === 'van') { DS.highlight = DS.highlight === hit.ri ? -1 : hit.ri; Live.render(true); return; }
        DS.selected = hit && hit.type === 'customer' ? hit.node : null;
        Live.render(true);
      }
    });
    Live.render(true);
    dsLoop();
  },
  model() {
    if (!DS.inst || !DS.disp) return null;
    return { inst: DS.inst, disp: DS.disp, legs: dsLegs(),
      opts: { rings: warehouses().length > 1 ? warehouses().map((w, k) => ({ center: w, km: helpKm(), color: whColor(k) })).filter((x, k) => DS.whSel < 0 || k === DS.whSel) : null,
        time: DS.t, served: DS.servedAll, vans: DS.vans, highlight: DS.highlight, selected: DS.selected, labels: 'none' },
      tooltip: hit => {
        if (hit.type === 'van') return `<b>${esc(vanName(hit.ri))}</b>`;
        if (hit.type === 'depot') return `<b>${esc(depotLabel(DS.inst, hit.node))}</b>`;
        const pc = DS.inst.customers[hit.node - 1];
        if (pc && pc.pickup) { const st = DS.disp.stopOf.get(hit.node), rr = DS.disp.routeOf.get(hit.node); return `<b>${esc(pc.label)}</b>${st ? `<br>${esc(vanName(rr))} arrives ${fmt.time(st.begin)}` : ''}${DS.servedAll.has(hit.node) ? '<br>Collected ✓' : ''}`; }
        return tipFor(DS.inst, DS.disp, hit.node) + (DS.served.has(hit.node) ? '<br>Delivered ✓' : '');
      } };
  },
  dom() {
    const w = h('div', { class: 'page' });
    w.innerHTML = `
      <header class="page-h"><span class="stepno alt">${ICON.play}</span><div><h1>Live day</h1><p>Your vans drive their routes. Add surprises and watch the plan adapt.</p></div></header>
      <section class="card clockcard">
        <div class="clock"><div class="time" id="lvTime"></div><div class="dayline"><i id="lvDay"></i></div><div class="daylabels"><span id="lvOpen"></span><span id="lvClose"></span></div></div>
        <div class="row-2 tight"><button class="btn primary big" type="button" id="lvPlay"></button><button class="btn" type="button" id="lvRestart">${ICON.undo} Start again</button></div>
        <div class="field"><span class="lbl">Speed</span><div id="lvSpeed"></div></div>
        <div class="field" id="lvWhField" hidden><span class="lbl">Simulate</span><div id="lvWh"></div></div>
      </section>
      <section class="stats card" id="lvStats"></section>
      <section class="card">
        <div class="card-h"><h2>Surprises</h2></div>
        <div class="events">
          <button class="ev" type="button" id="lvOrder"><span class="evi">${svgIcon('bolt')}</span><b>New urgent order</b><small>A customer calls in</small></button>
          <button class="ev" type="button" id="lvBreak"><span class="evi bad">${ICON.wrench}</span><b>Van breaks down</b><small>Pick a van below</small></button>
          <button class="ev" type="button" id="lvTraffic"><span class="evi">${svgIcon('truck')}</span><b id="lvTrafficB">Heavy traffic</b><small>Slower midday trips</small></button>
        </div>
        <div class="field" id="lvVanPick"><span class="lbl">Which van breaks down?</span><select id="lvVan"></select></div>
        <p class="hint">Tip: click a customer on the map to cancel their order. Stops a van has already set off for can't change.</p>
        <div id="lvExpert"></div>
      </section>
      <div class="compare-strip" id="lvDone" hidden></div>
      <section class="card"><div class="card-h"><h2>What's happening</h2></div><div id="lvLog" class="logbox"></div></section>`;
    const q = s => $(s, w);
    q('#lvPlay').onclick = () => { if (DS.ended) dispatchReset(); DS.playing = !DS.playing; if (DS.playing && !DS.solver) dsRestartSolver(); dsLoop(); Live.render(true); };
    q('#lvRestart').onclick = () => { dispatchReset(); dsLoop(); Live.render(true); };
    q('#lvOrder').onclick = () => dsUrgent(null);
    q('#lvBreak').onclick = () => { const v = q('#lvVan').value; if (v !== '') dsBreakdown(+v); };
    q('#lvTraffic').onclick = () => dsTraffic(!DS.rushOn);
    return w;
  },
  render(heavy) {
    if (S.page !== 'live' || !DS.inst || !$('#lvTime')) return;
    S.map.requestDraw();
    const inst = DS.inst, s = DS.sum;
    const cp = fmt.clockParts(Math.min(DS.t, 1439));
    $('#lvTime').innerHTML = `${cp.hm}<small>${cp.ap}</small>`;
    $('#lvDay').style.width = (clamp((DS.t - inst.depot.open) / (inst.depot.close - inst.depot.open), 0, 1) * 100) + '%';
    $('#lvOpen').textContent = fmt.time(inst.depot.open); $('#lvClose').textContent = fmt.time(inst.depot.close);
    const play = $('#lvPlay');
    play.innerHTML = DS.ended ? ICON.undo + ' New day' : DS.playing ? ICON.pause + ' Pause' : ICON.play + (DS.t > inst.depot.open ? ' Continue' : ' Start the day');
    const busy = DS.ended || DS.busy;
    $('#lvOrder').disabled = busy; $('#lvTraffic').disabled = busy;
    $('#lvTraffic').classList.toggle('on', DS.rushOn);
    $('#lvTrafficB').textContent = DS.rushOn ? 'Traffic is heavy (tap to clear)' : 'Heavy traffic';
    $('#mapProg').style.width = '0%';
    // Vans that are on the road right now (can break down)
    const out = DS.sol.routes.map((r, i) => ({ r, i })).filter(x => x.r.seq.length && !x.r.broken && DS.t >= DS.disp.scheds[x.i].start && DS.t < DS.disp.scheds[x.i].end);
    const vkey = out.map(x => x.i).join(',') + '|' + busy;
    if (heavy || vkey !== Live.vkey) {
      Live.vkey = vkey;
      const sel = $('#lvVan'), prev = sel.value;
      sel.innerHTML = out.length ? out.map(x => `<option value="${x.i}">${esc(vanName(x.i))}</option>`).join('') : '<option value="">No van is on the road yet</option>';
      if (out.some(x => String(x.i) === prev)) sel.value = prev;
      $('#lvBreak').disabled = busy || !out.length;
    }
    if (heavy) {
      $('#lvSpeed').replaceChildren(seg(SPEEDS, DS.speed, v => { DS.speed = v; store.set('liveSpeed', v); Live.render(true); }, 'Speed'));
      const W = warehouses();
      $('#lvWhField').hidden = W.length < 2;
      if (W.length > 1) $('#lvWh').replaceChildren(seg([{ v: -1, label: 'All warehouses' }].concat(W.map((w, k) => ({ v: k, label: w.name }))), DS.whSel, v => {
        if (v === DS.whSel) return;
        DS.whSel = v; dispatchReset(); dsLoop(); Live.render(true);
        toast(v < 0 ? 'Simulating every warehouse together.' : `Simulating only ${W[v].name}.`, 'good');
      }, 'Which warehouse to simulate'));
      const ex = $('#lvExpert');
      ex.innerHTML = S.settings.expert ? `<label class="switch"><span class="txt"><b>Random surprises</b><small>Orders and cancellations arrive on their own</small></span><input type="checkbox" id="lvAuto" ${DS.auto ? 'checked' : ''}></label>
        <label class="switch"><span class="txt"><b>Re-plan in the background</b><small>Keep improving stops vans haven't left for</small></span><input type="checkbox" id="lvReopt" ${DS.reopt ? 'checked' : ''}></label>` : '';
      if (S.settings.expert) {
        $('#lvAuto').onchange = e => { DS.auto = e.target.checked; DS.lastAuto = DS.t; };
        $('#lvReopt').onchange = e => { DS.reopt = e.target.checked; if (DS.reopt) dsRestartSolver(); else DS.solver = null; dsLoop(); };
      }
      const dn = $('#lvDone');
      dn.hidden = !DS.ended;
      if (DS.ended) { dn.innerHTML = `<span><b>Day complete.</b> ${s.onTime} of ${s.n} on time · ${fmt.dist(DS.driven)}</span><button class="btn sm" type="button" id="lvReport">${ICON.report} Day summary</button>`; $('#lvReport').onclick = () => openDaySummary(); }
      Live.renderCard();
    }
    $('#lvStats').innerHTML = `
      <div><span>Delivered</span><b>${DS.served.size}<small>/${s.n}</small></b></div>
      <div><span>Late so far</span><b class="${DS.lateServed ? 'late' : 'ok'}">${DS.lateServed}</b></div>
      <div><span>Expected late</span><b class="${s.lateStops ? 'late' : 'ok'}">${s.lateStops}</b></div>
      <div><span>Driven</span><b>${fmt.dist(DS.driven)}</b></div>`;
    const now = performance.now();
    if (heavy || now - Live.lastPane > 400) { $('#lvLog').innerHTML = logHTML(DS.log); Live.lastPane = now; }
  },
  renderCard() {
    const card = $('#mapCard');
    if (!DS.selected || !DS.inst.customers[DS.selected - 1]) { card.hidden = true; return; }
    const inst = DS.inst, node = DS.selected, c = inst.customers[node - 1];
    const served = DS.served.has(node), st = DS.disp.stopOf.get(node), ri = DS.disp.routeOf.get(node);
    card.hidden = false;
    card.innerHTML = `<header><h4>${svgIcon(c.icon || 'home')} ${esc(c.label)}</h4></header>
      <p>${served ? '<span class="badge ok">Delivered</span>' : st ? `${esc(vanName(ri))} arrives at <b>${fmt.time(st.begin)}</b>${st.late > 0.5 ? ` <span class="badge late">${Math.round(st.late)} min late</span>` : ''}` : 'Not planned'}</p>
      ${!served && !DS.ended && !c.cancelled ? `<button class="btn sm danger" type="button" id="cardCancel">${ICON.ban} Cancel this order</button>` : ''}`;
    const close = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close' }); close.innerHTML = ICON.close; close.onclick = () => { DS.selected = null; Live.render(true); };
    $('header', card).append(close);
    const cc = $('#cardCancel', card); if (cc) cc.onclick = () => dsCancel(node);
  }
};
Bus.on('plan', () => { Live.stale = true; DS.playing = false; });
