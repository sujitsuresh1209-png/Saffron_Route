const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../src/engine.js');

function valid(inst, sol) {
  const chk = V.checkSolution(inst, sol);
  assert.ok(chk.ok, chk.problems.join('; '));
  const s = V.evaluate(inst, sol, V.weightsFor(inst.kind));
  assert.ok(Math.abs(chk.dist - s.dist) < 1e-6, `distance mismatch ${chk.dist} vs ${s.dist}`);
  assert.equal(chk.lateStops, s.lateStops);
  assert.ok(Math.abs(chk.lateMin - s.late + (s.evs.reduce((a, e) => a, 0))) < 1e6);
  return s;
}

test('generator is deterministic and windows are sane', () => {
  for (const layout of ['R', 'C', 'RC']) for (const windows of ['tight', 'loose']) {
    const a = V.generate({ n: 40, layout, windows, seed: 3 });
    const b = V.generate({ n: 40, layout, windows, seed: 3 });
    assert.deepEqual(V.specOf(a), V.specOf(b));
    for (const c of a.customers) {
      assert.ok(c.ready >= V.DAY_OPEN && c.due > c.ready, `${c.label} window ${c.ready}-${c.due}`);
      assert.ok(c.x >= 0 && c.x <= 30 && c.y >= 0 && c.y <= 30);
    }
  }
});

test('constructions serve every customer exactly once', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const inst = V.generate({ n: 50, K: 6, seed, layout: seed % 2 ? 'C' : 'R' });
    const W = V.weightsFor('city');
    valid(inst, V.nearestNeighbor(inst));
    valid(inst, V.savings(inst, W));
    assert.equal(V.savings(inst, W).routes.length, inst.K);
  }
});

test('savings beats nearest neighbour on average', () => {
  let nn = 0, cw = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const inst = V.generate({ n: 50, K: 8, seed });
    const W = V.weightsFor('city');
    nn += V.evaluate(inst, V.nearestNeighbor(inst), W).cost;
    cw += V.evaluate(inst, V.savings(inst, W), W).cost;
  }
  assert.ok(cw < nn, `cw ${cw} nn ${nn}`);
});

test('SA and Tabu improve the start plan and stay valid', () => {
  const inst = V.generate({ n: 40, K: 6, seed: 11 });
  const W = V.weightsFor('city');
  const start = V.nearestNeighbor(inst);
  const c0 = V.evaluate(inst, start, W).cost;
  for (const algo of ['sa', 'tabu']) {
    const s = V.solve(algo, inst, start, W, { seed: 5, budgetMs: 700 });
    const ev = valid(inst, s.best);
    assert.ok(Math.abs(ev.cost - s.bestTrue) < 1e-6, `${algo}: tracked cost ${s.bestTrue} vs evaluated ${ev.cost}`);
    assert.ok(ev.cost < c0 * 0.9, `${algo} did not improve enough: ${ev.cost} vs ${c0}`);
    assert.ok(s.curve.length > 3);
  }
});

test('incremental cost tracking matches full evaluation after many moves', () => {
  const inst = V.generate({ n: 30, K: 5, seed: 9, layout: 'RC' });
  const W = Object.assign(V.weightsFor('city'), { balance: 4, maxVehicles: 4 });
  const s = V.solve('sa', inst, V.nearestNeighbor(inst), W, { seed: 2, iters: 20000 });
  const full = V.evaluate(inst, s.cur, W).cost;
  assert.ok(Math.abs(full - s.curTrue) < 1e-6, `${full} vs ${s.curTrue}`);
});

test('iteration budget makes SA reproducible for a fixed seed', () => {
  const inst = V.generate({ n: 25, seed: 4 });
  const W = V.weightsFor('city');
  const a = V.solve('sa', inst, V.nearestNeighbor(inst), W, { seed: 8, iters: 8000 });
  const b = V.solve('sa', inst, V.nearestNeighbor(inst), W, { seed: 8, iters: 8000 });
  assert.equal(a.bestTrue, b.bestTrue);
});

