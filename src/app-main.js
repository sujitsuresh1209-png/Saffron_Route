/* ===================== Report ===================== */
function openReport(src) {
  if (!src) {
    if (!planIsCurrent()) { toast('Plan the routes first, then open the report.', 'bad'); return; }
    src = { inst: S.inst, sol: currentSol(), title: 'Delivery plan' };
  }
  const { inst, sol } = src;
  const s = VRP.evaluate(inst, sol, S.W), chk = VRP.checkSolution(inst, sol), disp = planDisplay(inst, sol);
  const vans = sol.routes.map((r, i) => ({ r, i })).filter(x => x.r.seq.length);
  const body = h('div');
  body.innerHTML = `
    <div class="report-summary">${esc(headline({ used: s.used, n: s.n, onTime: s.onTime, lateStops: s.lateStops, dist: s.dist }))}</div>
    <p class="hint">${esc(S.area ? S.area.name : '')} · ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })} · ${chk.ok ? 'Checked: every customer is visited exactly once.' : 'Check found: ' + esc(chk.problems.join('; '))}${inst.road ? ' Distances follow the roads.' : ' Distances are straight lines.'}</p>
    ${vans.map(({ r, i }) => {
      const sc = disp.scheds[i], e = VRP.evalRoute(inst, r, S.W), links = gmapsLinks(inst, r);
      return `<section class="report-van"><h4><span class="vsw" style="background:${Theme.route(i)}"></span>${esc(vanName(i))}${r.broken ? ' (broke down)' : ''} · ${r.seq.length} stops · ${fmt.dist(e.dist)} · leaves ${fmt.time(sc.start)}, back ${fmt.time(sc.end)}</h4>
      <div class="table-wrap"><table class="data"><thead><tr><th>#</th><th>Customer</th><th>Deliver between</th><th class="n">Arrives</th><th class="n">Status</th></tr></thead><tbody>
      ${sc.stops.map((st, k) => { const c = inst.customers[st.node - 1]; const any = c.ready <= inst.depot.open && c.due >= inst.depot.close; return `<tr><td>${k + 1}</td><td>${esc(c.label)}${c.urgent ? ' (urgent)' : ''}</td><td>${any ? 'Any time' : fmt.time(c.ready) + '–' + fmt.time(c.due)}</td><td class="n">${fmt.time(st.begin)}</td><td class="n">${st.late > 0.5 ? `<span class="badge late">${Math.round(st.late)} min late</span>` : '<span class="badge ok">on time</span>'}</td></tr>`; }).join('')}
      </tbody></table></div>
      <p class="hint">${links.map((u, k) => `<a href="${u}" target="_blank" rel="noopener">${links.length > 1 ? 'Google Maps directions, part ' + (k + 1) : 'Google Maps directions'}</a>`).join(' · ')}</p></section>`;
    }).join('')}`;
  const md = openModal(src.title, body, { cls: 'wide report' });
  const bar = h('div', { class: 'row-2 tight' });
  bar.append(...exportButtons('driver-sheets.csv', () => driverCSV(inst, sol), 'driver sheets', 'text/csv'));
  if (!isFramed) { const pb = h('button', { class: 'btn sm', type: 'button', onclick: () => window.print() }); pb.innerHTML = ICON.report + ' Print'; bar.append(pb); }
  md.head.insertBefore(bar, md.head.lastChild);
}

