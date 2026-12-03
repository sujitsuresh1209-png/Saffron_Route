/* ===================== Try it yourself: you vs the AI ===================== */
const CH = {
  inst: null, sol: null, start: null, startSum: null, sum: null, disp: null,
  history: [], moves: 0, drag: null, hint: null, startKind: 'nn',
  aiRunning: false, aiYour: null, aiStart: null, aiBudget: 5, aiLive: null, aiProg: 0, key: ''
};

function chReset(kind) {
  if (!S.inst || !S.inst.customers.length) return;
  CH.startKind = kind || CH.startKind;
  const spec = VRP.specOf(S.inst); spec.rush = false;
  CH.inst = VRP.makeInstance(spec);
  let sol;
  if (CH.startKind === 'shuffle') {
    const rng = VRP.rngFrom(Date.now() & 0xffff);
    const nodes = CH.inst.customers.map((c, i) => c.isDepot ? 0 : i + 1).filter(Boolean);
    for (let i = nodes.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [nodes[i], nodes[j]] = [nodes[j], nodes[i]]; }
    const K = Math.min(CH.inst.K, Math.max(1, Math.ceil(nodes.reduce((s, n) => s + CH.inst.customers[n - 1].demand, 0) / CH.inst.capacity) + 1));
    const seqs = Array.from({ length: CH.inst.K }, () => []);
    nodes.forEach((n, k) => seqs[k % K].push(n));
    sol = VRP.solFromSeqs(seqs, null, CH.inst);
  } else sol = VRP.nearestNeighbor(CH.inst);
  CH.start = VRP.cloneSol(sol);
  CH.startSum = sumOf(CH.inst, sol);
  Object.assign(CH, { history: [], moves: 0, hint: null, aiYour: null, aiStart: null, aiRunning: false, aiLive: null });
  chSet(sol);
  CH.key = areaHash(S.area);
}
function chSet(sol) { CH.sol = sol; CH.sum = sumOf(CH.inst, sol); CH.disp = planDisplay(CH.inst, sol); }

function chDeltaText(a, b) {
  const bits = [];
  const dk = b.dist - a.dist;
  if (Math.abs(dk) >= 0.05) bits.push((dk < 0 ? '−' : '+') + fmt.dist(Math.abs(dk)));
  const dl = b.lateStops - a.lateStops;
  if (dl) bits.push(dl < 0 ? `${-dl} fewer late` : `${dl} more late`);
  const dv = b.used - a.used;
  if (dv) bits.push(dv < 0 ? `${-dv} van${dv < -1 ? 's' : ''} freed` : `+${dv} van`);
  if (S.settings.money) bits.push(fmt.signedMoney(b.cost - a.cost));
  return bits.join(' · ') || 'no change';
}

// Find the route leg under the pointer (route lines follow the roads).
function chTarget(p, base) {
  const map = S.map, inst = CH.inst, M = { inst, legs: legsFor(inst) };
  let best = null;
  base.routes.forEach((r, ri) => {
    if (!r.seq.length) return;
    const nodes = [0].concat(r.seq, [0]);
    for (let k = 0; k < nodes.length - 1; k++) {
      const flat = legFlat(M, nodes[k], nodes[k + 1]);
      const d = distToFlat(map, flat, p);
      if (d < 22 && (!best || d < best.d)) best = { d, route: ri, pos: k, a: nodeMerc(inst, nodes[k]), b: nodeMerc(inst, nodes[k + 1]) };
    }
  });
  const ds = map.toScreen(nodeMerc(inst, 0));
  const dd = Math.hypot(ds.x - p.x, ds.y - 20 - p.y);
  if (dd < 26) {
    const empty = base.routes.findIndex(r => !r.seq.length);
    if (empty >= 0 && (!best || dd < best.d)) best = { d: dd, route: empty, pos: 0, a: nodeMerc(inst, 0), b: nodeMerc(inst, 0), newVan: true };
  }
  return best;
}