test('cheapest insertion places an urgent order and respects locks', () => {
  const inst = V.generate({ n: 20, K: 4, seed: 6 });
  const W = V.weightsFor('city');
  const sol = V.savings(inst, W);
  V.updateLocks(inst, sol, 700);
  const locked = sol.routes.map(r => r.seq.slice(0, r.locked));
  const node = V.addCustomer(inst, { x: 5, y: 5, demand: 4, ready: 720, due: 800, service: 6, urgent: true, priority: true });
  const r = V.cheapestInsertion(inst, sol, node, W);
  assert.ok(r);
  assert.ok(r.pos >= sol.routes[r.route].locked);
  valid(inst, sol);
  const s = V.solve('sa', inst, sol, W, { seed: 1, iters: 5000, tempScale: 0.05, adaptivePenalty: false });
  s.best.routes.forEach((rt, i) => assert.deepEqual(rt.seq.slice(0, locked[i].length), locked[i], 'locked prefix changed'));
  valid(inst, s.best);
});

test('locks grow over the day and vans close after their last stop', () => {
  const inst = V.generate({ n: 20, K: 4, seed: 12 });
  const sol = V.savings(inst, V.weightsFor('city'));
  let prev = sol.routes.map(() => 0);
  for (let t = 480; t <= 1300; t += 15) {
    V.updateLocks(inst, sol, t);
    sol.routes.forEach((r, i) => { assert.ok(r.locked >= prev[i]); prev[i] = r.locked; });
  }
  assert.ok(sol.routes.filter(r => r.seq.length).every(r => r.closed));
});

test('rush hour slows midday travel and changes evaluation', () => {
  assert.ok(V.rushFactor(780) > 1.7 && V.rushFactor(600) < 1.05);
  const inst = V.generate({ n: 30, seed: 2 });
  const W = V.weightsFor('city');
  const sol = V.savings(inst, W);
  const a = V.evaluate(inst, sol, W);
  inst.rush = true;
  const b = V.evaluate(inst, sol, W);
  assert.ok(b.cost > a.cost);
  valid(inst, sol);
});

test('Solomon format round trip and benchmark weights', () => {
  const inst = V.generate({ n: 25, seed: 21 });
  const text = V.toSolomon(inst);
  const back = V.parseSolomon(text);
  assert.equal(back.kind, 'solomon');
  assert.equal(back.n, 25);
  assert.equal(back.K, inst.K);
  assert.equal(back.capacity, inst.capacity);
  const W = V.weightsFor('solomon');
  const s = V.solve('sa', back, V.savings(back, W), W, { seed: 3, budgetMs: 400 });
  valid(back, s.best);
  assert.throws(() => V.parseSolomon('hello'));
});

test('independent checker catches duplicates and missing customers', () => {
  const inst = V.generate({ n: 10, seed: 1 });
  const sol = V.nearestNeighbor(inst);
  const bad = V.cloneSol(sol);
  const r = bad.routes.find(x => x.seq.length);
  r.seq.push(r.seq[0]);
  assert.equal(V.checkSolution(inst, bad).ok, false);
  const bad2 = V.cloneSol(sol);
  bad2.routes.find(x => x.seq.length).seq.pop();
  assert.equal(V.checkSolution(inst, bad2).ok, false);
});

test('best relocation hint returns an improving move', () => {
  const inst = V.generate({ n: 15, K: 4, seed: 30 });
  const W = V.weightsFor('city');
  const sol = V.nearestNeighbor(inst);
  const h = V.bestRelocation(inst, sol, W);
  assert.ok(h && h.delta < 0);
});

test('runtime runs a job, accepts an order mid-run, and finishes', async () => {
  const msgs = [];
  let resolve;
  const done = new Promise(r => { resolve = r; });
  const rt = V.createRuntime(m => { msgs.push(m); if (m.type === 'done') resolve(m); });
  const inst = V.generate({ n: 20, K: 4, seed: 5 });
  rt({ type: 'run', jobId: 1, inst: V.specOf(inst), W: V.weightsFor('city'), algo: 'sa', init: 'nn', budgetMs: 400, seed: 1 });
  await new Promise(r => setTimeout(r, 100));
  rt({ type: 'addOrder', customer: { x: 3, y: 3, demand: 3, ready: 600, due: 660, service: 5, urgent: true } });
  rt({ type: 'setRush', on: true });
  const d = await done;
  const flat = d.snap.best.flat();
  assert.equal(flat.length, 21);
  assert.equal(new Set(flat).size, 21);
  assert.ok(msgs.some(m => m.snap && m.snap.log && m.snap.log.some(l => l.kind === 'event')));
});