/* ===================== End-of-day summary: the whole day's travel and cost ===================== */
function daySummary() {
  const inst = DS.inst, W = S.W, sol = DS.sol, disp = DS.disp;
  const vans = [];
  let km = 0, mins = 0, lateStops = 0, lateMin = 0, latePen = 0, delivered = 0, transfers = 0;
  const physical = new Set();
  sol.routes.forEach((r, ri) => {
    if ((!r.seq.length && !r.broken) || r.off) return;
    const sc = disp.scheds[ri];
    const v = DS.vans.find(x => x.ri === ri);
    const stops = sc.stops.filter(st => st.end <= DS.t + 1e-6);
    const dels = stops.filter(st => !inst.customers[st.node - 1].pickup);
    const picks = stops.filter(st => inst.customers[st.node - 1].pickup);
    let d, m, back;
    if (r.broken) { d = r.drivenAtBreak || 0; m = Math.max(0, (r.brokenT || DS.t) - sc.start); back = null; }
    else { d = VRP.evalRoute(inst, r, W).dist; m = Math.max(0, sc.end - sc.start); back = sc.end; }
    let lm = 0, ls = 0, pen = 0;
    for (const st of dels) if (st.late > 0.5) { const w = inst.customers[st.node - 1].priority ? W.priorityMult : 1; ls++; lm += st.late; pen += W.latePerMin * st.late * w + W.latePerStop * w; }
    const cost = W.perKm * d + W.perMin * m;
    physical.add(r.tripOf != null ? r.tripOf : ri);
    const load = dels.reduce((x, st) => x + inst.customers[st.node - 1].demand, 0);
    vans.push({ ri, name: vanName(ri), grp: r.grp || 0, broken: !!r.broken, trip2: r.tripOf != null, start: sc.start, back, brokenT: r.brokenT, km: d, mins: m, delivered: dels.length, late: ls, lateMin: lm, transfers: picks.length, cost, pen, load, cap: r.cap || inst.capacity,
      foreign: dels.filter(st => (inst.customers[st.node - 1].grp || 0) !== (r.grp || 0)).length });
    km += d; mins += m; lateStops += ls; lateMin += lm; latePen += pen; delivered += dels.length; transfers += picks.length;
  });
  const n = VRP.activeCount(inst);
  const notDelivered = Math.max(0, n - delivered);
  const whs = warehouseStats(inst, vans, W);
  const vanCost = W.perVehicle * physical.size;
  const run = W.perKm * km + W.perMin * mins + vanCost;
  return { inst, vans, km, mins, lateStops, lateMin, latePen, delivered, n, notDelivered, transfers, vansUsed: physical.size, vanCost,
    distCost: W.perKm * km, timeCost: W.perMin * mins, run, total: run + latePen, plan: morningPlan(), events: DS.events.slice(), whs };
}
// The morning plan, for the warehouses simulated today.
function morningPlan() {
  if (!S.plan) return null;
  if (DS.whSel == null || DS.whSel < 0 || !planIsCurrent()) return S.plan.after;
  const sol = currentSol();
  sol.routes.forEach(r => { if ((r.grp || 0) !== DS.whSel) r.seq = []; });
  const e = VRP.evaluate(S.inst, sol, S.W);
  return { dist: e.dist, lateStops: e.lateStops, used: e.used };
}
// Per-warehouse figures and plain-language advice on which warehouse can improve, and how.
function warehouseStats(inst, vans, W) {
  const Wh = warehouses();
  if (Wh.length < 2) return null;
  const out = Wh.map((w, k) => ({ k, name: w.name, vansOwned: w.vans.count, size: w.vans.size, vans: 0, delivered: 0, made: 0, customers: 0, late: 0, lateMin: 0, km: 0, mins: 0, cost: 0, pen: 0, load: 0, cap: 0, breakdowns: 0, helpedOthers: 0, helpedBy: 0, simulated: DS.whSel < 0 || DS.whSel === k }));
  const phys = new Set();
  for (const v of vans) {
    const o = out[v.grp] || out[0];
    o.km += v.km; o.mins += v.mins; o.cost += v.cost; o.pen += v.pen; o.late += v.late; o.lateMin += v.lateMin; o.load += v.load; o.cap += v.cap;
    o.helpedOthers += v.foreign; o.made += v.delivered;
    const key = DS.sol.routes[v.ri].tripOf != null ? DS.sol.routes[v.ri].tripOf : v.ri;
    if (!phys.has(key)) { phys.add(key); o.vans++; }
  }
  inst.customers.forEach((c, i) => {
    if (c.isDepot || c.pickup || c.off || c.cancelled) return;
    const o = out[c.grp || 0]; o.customers++;
    if (DS.served.has(i + 1)) o.delivered++;
  });
  for (const e of DS.events) if (e.kind === 'breakdown') { out[e.grp || 0].breakdowns++; out[e.grp || 0].helpedBy += e.helpers.filter(h => h.other).reduce((x, h) => x + h.nodes.length, 0); }
  for (const o of out) {
    o.vanCost = W.perVehicle * o.vans; o.total = o.cost + o.pen + o.vanCost;
    // per delivery its vans made (including parcels delivered for another warehouse)
    o.perDel = o.made ? o.total / o.made : 0; o.kmPerDel = o.made ? o.km / o.made : 0;
    o.fill = o.cap ? Math.min(1, o.load / o.cap) : 0; o.idle = o.vansOwned - o.vans;
  }
  const act = out.filter(o => o.simulated && o.made);
  const avg = act.length ? act.reduce((x, o) => x + o.perDel, 0) / act.length : 0;
  for (const o of out) {
    const tips = [];
    let score = 0;
    if (!o.simulated) { o.tips = ['Not simulated in this run.']; o.score = -1; continue; }
    if (o.customers && o.delivered < o.customers) { tips.push(`${o.customers - o.delivered} parcel${o.customers - o.delivered > 1 ? 's were' : ' was'} not delivered: keep a spare van ready or add one.`); score += 50 * (o.customers - o.delivered); }
    if (o.late) { tips.push(`${o.late} late deliver${o.late > 1 ? 'ies' : 'y'} (${Math.round(o.lateMin)} min in total): add a van or start earlier.`); score += 8 * o.late; }
    if (avg && o.perDel > avg * 1.15) { tips.push(`Highest cost per delivery: ₹${fmt.int(o.perDel)} against ₹${fmt.int(avg)} on average. Its customers are far apart; moving some to a nearer warehouse would help.`); score += 10 * (o.perDel / avg - 1) * 10; }
    if (o.vans > 1 && o.fill < 0.5) { tips.push(`Vans only ${Math.round(o.fill * 100)}% full: one van fewer (or smaller vans) would save about ₹${fmt.int(W.perVehicle)}.`); score += 6; }
    if (o.breakdowns) { tips.push(`${o.breakdowns} breakdown${o.breakdowns > 1 ? 's' : ''}${o.helpedBy ? `; another warehouse delivered ${o.helpedBy} of its parcels` : ''}: check its vans.`); score += 4 * o.breakdowns; }
    if (o.idle > 0 && o.delivered) tips.push(`${o.idle} van${o.idle > 1 ? 's' : ''} stayed at the warehouse all day.`);
    if (o.helpedOthers) tips.push(`Its vans delivered ${o.helpedOthers} parcel${o.helpedOthers > 1 ? 's' : ''} for another warehouse after a breakdown.`);
    o.tips = tips.length ? tips : ['Running well: no late or missed deliveries and a normal cost per delivery.'];
    o.score = score;
  }
  const worst = out.filter(o => o.simulated).sort((a, b) => b.score - a.score || b.perDel - a.perDel)[0];
  return { list: out, worst: worst && worst.score > 0 ? worst : null, avg };
}
function daySummaryCSV(R) {
  const rows = [['Van', 'Status', 'Left', 'Back', 'Delivered', 'Late', 'Collections', 'Distance (km)', 'Time on road (min)', 'Running cost (Rs)', 'Late charges (Rs)']];
  for (const v of R.vans) rows.push([v.name, v.broken ? 'Broke down ' + fmt.time(v.brokenT) : 'Completed', fmt.time(v.start), v.back == null ? '' : fmt.time(v.back), v.delivered, v.late, v.transfers, v.km.toFixed(2), Math.round(v.mins), Math.round(v.cost), Math.round(v.pen)]);
  rows.push([]);
  rows.push(['Total', '', '', '', R.delivered + ' of ' + R.n, R.lateStops, R.transfers, R.km.toFixed(2), Math.round(R.mins), Math.round(R.run - R.vanCost), Math.round(R.latePen)]);
  rows.push(['Van charge', R.vansUsed + ' vans', '', '', '', '', '', '', '', Math.round(R.vanCost), '']);
  rows.push(['Total cost of the day', '', '', '', '', '', '', '', '', Math.round(R.total), '']);
  if (R.whs) {
    rows.push([]);
    rows.push(['Warehouse', 'Vans used', 'Delivered', 'Late', 'Distance (km)', 'Time on road (min)', 'Vans full (%)', 'Cost (Rs)', 'Cost per delivery (Rs)', 'Advice']);
    for (const o of R.whs.list) if (o.simulated) rows.push([o.name, o.vans, o.delivered + ' of ' + o.customers, o.late, o.km.toFixed(2), Math.round(o.mins), Math.round(o.fill * 100), Math.round(o.total), Math.round(o.perDel), o.tips.join(' ')]);
    if (R.whs.worst) rows.push(['Most room to improve', R.whs.worst.name]);
  }
  return rows.map(r => r.map(x => /[",\n]/.test(String(x)) ? '"' + String(x).replace(/"/g, '""') + '"' : x).join(',')).join('\n');
}
function openDaySummary() {
  if (!DS.inst) return;
  const R = daySummary(), inst = R.inst, rs = v => '₹' + fmt.int(v);
  const ev = R.events.filter(e => e.kind === 'breakdown');
  const body = h('div');
  const plan = R.plan;
  body.innerHTML = `
    <div class="report-summary">${R.delivered} of ${R.n} parcels delivered${R.lateStops ? `, ${R.lateStops} late` : ', all on time'} · ${fmt.dist(R.km)} driven · ${fmt.mins(R.mins)} on the road · ${rs(R.total)} for the day</div>
    <p class="hint">${esc(S.area ? S.area.name : '')} · ${fmt.time(inst.depot.open)}–${fmt.time(inst.depot.close)} · ${R.vansUsed} van${R.vansUsed > 1 ? 's' : ''} used${R.transfers ? ` · ${R.transfers} parcel hand-over${R.transfers > 1 ? 's' : ''} after breakdowns` : ''}${R.notDelivered ? ` · <b>${R.notDelivered} not delivered</b>` : ''}</p>
    <div class="table-wrap"><table class="data"><thead><tr><th>Cost of the day</th><th class="n">Amount</th></tr></thead><tbody>
      <tr><td>Distance (${fmt.dist(R.km)} × ₹${S.W.perKm}/km)</td><td class="n">${rs(R.distCost)}</td></tr>
      <tr><td>Drivers' time (${fmt.mins(R.mins)} × ₹${S.W.perMin}/min)</td><td class="n">${rs(R.timeCost)}</td></tr>
      <tr><td>Vans (${R.vansUsed} × ₹${fmt.int(S.W.perVehicle)})</td><td class="n">${rs(R.vanCost)}</td></tr>
      <tr><th>Running cost</th><th class="n">${rs(R.run)}</th></tr>
      <tr><td>Late-delivery charges (${R.lateStops} late, ${Math.round(R.lateMin)} min in total)</td><td class="n">${rs(R.latePen)}</td></tr>
      <tr><th>Total cost of the day</th><th class="n">${rs(R.total)}</th></tr>
    </tbody></table></div>
    ${plan ? `<p class="hint">Morning plan: ${fmt.dist(plan.dist)}, ${plan.lateStops} late, ${plan.used} van${plan.used > 1 ? 's' : ''}. The day ended at ${fmt.dist(R.km)} (${R.km >= plan.dist ? '+' : '−'}${fmt.dist(Math.abs(R.km - plan.dist))}).</p>` : ''}
    ${R.whs ? `<h3 class="report-h">Each warehouse</h3>
    <div class="table-wrap"><table class="data whsum"><thead><tr><th>Warehouse</th><th class="n">Vans used</th><th class="n">Delivered</th><th class="n">Late</th><th class="n">Distance</th><th class="n">On the road</th><th class="n">Vans full</th><th class="n">Cost</th><th class="n">Per delivery</th></tr></thead><tbody>
      ${R.whs.list.filter(o => o.simulated).map(o => `<tr${R.whs.worst && R.whs.worst.k === o.k ? ' class="win"' : ''}><td><span class="vsw" style="background:${whColor(o.k)}"></span> ${esc(o.name)}</td><td class="n">${o.vans}/${o.vansOwned}</td><td class="n">${o.delivered}/${o.customers}</td><td class="n">${o.late}</td><td class="n">${fmt.dist(o.km)}</td><td class="n">${fmt.mins(o.mins)}</td><td class="n">${Math.round(o.fill * 100)}%</td><td class="n">${rs(o.total)}</td><td class="n">${rs(o.perDel)}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="improve">${R.whs.worst ? `<p><b class="hl">Most room to improve: ${esc(R.whs.worst.name)}.</b></p>` : '<p><b class="hl">All warehouses ran well today.</b></p>'}
      <ul class="report-list">${R.whs.list.filter(o => o.simulated).map(o => `<li><b>${esc(o.name)}:</b> ${o.tips.map(esc).join(' ')}</li>`).join('')}</ul></div>` : ''}
    <h3 class="report-h">Each van</h3>
    <div class="table-wrap"><table class="data"><thead><tr><th>Van</th><th>Status</th><th class="n">Left</th><th class="n">Back</th><th class="n">Delivered</th><th class="n">Late</th><th class="n">Distance</th><th class="n">On the road</th><th class="n">Cost</th></tr></thead><tbody>
      ${R.vans.map(v => `<tr><td><span class="vsw" style="background:${Theme.route(v.ri)}"></span> ${esc(v.name)}</td><td>${v.broken ? `<span class="badge late">Broke down ${fmt.time(v.brokenT)}</span>` : v.transfers ? '<span class="badge ok">Done, collected parcels</span>' : '<span class="badge ok">Done</span>'}</td><td class="n">${fmt.time(v.start)}</td><td class="n">${v.back == null ? '–' : fmt.time(v.back)}</td><td class="n">${v.delivered}</td><td class="n">${v.late}</td><td class="n">${fmt.dist(v.km)}</td><td class="n">${fmt.mins(v.mins)}</td><td class="n">${rs(v.cost + v.pen)}</td></tr>`).join('')}
    </tbody></table></div>
    ${ev.length ? `<h3 class="report-h">Breakdowns</h3><ul class="report-list">${ev.map(e => `<li><b>${fmt.time(e.t)} · ${esc(e.name)} broke down</b> with ${e.parcels} parcel${e.parcels === 1 ? '' : 's'} on board. ${e.helpers.map(hp => `${esc(vanName(hp.route))} ${hp.kind === 'running' ? 'came from its route' : hp.kind === 'second' ? 'came out of the warehouse again' : 'came out of the warehouse'}, collected ${hp.nodes.length} at ${fmt.time(hp.arrive)} and delivered ${hp.nodes.length > 1 ? 'them' : 'it'}.`).join(' ')}${e.lost ? ` ${e.lost} could not be collected.` : ''} Plan change: ${e.extraKm >= 0 ? '+' : '−'}${fmt.dist(Math.abs(e.extraKm))}.</li>`).join('')}</ul>` : ''}
    <h3 class="report-h">What happened during the day</h3>
    <div class="logbox">${logHTML(DS.log.slice().reverse())}</div>`;
  const md = openModal('Day summary', body, { cls: 'wide report' });
  const bar = h('div', { class: 'row-2 tight' });
  bar.append(...exportButtons('day-summary.csv', () => daySummaryCSV(R), 'summary', 'text/csv'));
  if (!isFramed) { const pb = h('button', { class: 'btn sm', type: 'button', onclick: () => window.print() }); pb.innerHTML = ICON.report + ' Print'; bar.append(pb); }
  md.head.insertBefore(bar, md.head.lastChild);
}

/* ===================== Save / open a file ===================== */
function saveFile() {
  const text = JSON.stringify({ app: 'SaffronRoute', version: 2, area: S.area, plan: planIsCurrent() ? S.plan : null }, null, 1);
  const name = (S.area && S.area.name || 'saffronroute').replace(/[^\w-]+/g, '-').toLowerCase() + '.json';
  if (isFramed) copyText(text, 'Your area (as text)'); else { downloadText(name, text, 'application/json'); toast('Saved as ' + name + '.', 'good'); }
}
function openFile() {
  const inp = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
  document.body.append(inp);
  inp.onchange = () => {
    const f = inp.files[0]; inp.remove(); if (!f) return;
    f.text().then(t => {
      const d = JSON.parse(t);
      if (!d.area || !d.area.depot) throw new Error('This file has no SaffronRoute area.');
      loadSaved(d.area, d.plan);
      closeWelcome();
      toast(`Opened ${f.name}.`, 'good');
    }).catch(e => toast('Could not open that file: ' + e.message, 'bad', 5000));
  };
  inp.click();
}
function loadSaved(area, plan) {
  S.area = area;
  S.area.customers.forEach(c => { if (!c.uid) c.uid = uid(); });
  S.plan = plan || null;
  store.set('plan', S.plan);
  Hist.past = []; Hist.future = []; Hist.last = JSON.stringify(S.area);
  Geo.Roads.status = 'none';
  refreshArea();
  fitArea();
  go(S.plan ? 'routes' : 'area');
  loadStreets(true).then(() => { Bus.emit('plan'); if (S.page === 'routes') Routes.render(); });
}

/* ===================== Welcome ===================== */
const EXAMPLE = { lat: 12.97195, lng: 77.64115, name: 'Example: Indiranagar, Bengaluru' };
function openWelcome() {
  const w = $('#welcome');
  w.hidden = false;
  w.innerHTML = `<div class="welcome-card" role="dialog" aria-labelledby="wcT">
    <div class="wc-logo">${$('.brand svg').outerHTML}</div>
    <h1 id="wcT">Plan delivery routes around you</h1>
    <p class="lead">SaffronRoute finds the shortest way for your vans to reach every customer on time. It takes three steps and about a minute.</p>
    ${isFramed ? `<p class="hint warnbox">${ICON.warn} This online preview can't reach map servers, so it uses a plain map with straight-line distances. For real streets, your location and road-following routes, open the downloaded <b>SaffronRoute.html</b> file.</p>` : ''}
    <button class="btn primary big block" type="button" id="wcLoc">${ICON.locate} Use my location</button>
    <p class="hint center" id="wcLocHint">Your browser will ask to share your location. Choose <b>Allow</b>.</p>
    <div class="or"><span>or</span></div>
    <form class="search" id="wcSearch"><span class="sicon">${ICON.search}</span><input type="search" id="wcQ" placeholder="Type your area, e.g. Koramangala, Bengaluru" autocomplete="off" aria-label="Search for a place"><button class="btn" type="submit">Find</button></form>
    <div id="wcResults" class="results"></div>
    <div class="row-2 tight"><button class="btn" type="button" id="wcEx">${ICON.sparkle} Try the example</button><button class="btn" type="button" id="wcOpen">${ICON.file} Open a saved file</button></div>
    ${S.area ? `<button class="btn quiet block" type="button" id="wcBack">Back to my area</button>` : ''}
  </div>`;
  $('#wcLoc').onclick = async () => {
    const hint = $('#wcLocHint');
    hint.innerHTML = '<span class="dotlive"></span> Waiting for your location… Look for the permission box at the top of the window.';
    try {
      const p = await Geo.locate();
      closeWelcome();
      const pr = startArea(p, 'Around me');
      go('area');
      await pr;
      toast('This is your area. Add customers with the buttons on the right.', 'good', 5000);
    } catch (e) {
      hint.innerHTML = isFramed ? `<b>Location isn't available in this online preview.</b> Open the downloaded SaffronRoute.html file to use it, or press <b>Try the example</b>.` : e.code === 1
        ? `<b>Location is turned off for this page.</b> To turn it on: click the icon at the left end of the address bar (a lock or an ⓘ), set <b>Location</b> to <b>Allow</b>, then press the button again. On a phone, also check that Location is on in your phone's settings. Or type your area below.`
        : `<b>Your location couldn't be found${e.code === 3 ? ' in time' : ''}.</b> Check that Location is on for your device, or type your area below.`;
      hint.classList.add('warnbox');
    }
  };
  $('#wcSearch').onsubmit = async e => {
    e.preventDefault();
    const q = $('#wcQ').value.trim(); if (!q) return;
    const box = $('#wcResults');
    box.innerHTML = '<p class="hint"><span class="dotlive"></span> Searching…</p>';
    try {
      const res = await Geo.Places.search(q);
      if (!res.length) { box.innerHTML = '<p class="hint">No places found. Try adding the city name.</p>'; return; }
      box.innerHTML = '';
      res.forEach(r => {
        const b = h('button', { class: 'result', type: 'button' });
        b.innerHTML = `${svgIcon('pin')}<span><b>${esc(r.name)}</b><small>${esc(r.where)}</small></span>`;
        b.onclick = () => { closeWelcome(); startArea(r, r.name); go('area'); };
        box.append(b);
      });
    } catch (err) {
      box.innerHTML = `<p class="hint warnbox">Search needs an internet connection. Press <b>Try the example</b> to use the app anyway.</p>`;
    }
  };
  $('#wcEx').onclick = () => { closeWelcome(); startArea(EXAMPLE, EXAMPLE.name, { samples: 14 }); go('area'); };
  $('#wcOpen').onclick = openFile;
  const back = $('#wcBack'); if (back) back.onclick = closeWelcome;
  setTimeout(() => $('#wcLoc').focus(), 30);
}
function closeWelcome() { $('#welcome').hidden = true; }

/* ===================== Settings & help ===================== */
function toggleSettings() {
  const pop = $('#settings');
  if (!pop.hidden) { pop.hidden = true; return; }
  const st = S.settings;
  pop.innerHTML = `
    <label class="switch"><span class="txt"><b>Dark mode</b></span><input type="checkbox" id="stDark" ${Theme.current() === 'dark' ? 'checked' : ''}></label>
    <label class="switch"><span class="txt"><b>Show costs in ₹</b><small>Fuel, vans, wages and late fines</small></span><input type="checkbox" id="stMoney" ${st.money ? 'checked' : ''}></label>
    <div class="field"><span class="lbl">Average driving speed</span><select id="stSpeed">${[15, 22, 30, 40].map(v => `<option value="${v}" ${v === st.speedKmh ? 'selected' : ''}>${v} km/h${v === 15 ? ' (busy city)' : v === 22 ? ' (city)' : v === 30 ? ' (town)' : ' (open roads)'}</option>`).join('')}</select></div>
    <div class="field"><span class="lbl">Time to hand over each parcel</span><select id="stUnload">${[2, 5, 10, 15].map(v => `<option value="${v}" ${v === st.unloadMin ? 'selected' : ''}>${v} minutes</option>`).join('')}</select></div>
    <div class="field"><span class="lbl">Help zone around each warehouse</span><select id="stHelp">${[0.5, 1, 1.5, 2, 3, 5].map(v => `<option value="${v}" ${v === helpKm() ? 'selected' : ''}>${v} km</option>`).join('')}</select><p class="hint">With several warehouses: if a van breaks down inside another warehouse's zone, that warehouse's van collects the parcels.</p></div>
    <hr>
    <div class="field"><span class="lbl">Google map (optional)</span>
      <input type="password" id="stGkey" autocomplete="off" spellcheck="false" placeholder="Paste your Google Maps key" value="${GMaps.key.replace(/"/g, '')}">
      <div class="row-2 tight"><button class="btn sm" type="button" id="stGuse">${GMaps.key ? 'Update key' : 'Use Google map'}</button><button class="btn sm quiet" type="button" id="stGoff" ${GMaps.key ? '' : 'disabled'}>Remove key</button></div>
      <small class="hint" id="stGmsg">${GMaps.status === 'ready' ? 'Google map is on.' : GMaps.status === 'loading' ? 'Connecting to Google…' : GMaps.status === 'failed' ? GMaps.error : 'Stays in this browser. Works with a Demo key or a normal key.'}</small></div>
    <hr>
    <label class="switch"><span class="txt"><b>Expert mode</b><small>Algorithm choices, cost graph and the Compare page</small></span><input type="checkbox" id="stExpert" ${st.expert ? 'checked' : ''}></label>
    ${st.expert ? `<button class="btn sm block" type="button" id="stCost">Edit the cost model (₹)</button>` : ''}
    <hr>
    <div class="row-2 tight"><button class="btn sm" type="button" id="stSave">${ICON.download} Save to file</button><button class="btn sm" type="button" id="stOpen">${ICON.file} Open file</button></div>
    <button class="btn sm quiet block" type="button" id="stNew">${ICON.pin} Start a new area</button>`;
  pop.hidden = false;
  const reflow = () => { refreshArea(); rerender(); };
  $('#stDark').onchange = () => Theme.toggle();
  $('#stMoney').onchange = e => { st.money = e.target.checked; saveSettings(); rerender(); };
  $('#stSpeed').onchange = e => { st.speedKmh = +e.target.value; saveSettings(); reflow(); };
  $('#stUnload').onchange = e => { st.unloadMin = +e.target.value; saveSettings(); reflow(); };
  $('#stHelp').onchange = e => { st.helpKm = +e.target.value; saveSettings(); S.map.requestDraw(); };
  $('#stExpert').onchange = e => { st.expert = e.target.checked; saveSettings(); renderNav(); pop.hidden = true; toggleSettings(); if (!st.expert && S.page === 'compare') go('area'); else rerender(); toast(st.expert ? 'Expert mode on: more controls appear on each page, plus Compare.' : 'Expert mode off.'); };
  $('#stGuse').onclick = async () => { const v = $('#stGkey').value; if (!v.trim()) { toast('Paste your Google Maps key first.'); return; } $('#stGmsg').textContent = 'Connecting to Google…'; await GMaps.setKey(v); const m = $('#stGmsg'); if (m) m.textContent = GMaps.ready() ? 'Google map is on.' : GMaps.error || ''; if (GMaps.ready()) toast('Google map is on.', 'good'); };
  $('#stGoff').onclick = () => { GMaps.setKey(''); pop.hidden = true; toast('Back to the OpenStreetMap picture.'); };
  const cb = $('#stCost'); if (cb) cb.onclick = () => { pop.hidden = true; costEditor(); };
  $('#stSave').onclick = () => { pop.hidden = true; saveFile(); };
  $('#stOpen').onclick = () => { pop.hidden = true; openFile(); };
  $('#stNew').onclick = () => { pop.hidden = true; openWelcome(); };
}
function costEditor() {
  const body = h('div');
  const fields = [['perKm', 'Fuel and upkeep, ₹ per km'], ['perVehicle', 'Each van used, ₹ per day'], ['wageHour', 'Driver, ₹ per hour'], ['latePerMin', 'Late fine, ₹ per minute'], ['latePerStop', 'Late fine, ₹ per late stop'], ['priorityMult', 'Urgent customers count ×'], ['overload', 'Overloading, ₹ per unit']];
  body.innerHTML = `<p class="lead">These values decide what "better" means. All methods use the same values.</p><div class="grid2">${fields.map(([k, l]) => `<label class="field"><span class="lbl">${l}</span><input type="number" min="0" step="any" data-k="${k}" value="${S.cost[k]}"></label>`).join('')}</div>
    <label class="switch"><span class="txt"><b>Fair workload</b><small>Prefer shifts of similar length</small></span><input type="checkbox" id="cbBal" ${S.cost.balance ? 'checked' : ''}></label>
    <div class="row-2 tight"><button class="btn sm quiet" type="button" id="cbReset">Restore defaults</button><button class="btn primary" type="button" id="cbOk">Save</button></div>`;
  const md = openModal('Cost model', body);
  $('#cbReset', body).onclick = () => { Object.assign(S.cost, { perKm: 12, perVehicle: 900, wageHour: 150, latePerMin: 30, latePerStop: 250, priorityMult: 3, overload: 400, balance: false }); store.set('cost', S.cost); md.close(); refreshArea(); rerender(); toast('Default costs restored.'); };
  $('#cbOk', body).onclick = () => {
    $$('input[data-k]', body).forEach(i => { S.cost[i.dataset.k] = Math.max(0, +i.value || 0); });
    S.cost.balance = $('#cbBal', body).checked;
    store.set('cost', S.cost); md.close(); refreshArea(); rerender(); toast('Cost model saved. Plan again to use it.', 'good');
  };
}
function openHelp() {
  const body = h('div', { class: 'help' });
  body.innerHTML = `
    <ol class="steps-help">
      <li><span class="stepno">1</span><div><b>Your area</b><p>Put your warehouse and customers on the map. Drag anything to move it. Click a customer in the list to change its parcel size or delivery time.</p></div></li>
      <li><span class="stepno">2</span><div><b>Plan the routes</b><p>Press <b>Plan my routes</b>. Watch the routes tidy up in a few seconds.</p></div></li>
      <li><span class="stepno">3</span><div><b>Your routes</b><p>Each van's stops in order with times. Open them in Google Maps or download a sheet for each driver.</p></div></li>
    </ol>
    <h3>What the map shows</h3>
    <div class="legend-grid">
      <div><span class="lg-depot">${svgIcon('warehouse')}</span>Warehouse</div>
      <div><span class="lg-pin">${svgIcon('home')}</span>Customer (colour = its van)</div>
      <div><span class="lg-van">${svgIcon('truck')}</span>Van on the road</div>
      <div><span class="lg-badge warn">${svgIcon('bolt')}</span>Urgent customer</div>
      <div><span class="lg-badge late">!</span>Will arrive late</div>
      <div><span class="lg-badge ok">${ICON.check}</span>Delivered</div>
    </div>
    <p class="hint">Map: drag to move around, scroll or pinch to zoom. Your work is saved in this browser automatically.</p>
    <button class="btn primary block" type="button" id="hpTour">${ICON.tour} Start the guided demo</button>`;
  const md = openModal('How to use SaffronRoute', body);
  $('#hpTour', body).onclick = () => { md.close(); Tour.open(); };
}

/* ===================== Guided demo ===================== */
const TOUR = [
  { title: 'Meet the area', text: 'A warehouse in Indiranagar, Bengaluru, three vans, and fourteen real shops, clinics and homes nearby, each with a parcel and a delivery time.', say: 'Each pin is a customer; the dark square is our warehouse. All of these places are real.', label: 'Load the example',
    run: () => { closeWelcome(); startArea(EXAMPLE, EXAMPLE.name, { samples: 14 }); go('area'); } },
  { title: 'Customer details', text: 'Click any customer in the list to see and change its parcel size, delivery time and whether it is urgent. Everything can be dragged on the map.', say: 'Setting up a day takes about a minute.', label: 'Open the first customer',
    run: () => { go('area'); if (S.area && S.area.customers[0]) Area.select(S.area.customers[0].uid, true); } },
  { title: 'Plan the routes', text: 'First a quick, messy plan appears. Then the AI makes thousands of small changes every second and keeps the ones that help.', say: 'Watch the routes untangle and the late warnings disappear.', label: 'Plan my routes',
    run: () => { go('plan'); setTimeout(startPlanning, 200); } },
  { title: 'The result', text: 'Each van gets its stops in order with arrival times, following the real roads. A driver can open the route in Google Maps.', say: 'Compared with the quick first plan, the AI drives less and makes every delivery on time.', label: 'See the routes',
    run: () => go('routes') },
  { title: 'A live day', text: 'The vans drive their routes. Add a new urgent order or break down a van: the plan adapts without starting over.', say: 'Planning does not stop at 8 AM.', label: 'Start the day',
    run: () => { go('live'); setTimeout(() => { if (DS.ready && !DS.playing) { const b = $('#lvPlay'); b && b.click(); } }, 300); } },
  { title: 'Human vs AI', text: 'Drag customers between routes yourself, then let the AI continue from your plan.', say: 'Can anyone in the room beat it?', label: 'Try it yourself',
    run: () => go('try') },
  { title: 'For the examiners', text: 'Expert mode adds the algorithm settings, a live cost graph, an algorithm race, repeated-run statistics, trade-offs and benchmarks.', say: 'This is where we compare methods fairly.', label: 'Turn on Expert mode and race',
    run: () => { S.settings.expert = true; saveSettings(); renderNav(); AN.tab = 'race'; go('compare'); setTimeout(() => Race.start(), 200); } }
];
const Tour = {
  i: 0,
  open() { Tour.i = 0; Tour.render(); },
  close() { $('#tour').hidden = true; },
  render() {
    const s = TOUR[Tour.i], el = $('#tour');
    el.hidden = false;
    el.innerHTML = `<span class="step">STEP ${Tour.i + 1} OF ${TOUR.length}</span><h3>${s.title}</h3><p>${s.text}</p><p class="say">“${s.say}”</p>
      <footer><button class="btn primary sm" type="button" id="tDo">${ICON.play} ${s.label}</button><span class="grow"></span>
      <button class="btn quiet sm" type="button" id="tBack" ${Tour.i === 0 ? 'disabled' : ''}>Back</button>
      <button class="btn sm" type="button" id="tNext">${Tour.i === TOUR.length - 1 ? 'Finish' : 'Next'}</button>
      <button class="icon-btn sm" type="button" id="tClose" aria-label="Close the demo">${ICON.close}</button></footer>`;
    $('#tDo').onclick = () => s.run();
    $('#tBack').onclick = () => { Tour.i = Math.max(0, Tour.i - 1); Tour.render(); };
    $('#tNext').onclick = () => { if (Tour.i === TOUR.length - 1) Tour.close(); else { Tour.i++; Tour.render(); } };
    $('#tClose').onclick = Tour.close;
  }
};

/* ===================== Navigation ===================== */
const PAGES = {
  area: { mod: Area, map: true, step: 1, label: 'Your area' },
  plan: { mod: Plan, map: true, step: 2, label: 'Plan' },
  routes: { mod: Routes, map: true, step: 3, label: 'Routes' },
  live: { mod: Live, map: true, label: 'Live day' },
  try: { mod: Challenge, map: true, label: 'Try it yourself' },
  learn: { mod: Learn, map: false, label: 'How it works' },
  compare: { mod: Analyze, map: false, label: 'Compare', expert: true }
};
function renderNav() {
  const nav = $('#nav');
  const done = { area: S.area && S.area.customers.length > 0, plan: planIsCurrent(), routes: planIsCurrent() };
  nav.innerHTML = `<div class="steps">${['area', 'plan', 'routes'].map(p => `<button type="button" data-page="${p}" aria-current="${S.page === p ? 'page' : 'false'}"><span class="n">${done[p] && S.page !== p ? ICON.check : PAGES[p].step}</span><span class="t">${PAGES[p].label}</span></button>`).join('<i class="dash"></i>')}</div>
    <div class="more">${['live', 'try', 'learn', 'compare'].filter(p => !PAGES[p].expert || S.settings.expert).map(p => `<button type="button" data-page="${p}" aria-current="${S.page === p ? 'page' : 'false'}">${PAGES[p].label}</button>`).join('')}</div>`;
  $$('[data-page]', nav).forEach(b => b.onclick = () => go(b.dataset.page));
}
function go(page) {
  if (!PAGES[page] || (PAGES[page].expert && !S.settings.expert)) page = 'area';
  if (!S.area && page !== 'learn') { openWelcome(); page = 'area'; }
  const prev = S.page;
  S.page = page;
  if (prev === 'live' && page !== 'live') DS.playing = false;
  const P_ = PAGES[page];
  $('#app').classList.toggle('no-map', !P_.map);
  $('#stage').hidden = !P_.map; $('#panel').hidden = !P_.map; $('#wide').hidden = P_.map;
  $('#mapCard').hidden = true; $('#mapTools').innerHTML = ''; $('#mapProg').style.width = '0%';
  $('#mapSearch').hidden = page !== 'area';
  if (S.map) { S.map.showDelta(null); S.map.hideTip(); }
  if (Area.tool !== 'move' && page !== 'area') Area.tool = 'move';
  try { if (location.hash.slice(1) !== page) history.replaceState(null, '', '#' + page); } catch (e) { /* sandboxed */ }
  renderNav();
  if (S.area || page === 'learn') P_.mod.mount();
  $('#panel').scrollTop = 0; $('#wide').scrollTop = 0;
  if (P_.map && S.map) S.map.requestDraw();
}
function rerender() { if (S.area) go(S.page); }

/* ===================== Map overlay controls ===================== */
function mapControls() {
  const c = $('#mapCtl');
  c.innerHTML = `<button type="button" id="zIn" title="Zoom in" aria-label="Zoom in">${ICON.plus}</button><button type="button" id="zOut" title="Zoom out" aria-label="Zoom out">${ICON.minus}</button><button type="button" id="zFit" title="Show everything" aria-label="Show everything">${ICON.fit}</button><button type="button" id="zMe" title="Go to my location" aria-label="Go to my location">${ICON.locate}</button>`;
  $('#zIn').onclick = () => S.map.zoomBy(1);
  $('#zOut').onclick = () => S.map.zoomBy(-1);
  $('#zFit').onclick = () => fitArea();
  $('#zMe').onclick = async () => {
    try {
      const p = await Geo.locate();
      S.map.pulse(p, Theme.c.primary, 1600);
      const m = Geo.merc(p.lat, p.lng); S.map.view.cx = m.x; S.map.view.cy = m.y; S.map.view.zoom = Math.max(S.map.view.zoom, 15); S.map.requestDraw();
      if (S.page === 'area' && S.area && Geo.haversine(p, S.area.depot) > 0.05) toastAction('This is where you are.', 'Move warehouse here', () => Area.moveDepot(p), 7000);
    } catch (e) { toast(e.code === 1 ? 'Location is turned off for this page. Allow it from the icon at the left of the address bar.' : 'Your location could not be found.', 'bad', 5000); }
  };
  const f = $('#mapSearch');
  f.innerHTML = `<span class="sicon">${ICON.search}</span><input type="search" id="msQ" placeholder="Find a place" aria-label="Find a place on the map" autocomplete="off"><div class="results floating" id="msRes" hidden></div>`;
  let timer = 0;
  const q = $('#msQ'), res = $('#msRes');
  const run = async () => {
    const v = q.value.trim(); if (v.length < 3) { res.hidden = true; return; }
    try {
      const list = await Geo.Places.search(v, S.area ? S.area.depot : null);
      res.innerHTML = ''; res.hidden = !list.length;
      list.forEach(r => {
        const b = h('button', { class: 'result', type: 'button' });
        b.innerHTML = `${svgIcon('pin')}<span><b>${esc(r.name)}</b><small>${esc(r.where)}</small></span>`;
        b.onclick = () => {
          res.hidden = true; q.value = r.name;
          const m = Geo.merc(r.lat, r.lng); S.map.view.cx = m.x; S.map.view.cy = m.y; S.map.view.zoom = Math.max(S.map.view.zoom, 16); S.map.requestDraw();
          S.map.pulse(r, Theme.c.primary, 1600);
          const inside = !Geo.Roads.center || Geo.haversine(Geo.Roads.center, r) <= Geo.Roads.radiusKm();
          toastAction(inside ? `Found ${r.name}.` : `${r.name} is outside your delivery area.`, inside ? 'Add as customer' : 'Move warehouse here', () => {
            if (inside) { Area.addAt(r); const c = S.area.customers[S.area.customers.length - 1]; c.name = r.name; commit(); Area.select(c.uid, true); }
            else Area.moveDepot(r);
          }, 8000);
        };
        res.append(b);
      });
    } catch (e) { res.hidden = false; res.innerHTML = '<p class="hint">Search needs an internet connection.</p>'; }
  };
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 450); });
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(timer); run(); } if (e.key === 'Escape') res.hidden = true; });
  document.addEventListener('click', e => { if (!f.contains(e.target)) res.hidden = true; });
}
function updateAttribution() {
  const a = $('#mapAttr');
  const geo = S.inst && isGeo(S.inst);
  const tiles = geo && Tiles.status !== 'failed';
  a.hidden = !geo;
  a.innerHTML = geo && GMaps.ready() ? 'Map © Google · Routes follow streets from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' : tiles ? 'Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors · © <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>'
    : Geo.Roads.status === 'ready' ? 'Streets © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' : 'Plain map (no street picture)';
}