function chRunAI() {
  if (CH.aiRunning) return;
  CH.aiRunning = true; CH.hint = null; CH.aiYour = null; CH.aiStart = null; CH.aiProg = 0;
  const budgetMs = CH.aiBudget * 1000, spec = VRP.specOf(CH.inst);
  CH.aiLive = null;
  engine('c1').start('run', { inst: spec, W: S.W, algo: 'sa', sol: CH.sol.routes.map(r => r.seq), budgetMs, seed: 17 }, m => {
    if (!m.snap) return;
    CH.aiLive = VRP.solFromSeqs(m.snap.best, null, CH.inst);
    CH.aiProg = Math.min(1, m.snap.elapsed / budgetMs);
    if (m.type === 'done') { CH.aiYour = { sol: CH.aiLive, sum: sumOf(CH.inst, CH.aiLive) }; chAIDone(); }
    Challenge.render();
  });
  engine('c2').start('run', { inst: spec, W: S.W, algo: 'sa', sol: CH.start.routes.map(r => r.seq), budgetMs, seed: 17 }, m => {
    if (m.type === 'done') { const s = VRP.solFromSeqs(m.snap.best, null, CH.inst); CH.aiStart = { sol: s, sum: sumOf(CH.inst, s) }; chAIDone(); }
  });
  Challenge.render(true);
}
function chAIDone() {
  if (!CH.aiYour || !CH.aiStart) return;
  CH.aiRunning = false;
  Challenge.render(true);
}

