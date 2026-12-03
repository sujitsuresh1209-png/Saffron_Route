/* ===================== Optimizer host ===================== */
const E = {};
function engine(name) { if (!E[name]) E[name] = new EngineHost(name); return E[name]; }

/* ---------- Plain-language explanations of optimizer steps (expert activity log) ---------- */
function lc(s) { return s.charAt(0).toLowerCase() + s.slice(1); }
function explain(rec, inst, algoName) {
  const t = rec.t != null ? fmt.secs(rec.t) : '';
  switch (rec.kind) {
    case 'best': {
      const bits = [];
      if (Math.abs(rec.dDist) >= 0.05) bits.push(`${rec.dDist < 0 ? '−' : '+'}${fmt.dist(Math.abs(rec.dDist), inst)}`);
      if (rec.dLate < 0) bits.push(`${-rec.dLate} late ${-rec.dLate === 1 ? 'delivery' : 'deliveries'} fixed`);
      if (rec.dLate > 0) bits.push(`${rec.dLate} more late, cheaper overall`);
      if (rec.dUsed < 0) bits.push(`${-rec.dUsed} van${rec.dUsed < -1 ? 's' : ''} freed`);
      if (!bits.length) bits.push(`cost ${fmt.signedMoney(rec.dCost, inst)}`);
      return { kind: 'best', title: rec.text, sub: bits.join(' · '), t };
    }
    case 'worse':
      return { kind: 'worse', title: `Tried a slightly worse plan on purpose: ${lc(rec.text)}`, sub: 'Early on, small setbacks are allowed so the search can escape a dead end', t };
    case 'stage':
      return { kind: 'info', title: `Step ${rec.index + 1} of ${rec.of}: ${rec.text}`, sub: rec.algo === 'tabu' ? 'Tabu search: always takes the best nearby change, and remembers recent ones so it does not go back' : 'Simulated annealing: accepts small setbacks early to escape dead ends', t };
    case 'phase':
      return { kind: 'info', title: rec.stage === 1 ? 'Getting stricter: big setbacks are no longer accepted' : 'Fine-tuning: only real improvements are kept now', sub: `Temperature ${rec.T.toFixed(2)}`, t };
    case 'tabuWorse':
      return { kind: 'worse', title: 'Took the best move available even though it is slightly worse', sub: `${rec.text}. Undoing it is blocked for ${rec.tenure} steps so the search keeps moving`, t };
    case 'aspiration':
      return { kind: 'best', title: 'Allowed a blocked move because it gives the best plan so far', sub: rec.text, t };
    case 'diversify':
      return { kind: 'info', title: 'Stuck for a while, so it shook up the best plan and searched again', sub: `${rec.kicks} customers moved at random`, t };
    case 'event':
      if (rec.event === 'order') { const c = inst.customers[rec.node - 1]; return { kind: 'event', title: `New order ${c ? c.label : ''} fitted into ${rec.route >= 0 ? vanName(rec.route) : 'the plan'}`, sub: `${algoName} keeps improving from here`, t }; }
      return { kind: 'event', title: rec.event === 'rushOn' ? 'Heavy traffic: trips around 1 PM and 6 PM are slower' : 'Traffic back to normal', sub: 'The plan was re-scored', t };
  }
  return null;
}
function logHTML(entries, empty) {
  if (!entries.length) return `<div class="empty">${empty || 'Nothing yet.'}</div>`;
  const ic = { best: '↓', worse: '↑', event: '!', info: 'i', bad: '!' };
  return '<ul class="log">' + entries.slice(0, 120).map(e =>
    `<li><span class="ic ${e.kind}">${ic[e.kind] || 'i'}</span><span class="m">${esc(e.title)}${e.sub ? `<small>${esc(e.sub)}</small>` : ''}</span><span class="t">${e.t || ''}</span></li>`).join('') + '</ul>';
}

function sumOf(inst, sol) {
  const s = VRP.evaluate(inst, sol, S.W);
  return { cost: s.cost, dist: s.dist, dur: s.dur, late: s.late, lateStops: s.lateStops, used: s.used, n: s.n, onTime: s.onTime, over: s.over, feasible: s.feasible };
}