/* ===================== Boot ===================== */
function boot() {
  ENGINE_SRC = $('#engine-src').textContent;
  Theme.init();
  updateThemeButton();
  $('#themeBtn').addEventListener('click', Theme.toggle);
  $('#helpBtn').addEventListener('click', openHelp);
  $('#setBtn').addEventListener('click', e => { e.stopPropagation(); toggleSettings(); });
  document.addEventListener('click', e => { const p = $('#settings'); if (!p.hidden && !p.contains(e.target) && e.target.closest('#setBtn') == null) p.hidden = true; });
  S.map = new MapView($('#mapwrap'));
  mapControls();
  GMaps.init();
  Bus.on('tiles', updateAttribution);
  Bus.on('gmaps', updateAttribution);
  Bus.on('area', updateAttribution);
  Bus.on('area', () => { if (['area', 'plan', 'routes'].includes(S.page)) renderNav(); });
  Bus.on('plan', renderNav);
  Geo.Roads.on(updateAttribution);
  Bus.on('theme', () => { if (S.page === 'learn') Learn.mount(); else if (S.page === 'compare') Analyze.mount(); else if (S.page === 'live') Live.render(true); else if (S.page === 'routes') Routes.render(); else if (S.page === 'plan') Plan.render(); });
  window.addEventListener('resize', () => { clearTimeout(boot.rt); boot.rt = setTimeout(() => { if (S.page === 'plan') Plan.renderTele(); if (S.page === 'compare') redrawMinis(); }, 150); });
  document.addEventListener('keydown', e => {
    if (e.target.closest('input, select, textarea, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) {
      if ((e.ctrlKey || e.metaKey) && !e.target.closest('input, textarea') && S.page === 'area') { if (e.key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } if (e.key === 'y') { e.preventDefault(); redo(); } }
      return;
    }
    if (document.querySelector('.modal-back')) return;
    if (e.key === 'Escape') { $('#settings').hidden = true; if (S.page === 'area') { Area.setTool('move'); Area.select(null); } }
  });
  const saved = store.get('area', null);
  const page = location.hash.slice(1);
  if (saved && saved.depot) {
    S.area = saved;
    S.plan = store.get('plan', null);
    Hist.last = JSON.stringify(S.area);
    refreshArea();
    fitArea();
    go(PAGES[page] ? page : (S.plan ? 'routes' : 'area'));
    loadStreets(true).then(() => { renderNav(); if (S.page === 'routes') Routes.render(); if (S.page === 'plan') Plan.render(); });
  } else {
    S.map.setProvider(() => null);
    S.map.view = Object.assign({ zoom: 12 }, (() => { const m = Geo.merc(EXAMPLE.lat, EXAMPLE.lng); return { cx: m.x, cy: m.y }; })());
    renderNav();
    if (page === 'learn') go('learn'); else openWelcome();
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