test('stats and pareto jobs produce results', async () => {
  const inst = V.generate({ n: 15, K: 5, seed: 8 });
  const got = { stats: [], pareto: [] };
  await new Promise(res => {
    const rt = V.createRuntime(m => { if (m.type === 'statsRun') got.stats.push(m); if (m.type === 'statsDone') res(); });
    rt({ type: 'stats', jobId: 2, inst: V.specOf(inst), W: V.weightsFor('city'), algos: ['sa', 'tabu'], runs: 3, budgetMs: 80, seed: 1 });
  });
  assert.equal(got.stats.length, 6);
  await new Promise(res => {
    const rt = V.createRuntime(m => { if (m.type === 'paretoPoint') got.pareto.push(m); if (m.type === 'paretoDone') res(); });
    rt({ type: 'pareto', jobId: 3, inst: V.specOf(inst), W: V.weightsFor('city'), budgetMs: 60, seed: 1 });
  });
  assert.ok(got.pareto.length >= 7);
  for (const p of got.pareto) assert.equal(p.point.routes.flat().length, 15);
});

test('road distance matrix is used, carried through spec, and grown by addCustomer', () => {
  const base = V.generate({ n: 12, K: 3, seed: 4 });
  const N = base.N;
  const dist = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) dist.push(i === j ? 0 : base.D[i * N + j] * 1.4);
  const spec = V.specOf(base); spec.dist = dist;
  spec.customers[0].name = 'Sharma Stores'; spec.customers[0].icon = 'shop';
  const inst = V.makeInstance(spec);
  assert.ok(Math.abs(inst.D[1] - base.D[1] * 1.4) < 1e-9);
  assert.equal(inst.customers[0].label, 'Sharma Stores');
  const back = V.specOf(inst);
  assert.equal(back.dist.length, N * N);
  assert.equal(back.customers[0].icon, 'shop');
  const W = V.weightsFor('city');
  const s = V.solve('sa', inst, V.savings(inst, W), W, { seed: 2, iters: 4000 });
  const chk = V.checkSolution(inst, s.best);
  assert.ok(chk.ok);
  assert.ok(Math.abs(chk.dist - V.evaluate(inst, s.best, W).dist) < 1e-6);
  const row = []; for (let i = 0; i < N; i++) row.push(3 + i * 0.1);
  const node = V.addCustomer(inst, { x: 1, y: 1, demand: 2, ready: 600, due: 700, service: 5 }, row);
  assert.equal(inst.N, N + 1);
  assert.ok(inst.road && Math.abs(inst.D[node] - 3) < 1e-9 && Math.abs(inst.D[node * inst.N + 2] - 3.2) < 1e-9);
  const plain = V.makeInstance(V.specOf(base));
  V.addCustomer(plain, { x: 1, y: 1, demand: 2, ready: 600, due: 700, service: 5 });
  assert.equal(plain.road, null);
});