/* ===================== Step 2: Plan routes ===================== */
const PL = { phase: 'idle', snap: null, start: null, before: null, live: null, log: [], curve: [], reveal: 1, algo: store.get('algo', 'sa'), init: store.get('init', 'nn'), budget: store.get('budget', 8), msg: '', checked: null, ops: null };
const QUALITY = { quick: { s: 10, label: 'Quick', note: 'fastest routes (least time)' }, best: { s: 20, label: 'Best', note: 'least time and distance' } };
const QUALITY_HELP = {
  quick: 'Quickest routes: every parcel on time with the least time on the road. Distance is not counted, so vans may drive a little further to save minutes.',
  best: 'Best routes: cuts the time on the road and the distance together. Tries two starting plans, then tabu search and a final polish.'
};
// Quick plans for time only (distance is free); Best uses the full cost (time and distance).
function planWeights(algo) { return algo === 'quick' ? Object.assign({}, S.W, { perKm: 0 }) : S.W; }

function planBudget() { return S.settings.expert ? PL.budget : QUALITY[S.settings.quality].s; }
function planAlgo() { return S.settings.expert ? PL.algo : (S.settings.quality === 'best' ? 'best' : 'quick'); }

async function startPlanning() {
  if (PL.phase === 'measuring' || PL.phase === 'running' || PL.phase === 'building') return;
  const issues = validate(S.area).filter(i => i.level === 'error');
  if (issues.length) { toast(issues[0].text, 'bad', 4500); go('area'); return; }
  PL.hash = null; PL.liveDisp = null; PL.snap = null;
  PL.phase = 'measuring'; PL.msg = 'Measuring road distances…'; PL.log = []; PL.curve = []; PL.snap = null; PL.checked = null;
  Plan.render();
  if (Geo.Router.active()) await precomputeRoads(f => { PL.msg = `Measuring road distances… ${Math.round(f * 100)}%`; Plan.renderStatus(); });
  rebuildInst();
  PL.hash = areaHash(S.area); PL.uids = S.uids.slice(); PL.inst = S.inst;
  const inst = S.inst, algo = planAlgo();
  const startKind = (algo === 'nn' || algo === 'cw') ? algo : (S.settings.expert ? PL.init : 'nn');
  const base = VRP.nearestNeighbor(inst);
  PL.before = sumOf(inst, base);
  PL.start = startKind === 'nn' ? base : VRP.construct(startKind, inst, S.W);
  PL.live = VRP.cloneSol(PL.start);
  PL.phase = 'building'; PL.msg = 'Drawing a quick first plan…';
  PL.log.unshift({ kind: 'info', title: `First plan: ${fmt.dist(PL.before.dist)}, ${PL.before.lateStops} late`, sub: 'Each van simply drives to the nearest customer next', t: '0.0 s' });
  Plan.render();
  PL.reveal = 0;
  const t0 = performance.now();
  await new Promise(res => { const tick = () => { PL.reveal = Math.min(1, (performance.now() - t0) / 900); S.map.requestDraw(); if (PL.reveal < 1) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
  if (PL.phase !== 'building') return;
  if (algo === 'nn' || algo === 'cw') { finishPlanning({ sol: PL.start, ms: 0, iters: 0, algo }); return; }
  PL.phase = 'running'; PL.msg = 'Trying better orders…';
  PL.algoRun = algo;
  engine('main').start('run', { inst: VRP.specOf(inst), W: planWeights(algo), algo, sol: PL.start.routes.map(r => r.seq), budgetMs: planBudget() * 1000, seed: 7 + (Date.now() % 1000) }, m => {
    if (m.type === 'error') { toast('Planning stopped: ' + m.message, 'bad'); PL.phase = 'idle'; Plan.render(); return; }
    const snap = m.snap; if (!snap) return;
    PL.snap = snap;
    for (const p of snap.curve || []) PL.curve.push([p.t / 1000, p.cur, p.best]);
    for (const rec of snap.log || []) { const e = explain(rec, inst, ALGO[algo].name); if (e) PL.log.unshift(e); }
    const prevLate = PL.liveDisp ? PL.liveDisp.late : null;
    PL.live = VRP.solFromSeqs(snap.best, null, inst);
    PL.liveDisp = planDisplay(inst, PL.live);
    if (prevLate) pulseLateChanges(prevLate, PL.liveDisp);
    if (m.type === 'done') finishPlanning({ sol: PL.live, ms: snap.elapsed, iters: snap.iter, algo, stopped: m.stopped, results: snap.results });
    else Plan.render();
  });
  Plan.render();
}
function pulseLateChanges(prevLate, disp) {
  if (!prevLate || !S.map) return;
  for (const node of prevLate) if (!disp.late.has(node) && disp.inst.customers[node - 1]) S.map.pulse(nodeMerc(disp.inst, node), Theme.c.ok);
}
// Used vans first, so they are numbered Van 1, Van 2, … without gaps.
// (with several warehouses: within each warehouse, so every van keeps its warehouse)
function compactRoutes(sol) {
  const out = [], groups = [];
  sol.routes.forEach(r => { const g = r.grp || 0; let b = groups.find(x => x.g === g); if (!b) groups.push(b = { g, rs: [] }); b.rs.push(r); });
  for (const b of groups) out.push(...b.rs.filter(r => r.seq.length), ...b.rs.filter(r => !r.seq.length));
  return Object.assign({}, sol, { routes: out });
}
function finishPlanning(r) {
  r.sol = compactRoutes(r.sol);
  const inst = PL.inst || S.inst;
  const after = sumOf(inst, r.sol);
  PL.checked = VRP.checkSolution(inst, r.sol);
  let steps = '';
  if (r.results && r.results.length > 1) {
    const first = r.results[0].cost, fin = r.results[r.results.length - 1].overall;
    steps = fin < first - 1 ? `Best search: ${r.results.length} steps; the later steps saved another ${fmt.money(first - fin, inst)} over the first search.` : `Best search: ${r.results.length} steps; all of them agreed on this plan, so it is very likely the best one.`;
  }
  S.plan = { steps, routes: r.sol.routes.map(x => x.seq), hash: PL.hash || areaHash(S.area), before: PL.before, after, algo: r.algo, ms: r.ms, iters: r.iters, at: Date.now(), roads: !!(inst.road), uids: (PL.uids || S.uids).slice() };
  store.set('plan', S.plan);
  PL.phase = 'done';
  if (r.results && r.results.length > 1) {
    const first = r.results[0].cost, last = r.results[r.results.length - 1].overall;
    PL.log.unshift({ kind: 'info', title: 'What each step of Best found', sub: r.results.map((x, k) => `${k + 1}. ${x.label}: ${fmt.money(x.cost, inst)}`).join(' · ') + (last < first - 1 ? ` → ${fmt.money(first - last, inst)} cheaper than the first search alone` : ' → the first search already found this plan; the other steps confirmed it'), t: fmt.secs(r.ms) });
  }
  PL.log.unshift({ kind: 'best', title: `Done: ${after.onTime} of ${after.n} on time, ${after.used} vans, ${fmt.dist(after.dist)}`, sub: r.iters ? `${fmt.int(r.iters)} plans tried` : '', t: fmt.secs(r.ms) });
  Plan.render();
  Bus.emit('plan');
}
function stopPlanning() { if (PL.phase === 'running') engine('main').send({ type: 'stop' }); }

function planIsCurrent() { return S.plan && S.area && S.plan.hash === areaHash(S.area) && S.plan.uids && S.plan.uids.join() === S.uids.join(); }
function currentSol() { return planIsCurrent() ? VRP.solFromSeqs(S.plan.routes, null, S.inst) : null; }

function compareHTML(b, a, inst) {
  const row = (label, bv, av, fmtv, better) => {
    const good = better(av, bv);
    return `<tr><th>${label}</th><td class="n">${fmtv(bv)}</td><td class="n ${good ? 'good' : av === bv ? '' : 'bad'}">${fmtv(av)}</td></tr>`;
  };
  return `<table class="cmp"><thead><tr><th></th><th class="n">First plan</th><th class="n">Optimized</th></tr></thead><tbody>
    ${row('Distance', b.dist, a.dist, v => fmt.dist(v, inst), (x, y) => x < y - 0.05)}
    ${row('Late deliveries', b.lateStops, a.lateStops, v => String(v), (x, y) => x < y)}
    ${row('Vans needed', b.used, a.used, v => String(v), (x, y) => x < y)}
    ${row('Time on the road', b.dur, a.dur, v => fmt.mins(v), (x, y) => x < y - 1)}
    ${S.settings.money ? row('Cost for the day', b.cost, a.cost, v => fmt.money(v, inst), (x, y) => x < y - 1) : ''}
  </tbody></table>`;
}

const Plan = {
  lastLog: 0,
  mount() {
    const panel = $('#panel'); panel.innerHTML = '';
    panel.append(Plan.dom());
    S.map.setProvider(() => Plan.model());
    S.map.setHandlers({ click(hit) { if (hit && hit.type === 'customer') toast(S.inst.customers[hit.node - 1].label); } });
    $('#mapTools').innerHTML = '';
    if (PL.phase === 'idle' && planIsCurrent()) PL.phase = 'done';
    if (PL.phase === 'done' && !planIsCurrent()) PL.phase = 'idle';
    Plan.render();
  },
  model() {
    if (!S.inst) return null;
    let disp = null;
    if (PL.phase === 'building' && PL.start) disp = planDisplay(S.inst, PL.start);
    else if (PL.phase === 'running' && PL.live) disp = PL.liveDisp || planDisplay(S.inst, PL.live);
    else if (planIsCurrent()) disp = planDisplay(S.inst, currentSol());
    return { inst: S.inst, disp, legs: legsFor(S.inst), opts: { reveal: PL.phase === 'building' ? PL.reveal : 1 },
      tooltip: hit => hit.type === 'customer' ? tipFor(S.inst, disp, hit.node) : `<b>${esc(depotLabel(S.inst, hit.node))}</b>` };
  },
  dom() {
    const w = h('div', { class: 'page' });
    w.innerHTML = `
      <header class="page-h"><span class="stepno">2</span><div><h1>Plan the routes</h1><p>SaffronRoute tries thousands of orders and keeps the best one.</p></div></header>
      <section class="card" id="plReady"></section>
      <section class="card" id="plExpert" hidden></section>
      <section class="card" id="plProgress" hidden></section>
      <section class="card" id="plResult" hidden></section>
      <section class="card" id="plTele" hidden>
        <div class="card-h"><h2>Cost over time</h2><span class="aside" id="plIter"></span></div>
        <canvas class="chart" id="plChart" aria-label="Cost of the best plan over time"></canvas>
        <div class="chart-legend"><span><i style="background:var(--primary)"></i>Best plan</span><span><i style="background:var(--muted);opacity:.6"></i>Plan being tried</span></div>
        <div class="card-h" style="margin-top:8px"><h2 id="plOpsH">Which changes help most</h2></div><div class="opbars" id="plOps"></div>
        <div class="card-h" style="margin-top:8px"><h2>What it is doing</h2></div><div id="plLog" class="logbox"></div>
      </section>`;
    return w;
  },
  render() {
    if (S.page !== 'plan' || !$('#plReady')) return;
    S.map.requestDraw();
    const a = S.area, n = a.customers.filter(c => c.lat != null).length;
    const busy = ['measuring', 'building', 'running'].includes(PL.phase);
    const issues = validate(a).filter(i => i.level === 'error');
    const ready = $('#plReady');
    ready.innerHTML = `
      <p class="big-line">${n} deliver${n === 1 ? 'y' : 'ies'} · ${multiWh(a) ? `${warehouses(a).length} warehouses · ${warehouses(a).reduce((x, w) => x + w.vans.count, 0)} vans` : `${a.vans.count} ${VANS[a.vans.size].label.toLowerCase()} van${a.vans.count > 1 ? 's' : ''}`} · ${fmt.time(mins(a.hours.open))} to ${fmt.time(mins(a.hours.close))}</p>
      ${issues.length ? `<div class="issue error">${ICON.warn}<span>${esc(issues[0].text)}</span><button class="btn sm" type="button" data-go="area">Fix in step 1</button></div>` : ''}
      ${S.settings.expert ? '' : `<div class="field"><span class="lbl">How hard should it think?</span><div id="plQuality"></div><p class="hint" id="plQHelp">${esc(QUALITY_HELP[S.settings.quality] || '')}</p></div>`}
      <div class="row-2 tight">
        <button class="btn primary big" type="button" id="plGo" ${busy || issues.length ? 'disabled' : ''}>${busy ? 'Planning…' : (PL.phase === 'done' ? ICON.undo + ' Plan again' : ICON.play + ' Plan my routes')}</button>
        ${busy ? `<button class="btn" type="button" id="plStop" ${PL.phase !== 'running' ? 'disabled' : ''}>${ICON.stop} Stop</button>` : ''}
      </div>
      ${Geo.Router.active() ? '' : `<p class="hint">${ICON.warn} Streets aren't loaded, so distances are measured in straight lines.</p>`}`;
    if (!S.settings.expert) $('#plQuality').append(seg(Object.entries(QUALITY).map(([v, o]) => ({ v, html: `<b>${o.label}</b> <small>${o.note}</small>` })), S.settings.quality, v => { S.settings.quality = v; saveSettings(); Plan.render(); }, 'Thinking time'));
    $('#plGo').onclick = startPlanning;
    const st = $('#plStop'); if (st) st.onclick = stopPlanning;
    $$('[data-go]', ready).forEach(b => b.onclick = () => go(b.dataset.go));
    Plan.renderExpert(busy);
    Plan.renderStatus();
    const res = $('#plResult');
    if (PL.phase === 'done' && planIsCurrent()) {
      const p = S.plan;
      res.hidden = false;
      res.innerHTML = `<div class="result-h">${ICON.check}<div><h2>${headline(p.after)}</h2><p>${p.before.dist > p.after.dist + 0.05 ? `${fmt.dist(p.before.dist - p.after.dist)} shorter than the first plan` : 'Compared with the first plan'}${p.before.lateStops > p.after.lateStops ? `, with ${p.before.lateStops - p.after.lateStops} fewer late deliveries` : ''}.${p.steps ? ` ${esc(p.steps)}` : p.algo === 'quick' ? ' Quick: the fastest routes (least time on the road). Best also cuts the distance.' : ''}</p></div></div>
        ${compareHTML(p.before, p.after, S.inst)}
        ${PL.checked && !PL.checked.ok ? `<p class="issue error">${ICON.warn}<span>Checker: ${esc(PL.checked.problems.join('; '))}</span></p>` : ''}
        <button class="btn primary big block" type="button" id="plSee">See each van's route ${ICON.arrow}</button>`;
      $('#plSee').onclick = () => go('routes');
    } else res.hidden = true;
    Plan.renderTele();
  },
  renderExpert(busy) {
    const box = $('#plExpert');
    box.hidden = !S.settings.expert;
    if (!S.settings.expert) return;
    box.innerHTML = `<div class="card-h"><h2>Expert settings</h2><span class="badge muted">Expert mode</span></div>
      <label class="field"><span class="lbl">Method</span><select id="plAlgo" ${busy ? 'disabled' : ''}>
        <option value="sa">Simulated annealing</option><option value="tabu">Tabu search</option><option value="nn">Nearest neighbour only</option><option value="cw">Clarke-Wright savings only</option></select></label>
      <div class="field" ${PL.algo === 'nn' || PL.algo === 'cw' ? 'hidden' : ''}><span class="lbl">Start from</span><div id="plInit"></div></div>
      <div class="field" ${PL.algo === 'nn' || PL.algo === 'cw' ? 'hidden' : ''}><div class="field-row"><span class="lbl">Thinking time</span><output id="plBudo">${PL.budget} s</output></div><input type="range" id="plBud" min="1" max="60" value="${PL.budget}" ${busy ? 'disabled' : ''}></div>`;
    $('#plAlgo').value = PL.algo;
    $('#plAlgo').onchange = e => { PL.algo = e.target.value; store.set('algo', PL.algo); Plan.render(); };
    $('#plInit').append(seg([{ v: 'nn', label: 'Nearest neighbour' }, { v: 'cw', label: 'Savings' }], PL.init, v => { PL.init = v; store.set('init', v); Plan.render(); }, 'Start plan'));
    $('#plBud').oninput = e => { PL.budget = +e.target.value; store.set('budget', PL.budget); $('#plBudo').textContent = PL.budget + ' s'; };
  },
  renderStatus() {
    const box = $('#plProgress'); if (!box) return;
    const busy = ['measuring', 'building', 'running'].includes(PL.phase);
    box.hidden = !busy;
    const frac = PL.phase === 'running' && PL.snap ? Math.min(1, Math.max(PL.snap.elapsed / PL.snap.budgetMs, PL.snap.maxIters ? PL.snap.iter / PL.snap.maxIters : 0)) : PL.phase === 'building' ? 0.02 : 0;
    let line = PL.msg, sub = '';
    if (PL.phase === 'running' && PL.snap && PL.liveDisp && PL.before) {
      const s = sumOf(S.inst, PL.live);
      const bits = [];
      if (PL.before.dist - s.dist > 0.05) bits.push(`${fmt.dist(PL.before.dist - s.dist)} shorter`);
      if (PL.before.lateStops > s.lateStops) bits.push(`${PL.before.lateStops - s.lateStops} late deliver${PL.before.lateStops - s.lateStops === 1 ? 'y' : 'ies'} fixed`);
      if (PL.before.used > s.used) bits.push(`${PL.before.used - s.used} van${PL.before.used - s.used > 1 ? 's' : ''} freed`);
      line = bits.length ? 'Improving: ' + bits.join(', ') : 'Trying different orders…';
      sub = `${PL.snap.stages > 1 ? `Step ${Math.min(PL.snap.stage, PL.snap.stages)} of ${PL.snap.stages}: ${PL.snap.stageLabel} · ` : ''}${PL.snap.maxIters ? '' : Math.max(0, Math.ceil((PL.snap.budgetMs - PL.snap.elapsed) / 1000)) + ' s left · '}${fmt.int(PL.snap.iter)} plans tried`;
    }
    box.innerHTML = `<p class="big-line"><span class="dotlive"></span> ${esc(line)}</p><div class="progress"><i style="width:${(frac * 100).toFixed(1)}%"></i></div><p class="hint">${esc(sub)}</p>`;
    $('#mapProg').style.width = (frac * 100) + '%';
  },
  renderTele() {
    const box = $('#plTele');
    box.hidden = !S.settings.expert || !PL.curve.length && !PL.log.length;
    if (box.hidden) return;
    const series = PL.curve.length ? [
      { pts: PL.curve.map(p => [p[0], p[1]]), color: Theme.c.muted, width: 1, alpha: 0.5 },
      { pts: PL.curve.map(p => [p[0], p[2]]), color: Theme.c.primary, width: 2.2, fill: true, end: true }] : [];
    drawLineChart($('#plChart'), { series, xMax: PL.phase === 'running' ? planBudget() : 0, yFmt: v => compactMoney(v, S.inst), xFmt: v => v + 's', yClip: PL.curve.length ? PL.curve[0][1] * 1.4 : Infinity, empty: 'Press Plan my routes' });
    $('#plIter').textContent = PL.snap ? fmt.int(PL.snap.iter) + ' tried' : '';
    const sn = PL.snap;
    const src = sn ? (sn.weights || sn.opUse) : null;
    $('#plOps').innerHTML = src ? (() => { const tot = VRP.OPS.reduce((s, o) => s + (src[o] || 0), 0) || 1; return VRP.OPS.map(o => `<div class="opbar"><span>${VRP.OP_LABELS[o]}</span><span class="track"><i style="width:${((src[o] || 0) / tot * 100).toFixed(1)}%"></i></span><span class="pct">${Math.round((src[o] || 0) / tot * 100)}%</span></div>`).join(''); })() : '';
    const now = performance.now();
    if (now - Plan.lastLog > 250 || PL.phase !== 'running') { $('#plLog').innerHTML = logHTML(PL.log); Plan.lastLog = now; }
  }
};
function headline(s) {
  const vans = s.used === 1 ? '1 van delivers' : `${s.used} vans deliver`;
  if (s.lateStops === 0) return `${vans} all ${s.n} parcels on time, driving ${fmt.dist(s.dist)} in total.`;
  return `${vans} ${s.onTime} of ${s.n} parcels on time, driving ${fmt.dist(s.dist)} in total.`;
}
function tipFor(inst, disp, node) {
  const c = inst.customers[node - 1];
  const st = disp && disp.stopOf.get(node);
  const ri = disp && disp.routeOf.has(node) ? disp.routeOf.get(node) : -1;
  return `<b>${esc(c.label)}</b>${c.ready > inst.depot.open || c.due < inst.depot.close ? ` · ${fmt.time(c.ready)}–${fmt.time(c.due)}` : ''}${st ? `<br>${esc(vanName(ri))}, arrives ${fmt.time(st.begin)}${st.late > 0.5 ? ` · <b>${Math.round(st.late)} min late</b>` : ''}` : ''}`;
}

/* ===================== Step 3: Your routes ===================== */
// The warehouse a route starts from and returns to (several warehouses: route.home).
function depotLabel(inst, node) { return node ? inst.customers[node - 1].name : inst.depot.name; }
function homePt(inst, r) { const h = r && r.home; return h ? inst.customers[h - 1] : inst.depot; }
function homeName(inst, r) { const p = homePt(inst, r); return (p && p.name) || 'Warehouse'; }
function gmapsLinks(inst, r) {
  const hp = homePt(inst, r);
  const pts = [hp].concat(r.seq.map(n => inst.customers[n - 1]), r.broken ? [] : [hp]);
  const ll = p => p.lat.toFixed(6) + ',' + p.lng.toFixed(6);
  const links = [];
  for (let i = 0; i < pts.length - 1; i += 10) {
    const part = pts.slice(i, Math.min(pts.length, i + 11));
    const way = part.slice(1, -1).map(ll).join('|');
    links.push(`https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${ll(part[0])}&destination=${ll(part[part.length - 1])}${way ? '&waypoints=' + encodeURIComponent(way) : ''}`);
  }
  return links;
}
function driverCSV(inst, sol, only) {
  const rows = [['Van', 'Stop', 'Customer', 'Arrive', 'Deliver between', 'Parcel', 'Urgent', 'Late (min)', 'Latitude', 'Longitude']];
  sol.routes.forEach((r, i) => {
    if (!r.seq.length || (only != null && only !== i)) return;
    const sc = VRP.schedule(inst, r);
    const hp = homePt(inst, r);
    rows.push([vanName(i), 0, homeName(inst, r) + ' (leave)', fmt.time(sc.start), '', '', '', '', hp.lat, hp.lng]);
    sc.stops.forEach((st, k) => {
      const c = inst.customers[st.node - 1];
      const any = c.ready <= inst.depot.open && c.due >= inst.depot.close;
      rows.push([vanName(i), k + 1, c.label, fmt.time(st.begin), any ? 'Any time' : fmt.time(c.ready) + ' - ' + fmt.time(c.due), c.demand <= 2 ? 'Small' : c.demand <= 5 ? 'Medium' : 'Large', c.urgent ? 'Yes' : '', st.late > 0.5 ? Math.round(st.late) : '', c.lat, c.lng]);
    });
    rows.push([vanName(i), sc.stops.length + 1, homeName(inst, r) + ' (return)', fmt.time(sc.end), '', '', '', '', hp.lat, hp.lng]);
  });
  return rows.map(r => r.map(v => /[",]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(',')).join('\n') + '\n';
}

const Routes = {
  open: new Set(), highlight: -1,
  mount() {
    const panel = $('#panel'); panel.innerHTML = '';
    panel.append(h('div', { class: 'page', id: 'rtPage' }));
    S.map.setProvider(() => Routes.model());
    S.map.setHandlers({
      click(hit) { if (hit && hit.type === 'customer') { const d = planDisplay(S.inst, currentSol() || VRP.solFromSeqs([], null, S.inst)); const ri = d.routeOf.get(hit.node); if (ri != null) { Routes.open.add(ri); Routes.highlight = ri; Routes.render(); setTimeout(() => { const el = $(`[data-van="${ri}"]`); el && el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 20); } } else { Routes.highlight = -1; S.map.requestDraw(); } }
    });
    $('#mapTools').innerHTML = '';
    Routes.render();
  },
  model() {
    if (!S.inst) return null;
    const sol = currentSol();
    const disp = sol ? planDisplay(S.inst, sol) : null;
    return { inst: S.inst, disp, legs: legsFor(S.inst), opts: { highlight: Routes.highlight, arrows: Routes.highlight >= 0 }, tooltip: hit => hit.type === 'customer' ? tipFor(S.inst, disp, hit.node) : `<b>${esc(depotLabel(S.inst, hit.node))}</b>` };
  },
  render() {
    const page = $('#rtPage'); if (!page || S.page !== 'routes') return;
    S.map.requestDraw();
    const head = `<header class="page-h"><span class="stepno">3</span><div><h1>Your routes</h1><p>Each van's stops in order, with arrival times.</p></div></header>`;
    if (!S.plan) { page.innerHTML = head + `<section class="card"><p class="big-line">No routes yet.</p><p class="hint">Plan the routes first; it takes a few seconds.</p><button class="btn primary big block" type="button" data-go="plan">Go to step 2 ${ICON.arrow}</button></section>`; Routes.bindGo(page); return; }
    if (!planIsCurrent()) { page.innerHTML = head + `<section class="card warnbox"><p class="big-line">${ICON.warn} You changed your area after planning.</p><p class="hint">The routes no longer match your customers or vans. Plan again to update them.</p><button class="btn primary big block" type="button" data-go="plan">Plan again ${ICON.arrow}</button></section>`; Routes.bindGo(page); return; }
    const inst = S.inst, sol = currentSol(), disp = planDisplay(inst, sol), s = sumOf(inst, sol);
    const used = sol.routes.map((r, i) => ({ r, i })).filter(x => x.r.seq.length);
    page.innerHTML = head + `
      <section class="card summary">
        <p class="big-line">${headline(s)}</p>
        <div class="stats">
          <div><span>Distance</span><b>${fmt.dist(s.dist)}</b></div>
          <div><span>On time</span><b class="${s.lateStops ? 'late' : 'ok'}">${s.onTime}/${s.n}</b></div>
          <div><span>Vans</span><b>${s.used}<small>/${inst.K}</small></b></div>
          <div><span>${S.settings.money ? 'Cost' : 'Back by'}</span><b>${S.settings.money ? fmt.money(s.cost) : fmt.time(Math.max(...disp.scheds.map(x => x.end)))}</b></div>
        </div>
        ${S.plan.roads ? '' : `<p class="hint">${ICON.warn} Distances are straight lines because the streets weren't loaded.</p>`}
      </section>
      <div class="vans">${used.map(({ r, i }) => Routes.vanHTML(inst, disp, r, i)).join('')}</div>
      ${inst.K > used.length ? `<p class="hint">${inst.K - used.length} van${inst.K - used.length > 1 ? 's are' : ' is'} not needed today.</p>` : ''}
      <section class="card">
        <div class="card-h"><h2>Share and keep</h2></div>
        <div class="row-1" id="rtExport"></div>
        <button class="btn block" type="button" id="rtReport">${ICON.report} Open a printable report</button>
        <button class="btn block quiet" type="button" data-go="live">${ICON.play} Watch the day play out ${ICON.arrow}</button>
      </section>`;
    Routes.bindGo(page);
    $('#rtExport').append(...exportButtons('driver-sheets.csv', () => driverCSV(inst, sol), 'driver sheets', 'text/csv'));
    $('#rtReport').onclick = () => openReport();
    $$('.van', page).forEach(card => {
      const i = +card.dataset.van;
      $('.van-h', card).onclick = () => { if (Routes.open.has(i)) Routes.open.delete(i); else Routes.open.add(i); Routes.highlight = Routes.open.has(i) ? i : -1; Routes.render(); };
      card.onmouseenter = () => { Routes.highlight = i; S.map.requestDraw(); };
      card.onmouseleave = () => { Routes.highlight = -1; S.map.requestDraw(); };
      const sheet = $('[data-sheet]', card);
      if (sheet) sheet.onclick = () => { const t = driverCSV(inst, sol, i); if (isFramed) copyText(t, vanName(i) + ' sheet'); else downloadText(vanName(i).replace(/\W+/g, '-') + '.csv', t, 'text/csv'); };
    });
  },
  bindGo(page) { $$('[data-go]', page).forEach(b => b.onclick = () => go(b.dataset.go)); },
  vanHTML(inst, disp, r, i) {
    const sc = disp.scheds[i], e = VRP.evalRoute(inst, r, S.W);
    const late = sc.stops.filter(x => x.late > 0.5).length;
    const open = Routes.open.has(i);
    const links = gmapsLinks(inst, r);
    return `<article class="van ${open ? 'open' : ''}" data-van="${i}" style="--vc:${Theme.route(i)}">
      <button type="button" class="van-h" aria-expanded="${open}">
        <span class="vdot">${svgIcon('truck')}</span>
        <span class="vt"><b>${esc(vanName(i))}</b><small>${r.seq.length} stops · ${fmt.dist(e.dist)} · ${fmt.time(sc.start)} → ${fmt.time(sc.end)}</small></span>
        ${late ? `<span class="badge late">${late} late</span>` : '<span class="badge ok">on time</span>'}<span class="chev">${ICON.chevron}</span></button>
      <div class="load"><i style="width:${Math.min(100, e.load / (r.cap || inst.capacity) * 100).toFixed(0)}%"></i><span>${Math.round(e.load / (r.cap || inst.capacity) * 100)}% full</span></div>
      ${open ? `<ol class="stops">
        <li class="depot"><span class="tm">${fmt.time(sc.start)}</span><span class="nm">Leave ${esc(homeName(inst, r))}</span></li>
        ${sc.stops.map((st, k) => { const c = inst.customers[st.node - 1]; const any = c.ready <= inst.depot.open && c.due >= inst.depot.close; return `<li class="${st.late > 0.5 ? 'late' : ''}"><span class="tm">${fmt.time(st.begin)}</span><span class="nm"><span class="n">${k + 1}</span>${svgIcon(c.icon || 'home')}${esc(c.label)}${c.urgent ? ' ' + svgIcon('bolt', 'urg') : ''}<small>${any ? 'any time' : fmt.time(c.ready) + '–' + fmt.time(c.due)}${st.late > 0.5 ? ` · ${Math.round(st.late)} min late` : st.wait > 1 ? ` · waits ${Math.round(st.wait)} min` : ''}</small></span></li>`; }).join('')}
        <li class="depot"><span class="tm">${fmt.time(sc.end)}</span><span class="nm">Back at ${esc(homeName(inst, r))}</span></li></ol>
        <div class="row-2 tight van-actions">
          ${links.map((u, k) => `<a class="btn sm" href="${u}" target="_blank" rel="noopener">${ICON.ext} ${links.length > 1 ? 'Google Maps, part ' + (k + 1) : 'Open in Google Maps'}</a>`).join('')}
          <button class="btn sm" type="button" data-sheet>${ICON.download} Driver sheet</button></div>` : ''}
    </article>`;
  }
};
Bus.on('plan', () => { if (S.page === 'routes') Routes.render(); });
