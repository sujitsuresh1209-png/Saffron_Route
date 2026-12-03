/* ===================== Analyze mode ===================== */
const AN = {
  tab: 'race',
  race: { budget: 6, init: 'nn', running: false, res: {}, live: {}, curves: { sa: [], tabu: [] }, key: '' },
  stats: { runs: 10, budget: 1, init: 'nn', running: false, data: { sa: [], tabu: [] }, prog: { sa: 0, tabu: 0 }, det: {}, key: '' },
  pareto: { budget: 1.5, running: false, points: [], sel: null, prog: 0, total: 0, key: '', hits: [] },
  bench: { inst: null, bksV: '', bksD: '', algo: 'sa', budget: 15, running: false, result: null, curve: [], live: null, prog: 0 },
  minis: {}
};
Bus.on('area', () => {
  if (AN.race.running || AN.stats.running || AN.pareto.running) return;
  AN.race.res = {}; AN.race.live = {}; AN.race.curves = { sa: [], tabu: [] };
  AN.stats.data = { sa: [], tabu: [] }; AN.stats.det = {};
  AN.pareto.points = []; AN.pareto.sel = null;
  ['a', 'b'].forEach(k => { if (E[k]) E[k].cancel(); });
  AN.race.running = AN.stats.running = AN.pareto.running = false;
});

function anInst() { return S.inst; }
function miniMap(id, provider) {
  const holder = document.getElementById(id);
  if (!holder) return null;
  const mv = new MapView(holder, { interactive: false, mini: true });
  mv.setProvider(provider);
  AN.minis[id] = mv;
  return mv;
}
function redrawMinis() { Object.values(AN.minis).forEach(m => m.requestDraw()); }

const Analyze = {
  mount() {
    $('#wide').innerHTML = '';
    AN.minis = {};
    const inner = h('div', { class: 'analysis-inner' });
    inner.innerHTML = `<header class="page-h"><span class="stepno alt">${ICON.route}</span><div><h1>Compare methods</h1><p>Expert mode: race the algorithms, repeat runs for statistics, explore trade-offs and run benchmarks.</p></div></header>
      <div class="subtabs" role="group" aria-label="Analysis views">
      <button type="button" data-t="race">Algorithm race</button><button type="button" data-t="stats">Statistics</button>
      <button type="button" data-t="pareto">Trade-offs</button><button type="button" data-t="bench">Benchmark</button></div>
      <div class="an-grid"><aside id="anRail" class="an-rail"></aside><div id="anBody" style="display:grid;gap:18px;min-width:0"></div></div>`;
    $('#wide').append(inner);
    $$('.subtabs button', inner).forEach(b => b.addEventListener('click', () => { AN.tab = b.dataset.t; Analyze.mount(); }));
    $$('.subtabs button', inner).forEach(b => b.setAttribute('aria-pressed', b.dataset.t === AN.tab));
    const body = $('#anBody');
    const rail = $('#anRail');
    if ((!S.inst || !S.inst.customers.length) && AN.tab !== 'bench') { body.innerHTML = '<div class="panel"><p class="lead">Add customers in step 1 first.</p></div>'; return; }
    ({ race: Race, stats: Stats, pareto: Pareto, bench: Bench })[AN.tab].mount(rail, body);
  }
};

function scenarioNote() {
  const i = S.inst;
  return `<section class="sec"><div class="sec-h"><h3>Scenario</h3></div><p class="hint" style="color:var(--ink-2)"><b>${esc(i.name)}</b><br>${VRP.activeCount(i)} customers · ${i.K} vans · capacity ${i.capacity}${i.rush ? ' · rush hour' : ''}</p><p class="hint">This is your area from step 1. Every method sees the same customers, roads and cost model.</p></section>`;
}