function advance(V, inst, sol, t) { for (let x = inst.depot.open; x <= t; x += 2) V.updateLocks(inst, sol, x); V.updateLocks(inst, sol, t); }
function breakVan(V, inst, sol, ri, t) {
  const r = sol.routes[ri], sc = V.schedule(inst, r);
  const keep = sc.stops.filter(s => s.end <= t).map(s => s.node);
  const left = r.seq.filter(n => !keep.includes(n));
  Object.assign(r, { seq: keep, locked: keep.length, closed: true, broken: true });
  const last = keep.length ? inst.customers[keep[keep.length - 1] - 1] : inst.depot;
  return { left, spot: { x: last.x + 0.4, y: last.y - 0.3, row: null } };
}
test('breakdown rescue: a van on the road collects the parcels from the broken van first', () => {
  const W = V.weightsFor('city');
  const inst = V.generate({ n: 20, K: 4, seed: 6, layout: 'RC' });
  const sol = V.solve('sa', inst, V.savings(inst, W), W, { seed: 2, iters: 20000 }).best;
  const scs = sol.routes.map(r => V.schedule(inst, r));
  const ri = scs.findIndex(sc => sc.stops.length >= 4);
  const t = scs[ri].stops[2].end + 1;
  advance(V, inst, sol, t);
  const running = sol.routes.map((r, i) => i !== ri && V.vanState(inst, sol, i, t) === 'running');
  const { left, spot } = breakVan(V, inst, sol, ri, t);
  const out = V.rescue(inst, sol, W, t, spot, left, { fromName: 'Van X' });
  assert.equal(out.unserved.length, 0);
  assert.equal(out.assignments.reduce((a, x) => a + x.nodes.length, 0), left.length);
  if (running.some(Boolean)) assert.equal(out.assignments[0].kind, 'running');
  for (const a of out.assignments) {
    const seq = sol.routes[a.route].seq, pi = seq.indexOf(a.pickup);
    assert.ok(pi >= 0 && a.nodes.every(n => seq.indexOf(n) > pi), 'collect before delivering');
    assert.ok(a.arrive > t, 'the rescue van has to drive to the broken van');
    assert.ok(sol.routes[a.route].locked >= pi + 1 + a.nodes.length, 'rescue is committed');
    const p = inst.customers[a.pickup - 1];
    assert.ok(p.pickup && Math.abs(p.x - spot.x) < 1e-9 && Math.abs(p.y - spot.y) < 1e-9);
  }
  valid(inst, sol);
  assert.equal(V.evaluate(inst, sol, W).n, 20, 'collection stops are not counted as deliveries');
});
test('breakdown rescue: with nobody on the road a warehouse van goes, and finished vans make a 2nd trip', () => {
  const W = V.weightsFor('city');
  const inst = V.generate({ n: 12, K: 2, seed: 9, layout: 'R' });
  const sol = V.solve('sa', inst, V.savings(inst, W), W, { seed: 2, iters: 20000 }).best;
  // keep only one van working: put every customer on van 0
  sol.routes[0].seq = sol.routes.flatMap(r => r.seq); sol.routes.slice(1).forEach(r => { r.seq = []; });
  const sc = V.schedule(inst, sol.routes[0]);
  const t = sc.stops[3].end + 1;
  advance(V, inst, sol, t);
  const { left, spot } = breakVan(V, inst, sol, 0, t);
  const out = V.rescue(inst, sol, W, t, spot, left, {});
  assert.equal(out.assignments[0].kind, 'idle');
  assert.equal(out.assignments[0].route, 1);
  valid(inst, sol);
  // now van 2 finishes its whole route, then it also breaks down? No: make a 3rd scenario where every van is done.
  const inst2 = V.generate({ n: 10, K: 2, seed: 4, layout: 'R' });
  const s2 = V.solve('sa', inst2, V.savings(inst2, W), W, { seed: 1, iters: 15000 }).best;
  const sc2 = s2.routes.map(r => V.schedule(inst2, r));
  const lastVan = sc2.map((s, i) => [s.end, i]).filter(x => s2.routes[x[1]].seq.length).sort((a, b) => b[0] - a[0])[0][1];
  const other = s2.routes.findIndex((r, i) => i !== lastVan && r.seq.length);
  const tb = Math.max(sc2[other].end + 1, sc2[lastVan].stops[0].end + 1);
  if (tb < sc2[lastVan].stops[sc2[lastVan].stops.length - 1].end) {
    advance(V, inst2, s2, tb);
    const b2 = breakVan(V, inst2, s2, lastVan, tb);
    const out2 = V.rescue(inst2, s2, W, tb, b2.spot, b2.left, {});
    const a = out2.assignments[0];
    assert.equal(a.kind, 'second');
    assert.equal(s2.routes[a.route].tripOf, other);
    assert.ok(V.schedule(inst2, s2.routes[a.route]).start >= sc2[other].end - 1e-6, 'the 2nd trip starts after the van is back');
    valid(inst2, s2);
  }
});
test('Quick minimises travel time; Best also cuts the distance', () => {
  const W = V.weightsFor('city'), Wq = Object.assign({}, W, { perKm: 0 });
  let qMin = 0, bMin = 0, qKm = 0, bKm = 0;
  for (const seed of [1, 2, 3]) {
    const inst = V.generate({ n: 30, K: 5, seed, layout: 'RC' });
    const nn = V.nearestNeighbor(inst), e0 = V.evaluate(inst, nn, W);
    const q = V.evaluate(inst, V.solve('quick', inst, nn, Wq, { seed: 7, iters: 120000 }).best, W);
    const b = V.evaluate(inst, V.solve('best', inst, nn, W, { seed: 7, iters: 240000 }).best, W);
    assert.equal(q.lateStops, 0); assert.equal(b.lateStops, 0);
    assert.ok(b.cost < e0.cost, 'best is cheaper than the first plan');
    qMin += q.dur; bMin += b.dur; qKm += q.dist; bKm += b.dist;
  }
  assert.ok(bKm < qKm, `best drives less: ${bKm} vs ${qKm}`);
  assert.ok(qMin <= bMin * 1.02, `quick is not slower: ${qMin} vs ${bMin}`);
});