const Challenge = {
  mount() {
    const panel = $('#panel'); panel.innerHTML = '';
    $('#mapTools').innerHTML = '';
    if (!S.inst || !S.inst.customers.length) {
      panel.innerHTML = `<div class="page"><header class="page-h"><span class="stepno alt">${svgIcon('home')}</span><div><h1>Try it yourself</h1><p>Plan the routes by hand, then see what the AI does.</p></div></header>
        <section class="card"><p class="big-line">Add some customers first.</p><button class="btn primary big block" type="button" id="chGo">Go to step 1 ${ICON.arrow}</button></section></div>`;
      $('#chGo').onclick = () => go('area');
      S.map.setProvider(() => S.inst ? { inst: S.inst, opts: {} } : null); S.map.setHandlers({});
      return;
    }
    if (!CH.inst || CH.key !== areaHash(S.area)) chReset();
    panel.append(Challenge.dom());
    fitArea();
    S.map.setProvider(() => Challenge.model());
    S.map.setHandlers(Challenge.handlers());
    Challenge.render(true);
  },
  model() {
    if (!CH.inst) return null;
    const disp = CH.aiRunning && CH.aiLive ? planDisplay(CH.inst, CH.aiLive) : CH.disp;
    let drag = null;
    if (CH.drag && CH.drag.p) drag = { px: CH.drag.p.x, py: CH.drag.p.y - 18, legA: CH.drag.target ? CH.drag.target.a : null, legB: CH.drag.target ? CH.drag.target.b : null,
      color: CH.drag.target ? Theme.route(CH.drag.target.route) : Theme.c.muted, icon: CH.inst.customers[CH.drag.node - 1].icon };
    return { inst: CH.inst, disp, legs: legsFor(CH.inst),
      opts: { highlight: CH.drag && CH.drag.target ? CH.drag.target.route : -1, drag, hint: CH.hint, labels: 'none' },
      tooltip: hit => hit.type === 'customer' ? tipFor(CH.inst, disp, hit.node) + '<br><i>Drag me onto another route</i>' : null };
  },
  handlers() {
    return {
      cursorFor: hit => hit.type === 'customer' && !CH.aiRunning ? 'grab' : 'pointer',
      click() {},
      dragStart(hit) {
        if (CH.aiRunning || !hit || hit.type !== 'customer') return false;
        const base = VRP.cloneSol(CH.sol);
        base.routes.forEach(r => { const k = r.seq.indexOf(hit.node); if (k >= 0) r.seq.splice(k, 1); });
        CH.drag = { node: hit.node, base, p: null, target: null, cand: null };
        CH.hint = null;
        return true;
      },
      dragMove(m, p) {
        const d = CH.drag; if (!d) return;
        d.p = p;
        d.target = chTarget(p, d.base);
        if (d.target) {
          const cand = VRP.cloneSol(d.base);
          cand.routes[d.target.route].seq.splice(d.target.pos, 0, d.node);
          d.cand = cand;
          const cs = sumOf(CH.inst, cand), delta = cs.cost - CH.sum.cost;
          S.map.showDelta(p, chDeltaText(CH.sum, cs), delta < -0.5 ? 'good' : delta > 0.5 ? 'bad' : 'neutral');
        } else { d.cand = null; S.map.showDelta(p, 'Drop it on a route line', 'neutral'); }
        S.map.requestDraw();
      },
      dragEnd() {
        const d = CH.drag; CH.drag = null; S.map.showDelta(null);
        if (d && d.cand && !d.cand.routes.every((r, i) => r.seq.join() === CH.sol.routes[i].seq.join())) {
          CH.history.push(CH.sol);
          const prevLate = CH.disp.late;
          chSet(d.cand); CH.moves++;
          pulseLateChanges(prevLate, CH.disp);
        }
        Challenge.render(true);
      }
    };
  },
  dom() {
    const w = h('div', { class: 'page' });
    w.innerHTML = `
      <header class="page-h"><span class="stepno alt">${svgIcon('home')}</span><div><h1>Try it yourself</h1><p>Can you plan better than the quick first plan? Then let the AI take over.</p></div></header>
      <section class="card howto">
        <ol><li><b>Drag</b> a customer onto another coloured route line.</li><li>The label beside your finger shows if that move helps (green) or hurts (red).</li><li>Stuck? Press <b>Hint</b>.</li></ol>
      </section>
      <section class="card">
        <div class="card-h"><h2>Your plan</h2><span class="aside" id="chMoves"></span></div>
        <div class="stats" id="chStats"></div>
        <p class="hint" id="chVs"></p>
        <div class="row-3 tight"><button class="btn" type="button" id="chHint">${ICON.bulb} Hint</button><button class="btn" type="button" id="chUndo">${ICON.undo} Undo</button><button class="btn" type="button" id="chReset">Start over</button></div>
        <div id="chExpert"></div>
      </section>
      <section class="card" id="chAI">
        <div class="card-h"><h2>Let the AI take over</h2></div>
        <p class="hint">The AI continues from your plan for ${CH.aiBudget} seconds. At the same time it also starts from the quick first plan, so you can see whether your moves helped.</p>
        <button class="btn primary big block" type="button" id="chRun">${ICON.ai} Let the AI try</button>
        <div id="chResult"></div>
      </section>`;
    const q = s => $(s, w);
    q('#chHint').onclick = () => {
      const best = VRP.bestRelocation(CH.inst, CH.sol, S.W);
      if (!best) { CH.hint = null; toast('No single move helps any more. Let the AI try!'); Challenge.render(); return; }
      const base = VRP.cloneSol(CH.sol);
      base.routes[best.from].seq.splice(base.routes[best.from].seq.indexOf(best.node), 1);
      const nodes = [0].concat(base.routes[best.to].seq, [0]);
      CH.hint = { node: best.node, a: nodes[best.pos], b: nodes[best.pos + 1] };
      toast(`Try moving ${CH.inst.customers[best.node - 1].label} onto ${vanName(best.to)}'s route, as shown in green.`, '', 5000);
      Challenge.render();
    };
    q('#chUndo').onclick = () => { if (CH.history.length) { chSet(CH.history.pop()); CH.moves = Math.max(0, CH.moves - 1); CH.hint = null; Challenge.render(true); } };
    q('#chReset').onclick = () => { if (!CH.aiRunning) { chReset(); Challenge.render(true); } };
    q('#chRun').onclick = chRunAI;
    return w;
  },
  render(heavy) {
    if (S.page !== 'try' || !CH.inst || !$('#chStats')) return;
    S.map.requestDraw();
    const s = CH.sum, b = CH.startSum;
    $('#chMoves').textContent = CH.moves ? CH.moves + (CH.moves === 1 ? ' move' : ' moves') : '';
    $('#chStats').innerHTML = `<div><span>Distance</span><b>${fmt.dist(s.dist)}</b></div><div><span>Late</span><b class="${s.lateStops ? 'late' : 'ok'}">${s.lateStops}</b></div><div><span>Vans</span><b>${s.used}</b></div>`;
    const better = s.cost < b.cost - 0.5;
    $('#chVs').innerHTML = CH.moves ? `Compared with the quick first plan: <b class="${better ? 'okt' : s.cost > b.cost + 0.5 ? 'latet' : ''}">${chDeltaText(b, s)}</b>${better ? ' — nice!' : ''}` : 'This is the quick first plan. Make your first move.';
    $('#chUndo').disabled = !CH.history.length || CH.aiRunning;
    $('#chHint').disabled = CH.aiRunning; $('#chReset').disabled = CH.aiRunning;
    const run = $('#chRun'); run.disabled = CH.aiRunning; run.innerHTML = CH.aiRunning ? 'The AI is thinking…' : ICON.ai + ' Let the AI try';
    if (heavy) {
      const ex = $('#chExpert');
      ex.innerHTML = '';
      if (S.settings.expert) {
        ex.append(h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Start from'), seg([{ v: 'nn', label: 'Quick first plan' }, { v: 'shuffle', label: 'Random mess' }], CH.startKind, v => { if (!CH.aiRunning) { chReset(v); Challenge.render(true); } }, 'Start')));
        const sl = h('div', { class: 'field' }); sl.innerHTML = `<div class="field-row"><span class="lbl">AI thinking time</span><output>${CH.aiBudget} s</output></div><input type="range" min="2" max="20" value="${CH.aiBudget}">`;
        $('input', sl).oninput = e => { CH.aiBudget = +e.target.value; $('output', sl).textContent = CH.aiBudget + ' s'; };
        ex.append(sl);
      }
    }
    const res = $('#chResult');
    if (CH.aiRunning) res.innerHTML = `<div class="progress" style="margin-top:10px"><i style="width:${(CH.aiProg * 100).toFixed(0)}%"></i></div>`;
    else if (CH.aiYour && CH.aiStart) {
      const you = CH.sum, a1 = CH.aiYour.sum, a2 = CH.aiStart.sum;
      const row = (label, x, win) => `<tr class="${win ? 'win' : ''}"><td>${label}</td><td class="n">${fmt.dist(x.dist)}</td><td class="n">${x.lateStops} late</td><td class="n">${x.used} vans</td></tr>`;
      res.innerHTML = `<table class="data" style="margin-top:12px"><tbody>${row('Your plan', you, false)}${row('AI, from your plan', a1, a1.cost <= a2.cost)}${row('AI, from the first plan', a2, a2.cost < a1.cost)}</tbody></table>
        <p class="hint">${a1.cost < you.cost - 0.5 ? `The AI improved your plan: ${chDeltaText(you, a1)}.` : 'The AI could not improve your plan. Impressive!'} ${a1.cost <= a2.cost + 0.5 ? 'Your moves gave it a head start.' : 'Starting from the first plan did slightly better this time; the AI uses chance, so results vary.'}</p>
        <div class="row-2 tight"><button class="btn sm" type="button" id="chKeep">Use the AI's plan</button><button class="btn sm quiet" type="button" id="chMine">Keep mine</button></div>`;
      $('#chKeep').onclick = () => { CH.history.push(CH.sol); chSet(CH.aiYour.sol); CH.aiYour = null; Challenge.render(true); };
      $('#chMine').onclick = () => { CH.aiYour = null; CH.aiStart = null; Challenge.render(true); };
    } else res.innerHTML = '';
    $('#mapProg').style.width = CH.aiRunning ? (CH.aiProg * 100) + '%' : '0%';
  }
};