/* ---------- Race ---------- */
const Race = {
  mount(rail, body) {
    const R = AN.race;
    rail.innerHTML = `<div class="rail-sections">${scenarioNote()}
      <section class="sec"><div class="sec-h"><h3>Race settings</h3></div>
        <div class="field"><div class="field-row"><label for="rBud">Thinking time each</label><output id="rBudo">${R.budget} s</output></div><input type="range" id="rBud" min="2" max="20" value="${R.budget}"></div>
        <div class="field"><span class="lbl">Start plan for SA and Tabu</span><div class="seg" id="rInit"><button type="button" data-v="nn">Nearest neighbour</button><button type="button" data-v="cw">Savings</button></div></div>
        <button class="btn primary" type="button" id="rGo">${ICON.play} Start race</button>
        <p class="hint">Simulated annealing and tabu search run at the same time in separate background threads with the same time limit.</p>
      </section></div>`;
    $('#rBud').oninput = e => { R.budget = +e.target.value; $('#rBudo').textContent = R.budget + ' s'; };
    $('#rInit').onclick = e => { const b = e.target.closest('button'); if (b) { R.init = b.dataset.v; Race.syncRail(); } };
    $('#rGo').onclick = Race.start;
    body.innerHTML = `
      <div class="panel"><div class="panel-h"><h2>Algorithm race</h2><p>Same scenario, same cost model, same time limit</p></div>
        <p class="lead">Two classic constructions build a plan in one pass. The two metaheuristics then search for better plans. Watch which one gets lower, and how fast.</p>
        <div class="race-grid">${['nn', 'cw', 'sa', 'tabu'].map(a => `<div class="mini" id="rc_${a}"><header><b>${ALGO[a].name}</b><span id="rcb_${a}"></span></header><div class="mini-map" id="rm_${a}"></div><footer id="rf_${a}"></footer></div>`).join('')}</div>
      </div>
      <div class="panel"><div class="panel-h"><h2>Cost over time</h2><p id="rNote"></p></div>
        <canvas class="chart tall" id="rChart" aria-label="Best cost over time for each algorithm"></canvas>
        <div class="chart-legend"><span><i style="background:var(--r1)"></i>Simulated annealing</span><span><i style="background:var(--r3)"></i>Tabu search</span><span><i style="background:var(--r6);height:0;border-top:2px dashed var(--r6)"></i>Savings</span><span><i style="background:var(--muted);height:0;border-top:2px dashed var(--muted)"></i>Nearest neighbour</span></div>
      </div>
      <div class="panel"><div class="panel-h"><h2>Results</h2></div><div class="table-wrap" id="rTable"></div></div>`;
    ['nn', 'cw', 'sa', 'tabu'].forEach(a => miniMap('rm_' + a, () => {
      const sol = R.live[a];
      if (!sol || !S.inst) return S.inst ? { inst: S.inst, disp: null, opts: {} } : null;
      return { inst: S.inst, disp: planDisplay(S.inst, sol), legs: legsFor(S.inst), opts: {} };
    }));
    Race.syncRail(); Race.render();
  },
  syncRail() {
    const R = AN.race;
    $$('#rInit button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.v === R.init); b.disabled = R.running; });
    const g = $('#rGo'); if (g) { g.disabled = R.running; g.innerHTML = R.running ? 'Racing…' : ICON.play + (Object.keys(R.res).length ? ' Race again' : ' Start race'); }
    const bd = $('#rBud'); if (bd) bd.disabled = R.running;
  },
  start() {
    const R = AN.race, inst = S.inst, W = S.W;
    R.running = true; R.res = {}; R.live = {}; R.curves = { sa: [], tabu: [] };
    for (const a of ['nn', 'cw']) {
      const t0 = performance.now();
      const sol = VRP.construct(a, inst, W);
      R.live[a] = sol;
      R.res[a] = Object.assign(VRP.summaryOf(inst, sol, W), { ms: performance.now() - t0 });
    }
    const start = R.live[R.init];
    const spec = VRP.specOf(inst);
    ['sa', 'tabu'].forEach((a, k) => {
      R.live[a] = VRP.cloneSol(start);
      engine(k ? 'b' : 'a').start('run', { inst: spec, W, algo: a, sol: start.routes.map(r => r.seq), budgetMs: R.budget * 1000, seed: 101 }, m => {
        if (!m.snap) return;
        R.live[a] = VRP.solFromSeqs(m.snap.best, null, inst);
        for (const p of m.snap.curve || []) R.curves[a].push([p.t / 1000, p.best]);
        if (m.type === 'done') {
          R.res[a] = Object.assign(VRP.summaryOf(inst, R.live[a], W), { ms: m.snap.elapsed, iters: m.snap.iter });
          if (R.res.sa && R.res.tabu) { R.running = false; Race.syncRail(); }
        }
        if (AN.tab === 'race' && S.page === 'compare') Race.render();
      });
    });
    Race.syncRail(); Race.render();
  },
  render() {
    const R = AN.race, inst = S.inst;
    if (!$('#rChart')) return;
    const done = ['nn', 'cw', 'sa', 'tabu'].filter(a => R.res[a]);
    const best = done.length === 4 ? done.reduce((x, y) => R.res[x].cost <= R.res[y].cost ? x : y) : null;
    ['nn', 'cw', 'sa', 'tabu'].forEach(a => {
      const sol = R.live[a];
      const s = R.res[a] || (sol ? VRP.summaryOf(inst, sol, S.W) : null);
      $('#rf_' + a).innerHTML = s ? `<span>Cost<b>${compactMoney(s.cost, inst)}</b></span><span>Dist<b>${inst.kind === 'city' ? s.dist.toFixed(0) : s.dist.toFixed(0)}</b></span><span>Late<b>${s.lateStops}</b></span><span>Vans<b>${s.used}</b></span>` : '<span>waiting</span>';
      $('#rc_' + a).classList.toggle('winner', best === a);
      $('#rcb_' + a).innerHTML = best === a ? '<span class="badge ok">Lowest cost</span>' : (!R.res[a] && R.running && (a === 'sa' || a === 'tabu')) ? '<span class="badge pri">running</span>' : '';
    });
    redrawMinis();
    const hl = [];
    if (R.res.nn) hl.push({ y: R.res.nn.cost, label: 'NN', color: Theme.c.muted });
    if (R.res.cw) hl.push({ y: R.res.cw.cost, label: 'Savings', color: Theme.route(5) });
    drawLineChart($('#rChart'), {
      series: [{ pts: R.curves.sa, color: Theme.route(0), width: 2.4, end: true }, { pts: R.curves.tabu, color: Theme.route(2), width: 2.4, end: true }],
      hlines: hl, xMax: R.budget, yFmt: v => compactMoney(v, inst), xFmt: v => v + 's',
      yClip: R.res.cw && R.res.nn ? Math.max(R.res.cw.cost, R.res.nn.cost) * 1.05 : Infinity, empty: 'Press Start race'
    });
    $('#rNote').textContent = R.running ? 'running…' : '';
    if (!done.length) { $('#rTable').innerHTML = '<div class="empty">Results appear when the race finishes.</div>'; return; }
    const nn = R.res.nn;
    $('#rTable').innerHTML = `<table class="data"><thead><tr><th>Method</th><th class="n">Cost</th><th class="n">Distance</th><th class="n">Late</th><th class="n">Vans</th><th class="n">Time</th><th class="n">vs nearest neighbour</th></tr></thead><tbody>
      ${done.map(a => { const s = R.res[a]; return `<tr class="${best === a ? 'win' : ''}"><td>${ALGO[a].name}</td><td class="n">${fmt.money(s.cost, inst)}</td><td class="n">${fmt.dist(s.dist, inst)}</td><td class="n">${s.lateStops}</td><td class="n">${s.used}</td><td class="n">${s.ms < 50 ? '<0.1 s' : fmt.secs(s.ms)}</td><td class="n">${a === 'nn' ? '–' : fmt.pct((s.cost - nn.cost) / nn.cost)}</td></tr>`; }).join('')}
    </tbody></table>${best ? `<p class="hint" style="margin-top:10px">${ALGO[best].name} wins this race. One race can be luck; use Statistics to compare over many runs.</p>` : ''}`;
  }
};

/* ---------- Statistics ---------- */
const Stats = {
  mount(rail, body) {
    const T = AN.stats;
    rail.innerHTML = `<div class="rail-sections">${scenarioNote()}
      <section class="sec"><div class="sec-h"><h3>Experiment</h3></div>
        <div class="field"><span class="lbl">Runs per algorithm</span><div class="seg" id="sRuns"><button type="button" data-v="5">5</button><button type="button" data-v="10">10</button><button type="button" data-v="20">20</button></div></div>
        <div class="field"><div class="field-row"><label for="sBud">Time per run</label><output id="sBudo">${T.budget} s</output></div><input type="range" id="sBud" min="0.5" max="5" step="0.5" value="${T.budget}"></div>
        <div class="field"><span class="lbl">Start plan</span><div class="seg" id="sInit"><button type="button" data-v="nn">Nearest neighbour</button><button type="button" data-v="cw">Savings</button></div></div>
        <button class="btn primary" type="button" id="sGo">${ICON.play} Run experiment</button>
        <p class="hint" id="sEta"></p>
        <p class="hint">Run <i>k</i> of both algorithms uses the same random seed and start plan, so the runs can be compared in pairs.</p>
      </section></div>`;
    $('#sRuns').onclick = e => { const b = e.target.closest('button'); if (b) { T.runs = +b.dataset.v; Stats.syncRail(); } };
    $('#sBud').oninput = e => { T.budget = +e.target.value; $('#sBudo').textContent = T.budget + ' s'; Stats.syncRail(); };
    $('#sInit').onclick = e => { const b = e.target.closest('button'); if (b) { T.init = b.dataset.v; Stats.syncRail(); } };
    $('#sGo').onclick = Stats.start;
    body.innerHTML = `
      <div class="panel"><div class="panel-h"><h2>Repeated runs</h2><p>Annealing and tabu search are random, so one run proves little</p></div>
        <div class="grid2"><div class="field"><div class="field-row"><span class="lbl">Simulated annealing</span><span class="val" id="sPa"></span></div><div class="progress"><i id="sPai"></i></div></div>
        <div class="field"><div class="field-row"><span class="lbl">Tabu search</span><span class="val" id="sPb"></span></div><div class="progress"><i id="sPbi"></i></div></div></div></div>
      <div class="panel"><div class="panel-h"><h2>Final cost of every run</h2><p>Box shows the middle half; line is the median; dots are single runs</p></div>
        <canvas class="chart tall" id="sBox" aria-label="Box plots of final cost per algorithm"></canvas></div>
      <div class="panel"><div class="panel-h"><h2>Summary</h2></div><div class="table-wrap" id="sTable"></div><div id="sCall"></div></div>`;
    Stats.syncRail(); Stats.render();
  },
  syncRail() {
    const T = AN.stats;
    $$('#sRuns button').forEach(b => { b.setAttribute('aria-pressed', +b.dataset.v === T.runs); b.disabled = T.running; });
    $$('#sInit button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.v === T.init); b.disabled = T.running; });
    const g = $('#sGo'); if (g) { g.disabled = T.running; g.innerHTML = T.running ? 'Running…' : ICON.play + ' Run experiment'; }
    if ($('#sBud')) $('#sBud').disabled = T.running;
    if ($('#sEta')) $('#sEta').textContent = `Takes about ${Math.ceil(T.runs * T.budget + 1)} s (both algorithms run side by side).`;
  },
  start() {
    const T = AN.stats, inst = S.inst, W = S.W;
    T.running = true; T.data = { sa: [], tabu: [] }; T.prog = { sa: 0, tabu: 0 }; T.det = {};
    for (const a of ['nn', 'cw']) { const sol = VRP.construct(a, inst, W); T.det[a] = VRP.summaryOf(inst, sol, W); }
    const spec = VRP.specOf(inst);
    ['sa', 'tabu'].forEach((a, k) => {
      engine(k ? 'b' : 'a').start('stats', { inst: spec, W, algos: [a], runs: T.runs, budgetMs: T.budget * 1000, seed: 501, init: T.init }, m => {
        if (m.type === 'statsRun') { T.data[a][m.run] = m.result; T.prog[a] = (m.index + 1) / m.total; }
        else if (m.type === 'statsTick') T.prog[a] = (m.index + m.frac) / m.total;
        else if (m.type === 'statsDone') { T.prog[a] = 1; if (T.prog.sa >= 1 && T.prog.tabu >= 1) { T.running = false; Stats.syncRail(); toast('Experiment finished.', 'good'); } }
        if (AN.tab === 'stats' && S.page === 'compare') Stats.render();
      });
    });
    Stats.syncRail(); Stats.render();
  },
  render() {
    const T = AN.stats, inst = S.inst;
    if (!$('#sBox')) return;
    const done = a => T.data[a].filter(Boolean);
    $('#sPa').textContent = `${done('sa').length} / ${T.runs}`; $('#sPb').textContent = `${done('tabu').length} / ${T.runs}`;
    $('#sPai').style.width = (T.prog.sa * 100) + '%'; $('#sPbi').style.width = (T.prog.tabu * 100) + '%';
    const groups = [
      { label: 'Simulated annealing', values: done('sa').map(r => r.cost), color: Theme.route(0) },
      { label: 'Tabu search', values: done('tabu').map(r => r.cost), color: Theme.route(2) }
    ];
    drawBoxPlot($('#sBox'), groups, { fmt: v => compactMoney(v, inst), empty: 'Press Run experiment' });
    const rows = ['sa', 'tabu'].map(a => {
      const r = done(a);
      if (!r.length) return null;
      const c = r.map(x => x.cost), mean = c.reduce((s, v) => s + v, 0) / c.length;
      const sd = Math.sqrt(c.reduce((s, v) => s + (v - mean) * (v - mean), 0) / Math.max(1, c.length - 1));
      const avg = k => r.reduce((s, x) => s + x[k], 0) / r.length;
      return { a, n: r.length, best: Math.min(...c), mean, sd, worst: Math.max(...c), late: avg('lateStops'), used: avg('used'), feas: r.filter(x => x.lateStops === 0).length };
    }).filter(Boolean);
    if (!rows.length) { $('#sTable').innerHTML = '<div class="empty">No runs yet.</div>'; $('#sCall').innerHTML = ''; return; }
    const det = ['nn', 'cw'].filter(a => T.det[a]).map(a => T.det[a]);
    $('#sTable').innerHTML = `<table class="data"><thead><tr><th>Method</th><th class="n">Runs</th><th class="n">Best</th><th class="n">Mean</th><th class="n">Std dev</th><th class="n">Worst</th><th class="n">Mean late</th><th class="n">Mean vans</th><th class="n">No late</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${ALGO[r.a].name}</td><td class="n">${r.n}</td><td class="n">${fmt.money(r.best, inst)}</td><td class="n">${fmt.money(r.mean, inst)}</td><td class="n">${fmt.money(r.sd, inst)}</td><td class="n">${fmt.money(r.worst, inst)}</td><td class="n">${r.late.toFixed(1)}</td><td class="n">${r.used.toFixed(1)}</td><td class="n">${r.feas}/${r.n}</td></tr>`).join('')}
      ${['nn', 'cw'].filter(a => T.det[a]).map(a => `<tr><td>${ALGO[a].name}</td><td class="n">1</td><td class="n" colspan="4" style="text-align:right">${fmt.money(T.det[a].cost, inst)} (same every time)</td><td class="n">${T.det[a].lateStops}</td><td class="n">${T.det[a].used}</td><td class="n">${T.det[a].lateStops ? 0 : 1}/1</td></tr>`).join('')}
    </tbody></table>`;
    let call = '';
    const sa = T.data.sa, tb = T.data.tabu;
    let pairs = 0, saWins = 0, ties = 0;
    for (let i = 0; i < T.runs; i++) if (sa[i] && tb[i]) { pairs++; if (Math.abs(sa[i].cost - tb[i].cost) < 0.5) ties++; else if (sa[i].cost < tb[i].cost) saWins++; }
    if (pairs) {
      const ra = rows.find(r => r.a === 'sa'), rb = rows.find(r => r.a === 'tabu');
      const lead = ra.mean <= rb.mean ? 'Simulated annealing' : 'Tabu search';
      const gap = Math.abs(ra.mean - rb.mean) / Math.max(ra.mean, rb.mean);
      const nn = det[0];
      call = `<div class="callout"><b>Paired comparison:</b> simulated annealing beat tabu search in ${saWins} of ${pairs} paired runs${ties ? ` (${ties} tied)` : ''}. ${lead} has the lower mean cost by ${(gap * 100).toFixed(1)}%. ${gap < 0.01 ? 'That gap is small next to the run-to-run spread, so treat the two as roughly equal here.' : ''} ${nn ? `On average both cut cost by about ${(((nn.cost - (ra.mean + rb.mean) / 2) / nn.cost) * 100).toFixed(0)}% compared with nearest neighbour.` : ''}</div>`;
    }
    $('#sCall').innerHTML = call;
  }
};

/* ---------- Pareto trade-offs ---------- */
function dominates(q, p) {
  const e = 1e-6;
  return q.dist <= p.dist + e && q.late <= p.late + e && q.used <= p.used &&
    (q.dist < p.dist - e || q.late < p.late - e || q.used < p.used);
}
const Pareto = {
  mount(rail, body) {
    const Q = AN.pareto;
    rail.innerHTML = `<div class="rail-sections">${scenarioNote()}
      <section class="sec"><div class="sec-h"><h3>Trade-off search</h3></div>
        <div class="field"><div class="field-row"><label for="qBud">Time per plan</label><output id="qBudo">${Q.budget} s</output></div><input type="range" id="qBud" min="0.5" max="4" step="0.5" value="${Q.budget}"></div>
        <button class="btn primary" type="button" id="qGo">${ICON.play} Find trade-offs</button>
        <p class="hint">Eight runs reweight late charges and van cost (weighted sum). Up to four more cap the number of vans and minimize everything else (ε-constraint), which finds plans the weighted sum can miss.</p>
      </section></div>`;
    $('#qBud').oninput = e => { Q.budget = +e.target.value; $('#qBudo').textContent = Q.budget + ' s'; };
    $('#qGo').onclick = Pareto.start;
    body.innerHTML = `
      <div class="panel"><div class="panel-h"><h2>Distance vs lateness vs vans</h2><p id="qNote"></p></div>
        <p class="lead">There is no single best plan when goals conflict. Each dot is a plan; filled dots are Pareto-optimal, meaning no other plan is at least as good on all three goals and better on one. The number in each dot is the vans it uses.</p>
        <div class="progress"><i id="qProg"></i></div>
        <canvas class="chart" id="qChart" style="height:340px;cursor:pointer" aria-label="Scatter of plans by distance and late minutes"></canvas>
        <div class="chart-legend"><span><i style="background:var(--primary);width:10px;height:10px;border-radius:50%;vertical-align:-1px"></i>Weighted sum</span><span><i style="background:var(--r6);width:10px;height:10px;border-radius:2px;vertical-align:-1px"></i>Van limit (ε-constraint)</span><span><i style="border:2px solid var(--muted);background:transparent;width:10px;height:10px;border-radius:50%;vertical-align:-2px"></i>Dominated</span></div>
      </div>
      <div class="split">
        <div class="panel" id="qSel"></div>
        <div class="mini" style="align-self:start"><header><b>Selected plan</b><span id="qSelB"></span></header><div class="mini-map" id="qMini"></div></div>
      </div>`;
    miniMap('qMini', () => {
      const p = Q.sel != null ? Q.points[Q.sel] : null;
      if (!S.inst) return null;
      return { inst: S.inst, disp: p ? planDisplay(S.inst, VRP.solFromSeqs(p.routes, null, S.inst)) : null, legs: legsFor(S.inst), opts: {} };
    });
    $('#qChart').addEventListener('click', e => {
      const r = e.target.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      let best = null, bd = 18 * 18;
      for (const hpt of Q.hits) { const d = (hpt.x - x) ** 2 + (hpt.y - y) ** 2; if (d < bd) { bd = d; best = hpt.i; } }
      if (best != null) { Q.sel = best; Pareto.render(); }
    });
    Pareto.render();
  },
  start() {
    const Q = AN.pareto;
    Q.running = true; Q.points = []; Q.sel = null; Q.prog = 0;
    engine('a').start('pareto', { inst: VRP.specOf(S.inst), W: S.W, budgetMs: Q.budget * 1000, seed: 77 }, m => {
      if (m.type === 'paretoPoint') { Q.points.push(Object.assign(m.point, { late: m.point.late })); Q.prog = (m.index + 1) / m.total; }
      else if (m.type === 'paretoTick') Q.prog = (m.index + m.frac) / m.total;
      else if (m.type === 'paretoDone') {
        Q.running = false; Q.prog = 1;
        const front = Q.points.map((p, i) => i).filter(i => !Q.points.some((q, j) => j !== i && dominates(q, Q.points[i])));
        Q.sel = front.length ? front.reduce((a, b) => Q.points[a].cost <= Q.points[b].cost ? a : b) : 0;
        toast(`Found ${front.length} Pareto-optimal plans out of ${Q.points.length}.`, 'good');
      }
      if (AN.tab === 'pareto' && S.page === 'compare') Pareto.render();
    });
    Pareto.render();
  },
  render() {
    const Q = AN.pareto, inst = S.inst;
    const cv = $('#qChart'); if (!cv) return;
    const g = $('#qGo'); g.disabled = Q.running; g.innerHTML = Q.running ? 'Searching…' : ICON.play + (Q.points.length ? ' Search again' : ' Find trade-offs');
    $('#qBud').disabled = Q.running;
    $('#qProg').style.width = (Q.prog * 100) + '%';
    $('#qNote').textContent = Q.points.length ? `${Q.points.length} plans` : '';
    const { ctx, w, h: hh } = setupCanvas(cv);
    const C = Theme.c;
    ctx.clearRect(0, 0, w, hh);
    Q.hits = [];
    if (!Q.points.length) {
      ctx.fillStyle = C.muted; ctx.font = `500 12px ${C.body}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(Q.running ? 'Searching…' : 'Press Find trade-offs', w / 2, hh / 2);
    } else {
      const xs = Q.points.map(p => p.dist), ys = Q.points.map(p => p.late);
      let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = 0, y1 = Math.max(...ys, 10);
      const dx = (x1 - x0) || x1 * 0.1 || 1; x0 -= dx * 0.1; x1 += dx * 0.1; y1 *= 1.12;
      const F = chartFrame(ctx, w, hh, { xLo: x0, xHi: x1, yLo: y0, yHi: y1, xGrid: true, yFmt: v => Math.round(v) + 'm', xFmt: v => inst.kind === 'city' ? Math.round(v) + ' km' : Math.round(v), xLabel: 'total distance', yLabel: 'late minutes', pad: { l: 54, b: 30, t: 22 } });
      const front = new Set(Q.points.map((p, i) => i).filter(i => !Q.points.some((q, j) => j !== i && dominates(q, Q.points[i]))));
      Q.points.forEach((p, i) => {
        const x = F.xs(p.dist), y = F.ys(p.late), r = 11, onF = front.has(i);
        const col = p.method === 'weighted' ? C.primary : Theme.route(5);
        ctx.beginPath();
        if (p.method === 'weighted') ctx.arc(x, y, r, 0, Math.PI * 2); else ctx.rect(x - r, y - r, 2 * r, 2 * r);
        if (onF) { ctx.fillStyle = col; ctx.fill(); } else { ctx.fillStyle = C.surface; ctx.fill(); ctx.strokeStyle = C.muted; ctx.lineWidth = 1.5; ctx.stroke(); }
        if (Q.sel === i) { ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, r + 5, 0, Math.PI * 2); ctx.stroke(); }
        ctx.fillStyle = onF ? C.surface : C.ink2; ctx.font = `700 11px ${C.mono}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(p.used), x, y + 0.5);
        Q.hits.push({ x, y, i });
      });
    }
    const sel = Q.sel != null ? Q.points[Q.sel] : null;
    const box = $('#qSel');
    if (!sel) box.innerHTML = '<div class="panel-h"><h2>Pick a plan</h2></div><p class="lead">Click a dot to inspect it here and use it as your routes.</p>';
    else {
      const front = !Q.points.some((q, j) => j !== Q.sel && dominates(q, sel));
      box.innerHTML = `<div class="panel-h"><h2>${esc(sel.label)}</h2>${front ? '<span class="badge ok">Pareto-optimal</span>' : '<span class="badge muted">dominated</span>'}</div>
        <dl class="kv"><dt>Distance</dt><dd>${fmt.dist(sel.dist, inst)}</dd><dt>Late deliveries</dt><dd>${sel.lateStops} (${Math.round(sel.late)} min)</dd><dt>Vans</dt><dd>${sel.used}</dd><dt>Cost with your cost model</dt><dd>${fmt.money(sel.cost, inst)}</dd></dl>
        <p class="hint">${sel.method === 'weighted' ? 'Weighted sum: one part of the cost was multiplied by this factor, so the search cared more or less about it.' : 'ε-constraint: the van count was capped at this number, vans were made free, and distance, time and lateness were minimized.'}</p>
        <button class="btn" type="button" id="qUse">Use this plan as my routes</button>`;
      $('#qUse').onclick = () => {
        const sol = compactRoutes(VRP.solFromSeqs(sel.routes, null, S.inst));
        S.plan = { routes: sol.routes.map(r => r.seq), hash: areaHash(S.area), before: sumOf(S.inst, VRP.nearestNeighbor(S.inst)), after: sumOf(S.inst, sol), algo: 'sa', ms: 0, iters: 0, at: Date.now(), roads: !!S.inst.road, uids: S.uids.slice() };
        store.set('plan', S.plan); PL.phase = 'done'; Bus.emit('plan');
        toast('Plan loaded. These are now your routes.', 'good');
        go('routes');
      };
    }
    $('#qSelB').innerHTML = sel ? `<span class="badge muted">${sel.used} vans</span>` : '';
    redrawMinis();
  }
};

/* ---------- Solomon benchmark ---------- */
const Bench = {
  mount(rail, body) {
    const B = AN.bench;
    rail.innerHTML = `<div class="rail-sections">
      <section class="sec"><div class="sec-h"><h3>Instance</h3></div>
        <label class="btn" for="bFile">${ICON.file} Load Solomon .txt file</label><input type="file" id="bFile" accept=".txt,text/plain" hidden>
        <div class="field"><label for="bPaste">Or paste the file contents</label><textarea id="bPaste" placeholder="C101&#10;&#10;VEHICLE&#10;NUMBER     CAPACITY&#10;  25         200&#10;…">${esc(B.text || '')}</textarea></div>
        <button class="btn sm" type="button" id="bParse">Load pasted text</button>
        <p class="hint">Official instances and best-known results: <a href="https://www.sintef.no/projectweb/top/vrptw/" target="_blank" rel="noopener" style="color:var(--primary)">SINTEF VRPTW pages</a>.</p>
      </section>
      <section class="sec"><div class="sec-h"><h3>Best-known solution</h3><span class="aside">optional</span></div>
        <div class="grid2"><div class="field"><label for="bV">Vehicles</label><input type="number" id="bV" min="1" value="${B.bksV}"></div><div class="field"><label for="bD">Distance</label><input type="number" id="bD" min="0" step="any" value="${B.bksD}"></div></div>
        <p class="hint">Type the published values for this instance to see the gap.</p>
      </section>
      <section class="sec"><div class="sec-h"><h3>Run</h3></div>
        <div class="field"><label for="bAlgo">Algorithm</label><select id="bAlgo"><option value="sa">Simulated annealing</option><option value="tabu">Tabu search</option></select></div>
        <div class="field"><div class="field-row"><label for="bBud">Time</label><output id="bBudo">${B.budget} s</output></div><input type="range" id="bBud" min="5" max="60" step="5" value="${B.budget}"></div>
        <button class="btn primary" type="button" id="bGo">${ICON.play} Run benchmark</button>
      </section>
      <section class="sec"><div class="sec-h"><h3>Export</h3></div>
        <p class="hint">Save the current Plan scenario in Solomon format to share it or test the loader.</p>
        <div class="row" id="bExp"></div>
      </section></div>`;
    $('#bExp').append(...exportButtons('saffronroute-solomon.txt', () => S.inst ? VRP.toSolomon(S.inst) : '', 'Solomon file'));
    $('#bFile').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(t => Bench.load(t, f.name)); e.target.value = ''; };
    $('#bParse').onclick = () => Bench.load($('#bPaste').value, 'pasted text');
    $('#bV').onchange = e => { B.bksV = e.target.value; Bench.render(); };
    $('#bD').onchange = e => { B.bksD = e.target.value; Bench.render(); };
    $('#bAlgo').value = B.algo; $('#bAlgo').onchange = e => { B.algo = e.target.value; };
    $('#bBud').oninput = e => { B.budget = +e.target.value; $('#bBudo').textContent = B.budget + ' s'; };
    $('#bGo').onclick = Bench.start;
    body.innerHTML = `
      <div class="panel" id="bInfo"></div>
      <div class="split">
        <div class="panel"><div class="panel-h"><h2>Result</h2><p id="bState"></p></div><div class="progress"><i id="bProg"></i></div><div id="bRes"></div>
          <canvas class="chart" id="bChart" style="height:200px" aria-label="Best total cost over time"></canvas></div>
        <div class="mini" style="align-self:start"><header><b id="bName">No instance</b></header><div class="mini-map" id="bMini"></div></div>
      </div>`;
    miniMap('bMini', () => B.inst ? { inst: B.inst, disp: B.live ? planDisplay(B.inst, B.live) : null, opts: {} } : null);
    Bench.render();
  },
  load(text, from) {
    const B = AN.bench;
    try {
      B.inst = VRP.parseSolomon(text);
      B.text = text.length < 60000 ? text : '';
      B.result = null; B.curve = []; B.live = null; B.prog = 0;
      toast(`Loaded ${B.inst.name} from ${from}: ${B.inst.n} customers, up to ${B.inst.K} vehicles.`, 'good');
      if (AN.minis.bMini) AN.minis.bMini.fitKey = null;
      Bench.render();
    } catch (e) { toast('That is not a Solomon file: ' + e.message, 'bad', 5000); }
  },
  start() {
    const B = AN.bench;
    if (!B.inst) { toast('Load an instance first.', 'bad'); return; }
    const W = VRP.weightsFor('solomon');
    B.running = true; B.curve = []; B.result = null; B.prog = 0;
    const start = VRP.savings(B.inst, W);
    B.live = start;
    engine('a').start('run', { inst: VRP.specOf(B.inst), W, algo: B.algo, sol: start.routes.map(r => r.seq), budgetMs: B.budget * 1000, seed: 3 }, m => {
      if (!m.snap) return;
      B.live = VRP.solFromSeqs(m.snap.best, null, B.inst);
      B.prog = Math.min(1, m.snap.elapsed / (B.budget * 1000));
      for (const p of m.snap.curve || []) B.curve.push([p.t / 1000, p.best]);
      if (m.type === 'done') {
        B.running = false;
        const s = VRP.evaluate(B.inst, B.live, W);
        B.result = { used: s.used, dist: s.dist, feasible: s.feasible, late: s.lateStops, check: VRP.checkSolution(B.inst, B.live) };
        toast(`${B.inst.name}: ${s.used} vehicles, distance ${s.dist.toFixed(2)}${s.feasible ? '' : ' (not feasible yet)'}.`, s.feasible ? 'good' : 'bad');
      }
      if (AN.tab === 'bench' && S.page === 'compare') Bench.render();
    });
    Bench.render();
  },
  render() {
    const B = AN.bench;
    if (!$('#bInfo')) return;
    const g = $('#bGo'); g.disabled = B.running || !B.inst; g.innerHTML = B.running ? 'Running…' : ICON.play + ' Run benchmark';
    const inst = B.inst;
    $('#bInfo').innerHTML = inst ? `<div class="panel-h"><h2>${esc(inst.name)}</h2><p>${inst.n} customers · up to ${inst.K} vehicles · capacity ${inst.capacity} · horizon ${inst.depot.open}–${inst.depot.close}</p></div>
      <p class="lead">Benchmark objective, as on the SINTEF tables: fewest vehicles first, then shortest total distance. Distances are Euclidean in double precision and travel time equals distance. Time windows are treated as hard: any lateness is reported as infeasible.</p>
`
      : `<div class="panel-h"><h2>Solomon benchmark</h2></div><p class="lead">Solomon's 1987 instances are the standard test set for routing with time windows. Load one with the panel on the left, type its best-known values, and run. No file at hand? Use Export to save your area in the same format (with straight-line distances) and load it back.</p>`;
    $('#bName').textContent = inst ? inst.name : 'No instance';
    $('#bProg').style.width = (B.prog * 100) + '%';
    $('#bState').textContent = B.running ? 'running…' : '';
    let res = '';
    if (inst && B.live) {
      const s = VRP.evaluate(inst, B.live, VRP.weightsFor('solomon'));
      const bv = +B.bksV, bd = +B.bksD;
      res = `<div class="grid2" style="margin:6px 0 4px">
        <div><div class="hint">Vehicles</div><div class="stat-big">${s.used}${bv ? `<small style="font-size:13px;color:var(--muted)"> best-known ${bv}</small>` : ''}</div></div>
        <div><div class="hint">Distance</div><div class="stat-big">${s.dist.toFixed(2)}${bd ? `<small style="font-size:13px;color:var(--muted)"> gap ${fmt.pct((s.dist - bd) / bd)}</small>` : ''}</div></div></div>
        <p class="hint">${s.feasible ? '<span class="badge ok">Feasible</span> every window and capacity respected' : `<span class="badge late">Not feasible</span> ${s.lateStops} late stops${s.over ? `, ${s.over} units over capacity` : ''}`}${B.result && B.result.check ? (B.result.check.ok ? ' · checked independently ✓' : ' · checker: ' + esc(B.result.check.problems.join('; '))) : ''}</p>
        ${bv && s.used > bv ? '<p class="hint">Fewer vehicles is the first goal on this benchmark; matching the best-known count usually needs longer runs and stronger methods than these.</p>' : ''}`;
    }
    $('#bRes').innerHTML = res || '<div class="empty">Load an instance and press Run.</div>';
    drawLineChart($('#bChart'), { series: [{ pts: B.curve, color: Theme.c.primary, width: 2, end: true, fill: true }], xMax: B.running ? B.budget : 0, xFmt: v => v + 's', yFmt: v => compactMoney(v, inst), empty: 'Cost over time appears here' });
    redrawMinis();
  }
};