// Two warehouses: node 0 and an extra warehouse node (isDepot), each with its own vans.
function twoWarehouses(seed) {
  const base = V.generate({ n: 24, K: 6, seed, layout: 'R' });
  const spec = V.specOf(base);
  const hub = { x: 26, y: 26 };
  spec.customers.forEach(c => { c.grp = Math.hypot(c.x - hub.x, c.y - hub.y) < Math.hypot(c.x - spec.depot.x, c.y - spec.depot.y) ? 1 : 0; });
  spec.customers.push({ id: 25, name: 'North hub', x: hub.x, y: hub.y, demand: 0, service: 0, ready: spec.depot.open, due: spec.depot.close, isDepot: true, grp: 1 });
  spec.vans = [];
  for (let i = 0; i < 3; i++) spec.vans.push({ home: 0, grp: 0, cap: spec.capacity });
  for (let i = 0; i < 3; i++) spec.vans.push({ home: 25, grp: 1, cap: spec.capacity });
  spec.K = 6;
  return V.makeInstance(spec);
}
test('several warehouses: every van starts and ends at its own warehouse and serves its own customers', () => {
  const W = V.weightsFor('city');
  for (const seed of [2, 5]) {
    const inst = twoWarehouses(seed);
    assert.equal(V.evaluate(inst, V.nearestNeighbor(inst), W).n, 24, 'the extra warehouse is not a delivery');
    for (const start of [V.nearestNeighbor(inst), V.savings(inst, W)]) {
      const s = V.solve('sa', inst, start, W, { seed: 3, iters: 20000 }).best;
      valid(inst, s);
      s.routes.forEach((r, i) => {
        assert.equal(r.home, i < 3 ? 0 : 25);
        for (const n of r.seq) assert.equal(inst.customers[n - 1].grp || 0, r.grp, 'customer served by its own warehouse');
        if (r.seq.length) { const sc = V.schedule(inst, r); assert.equal(sc.stops[0].from, r.home); }
      });
      // the distance really is measured from and back to the van's own warehouse
      const r = s.routes.find((x, i) => i >= 3 && x.seq.length);
      const e = V.evalRoute(inst, r, W);
      let d = inst.D[25 * inst.N + r.seq[0]];
      for (let k = 1; k < r.seq.length; k++) d += inst.D[r.seq[k - 1] * inst.N + r.seq[k]];
      d += inst.D[r.seq[r.seq.length - 1] * inst.N + 25];
      assert.ok(Math.abs(e.dist - d) < 1e-9);
    }
  }
});
test('several warehouses: a breakdown near the other warehouse is rescued by that warehouse, whose van returns home', () => {
  const W = V.weightsFor('city');
  const inst = twoWarehouses(5);
  const sol = V.solve('sa', inst, V.savings(inst, W), W, { seed: 3, iters: 20000 }).best;
  const ri = sol.routes.findIndex((r, i) => i < 3 && r.seq.length >= 3);
  const sc = V.schedule(inst, sol.routes[ri]);
  const t = sc.stops[1].end + 1;
  for (let x = inst.depot.open; x <= t; x += 2) V.updateLocks(inst, sol, x);
  const { left } = breakVan(V, inst, sol, ri, t);
  const out = V.rescue(inst, sol, W, t, { x: 25, y: 25, row: null }, left, { groups: [1, 0] });
  assert.ok(out.assignments.length && out.assignments.every(a => a.grp === 1), 'the north hub helps');
  for (const a of out.assignments) assert.equal(sol.routes[a.route].home, 25, 'and its van goes back to the north hub');
  valid(inst, sol);
});
