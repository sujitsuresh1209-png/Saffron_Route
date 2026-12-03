/* ===================== Learn ===================== */
function moveSVG(kind) {
  const N = { D: [14, 50], u1: [58, 20], u2: [104, 13], u3: [150, 21], l1: [58, 80], l2: [104, 87], l3: [150, 79], p1: [58, 18], p2: [150, 18], p3: [150, 82], p4: [58, 82] };
  const sets = {
    relocate: { keep: ['D-u1', 'u3-D', 'D-l1', 'l2-l3', 'l3-D'], old: ['u1-u2', 'u2-u3', 'l1-l2'], add: ['u1-u3', 'l1-u2', 'u2-l2'], hi: ['u2'], A: ['u1', 'u3'], B: ['l1', 'u2', 'l2', 'l3'] },
    swap: { keep: ['D-u1', 'u3-D', 'D-l1', 'l3-D'], old: ['u1-u2', 'u2-u3', 'l1-l2', 'l2-l3'], add: ['u1-l2', 'l2-u3', 'l1-u2', 'u2-l3'], hi: ['u2', 'l2'], A: ['u1', 'l2', 'u3'], B: ['l1', 'u2', 'l3'] },
    '2opt': { keep: ['D-p1', 'p2-p3', 'p4-D'], old: ['p1-p3', 'p2-p4'], add: ['p1-p2', 'p3-p4'], hi: [], A: ['p1', 'p2', 'p3', 'p4'], B: [] },
    '2optx': { keep: ['D-u1', 'u2-u3', 'u3-D', 'D-l1', 'l2-l3', 'l3-D'], old: ['u1-u2', 'l1-l2'], add: ['u1-l2', 'l1-u2'], hi: [], A: ['u1', 'l2', 'l3'], B: ['l1', 'u2', 'u3'] },
    oropt: { keep: ['D-u1', 'D-l1', 'l1-l2', 'l3-D', 'u2-u3'], old: ['u1-u2', 'u3-D', 'l2-l3'], add: ['u1-D', 'l2-u2', 'u3-l3'], hi: ['u2', 'u3'], A: ['u1'], B: ['l1', 'l2', 'u2', 'u3', 'l3'] }
  }[kind];
  const col = n => sets.A.includes(n) ? 'var(--r1)' : sets.B.includes(n) ? 'var(--r3)' : 'var(--muted)';
  const line = (e, style) => { const [a, b] = e.split('-'); const A = N[a], B = N[b]; return `<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" style="${style}"/>`; };
  const edgeCol = e => { const [a, b] = e.split('-'); const n = a === 'D' ? b : a; return col(n); };
  const nodes = Object.keys(N).filter(k => k !== 'D' && [...sets.keep, ...sets.old, ...sets.add].some(e => e.split('-').includes(k)));
  return `<svg viewBox="0 0 170 100" role="img" aria-label="${VRP.OP_LABELS[kind]} move">
    ${sets.old.map(e => line(e, 'stroke:var(--muted);stroke-width:1.5;stroke-dasharray:3 3;opacity:.7')).join('')}
    ${sets.keep.map(e => line(e, `stroke:${edgeCol(e)};stroke-width:2;opacity:.55`)).join('')}
    ${sets.add.map(e => line(e, `stroke:${edgeCol(e)};stroke-width:2.6`)).join('')}
    <rect x="7" y="43" width="14" height="14" rx="3" style="fill:var(--ink)"/>
    ${nodes.map(k => `<circle cx="${N[k][0]}" cy="${N[k][1]}" r="${sets.hi.includes(k) ? 6.5 : 5}" style="fill:${col(k)};stroke:${sets.hi.includes(k) ? 'var(--ink)' : 'var(--surface)'};stroke-width:${sets.hi.includes(k) ? 2 : 1.5}"/>`).join('')}
  </svg>`;
}


/* ===================== How it works ===================== */
const Learn = {
  sections: [
    ['plain', 'In plain words'], ['roads', 'Maps and roads'], ['cost', 'How plans are scored'], ['construct', 'The quick first plan'],
    ['moves', 'Small changes'], ['sa', 'Simulated annealing'], ['tabu', 'Tabu search'], ['dynamic', 'Live day'], ['multi', 'Trade-offs'],
    ['stats', 'Fair comparison'], ['limits', 'Limits'], ['viva', 'Viva questions'], ['refs', 'References']
  ],
  mount() {
    const W = S.W || VRP.weightsFor('city');
    $('#wide').innerHTML = `<div class="learn-wrap"><nav class="toc" aria-label="Sections">${Learn.sections.map(([id, t]) => `<a href="#l-${id}" data-to="l-${id}">${t}</a>`).join('')}</nav><div class="learn-inner"><article>
<h1 id="l-plain">How SaffronRoute works</h1>
<p class="lead">You have a warehouse, a few vans and customers who each want a parcel at a certain time. SaffronRoute decides <b>which van visits which customers, and in what order</b>, so the vans drive as little as possible and nobody is late.</p>
<div class="how">
  <div><span class="hi">${svgIcon('pin')}</span><b>1. Your area</b><p>You place the warehouse and customers on a real street map, or let the app pick real shops nearby.</p></div>
  <div><span class="hi">${ICON.route}</span><b>2. A quick first plan</b><p>Each van simply drives to the nearest customer next. It's fast but messy: long detours and some late deliveries.</p></div>
  <div><span class="hi">${ICON.ai}</span><b>3. The AI improves it</b><p>It makes thousands of small changes every second, like moving a customer to another van, and keeps the ones that help.</p></div>
  <div><span class="hi">${svgIcon('truck')}</span><b>4. Ready for the day</b><p>Each driver gets a list of stops with times and a Google Maps link. During the day, new orders and breakdowns are handled without starting over.</p></div>
</div>
<p>There are more possible plans than anyone could ever check, even for 30 customers. So instead of checking them all, the app searches cleverly and finds a very good plan in seconds. It isn't guaranteed to be the perfect plan, but it is usually far better than planning by hand.</p>

<h2 id="l-roads">Maps and roads</h2>
<p>The street map and road data come from <b>OpenStreetMap</b>, a free map made by volunteers. When you open your area, the app downloads the streets around your warehouse once and keeps a copy in your browser, so it opens faster next time and works offline. Distances between every pair of stops are measured <b>along the roads</b> with Dijkstra's shortest-path method, and the route lines on the map follow those roads. Google Maps is used only for the "Open in Google Maps" buttons, which hand each van's stops to Google for turn-by-turn directions.</p>
<p>If the streets can't be downloaded (no internet), the app still works on a plain map and measures straight-line distances instead, and says so on screen.</p>

<h2 id="l-cost">How plans are scored</h2>
<p>Every method is scored by the same rule, so comparisons are fair. Behind the scenes each plan gets a cost in rupees:</p>
<code class="formula">cost = ${W.perKm} × km  +  ${W.perVehicle} × vans used  +  ${(W.perMin * 60).toFixed(0)}/h × driver time
     + ${W.latePerMin} × late minutes × (${W.priorityMult} for urgent customers)  +  ${W.latePerStop} × late stops
     + ${W.overload} × units over capacity</code>
<p>These rupee values are assumptions; in Expert mode you can change them under Settings. Being late is allowed but expensive. That lets the search pass through imperfect plans on its way to good ones. Arriving early is free, but the van waits, and waiting is paid as driver time. Vans leave the warehouse just in time for their first stop.</p>
<p>Both AI methods also use <b>adaptive penalties</b>: while the plan they are working on has late deliveries, lateness counts up to 3× more; once it is clean, the extra weight relaxes. Reported costs always use the normal weights.</p>

<h2 id="l-construct">The quick first plan</h2>
<h3>Nearest neighbour</h3>
<p>A van leaves the warehouse and keeps driving to the closest customer whose time slot is still open and whose parcel still fits. It doesn't look ahead at the drive time, so some stops end up late. When nothing fits, the next van starts. This is the "before" picture.</p>
<h3>Clarke-Wright savings (Expert mode)</h3>
<p>Start with one van per customer. Joining two routes so that <code>i</code> is followed by <code>j</code> saves <code>d(warehouse,i) + d(warehouse,j) − d(i,j)</code>. Join the biggest savings first while every parcel fits and every slot is still met. This is a strong classical method that the AI is compared against.</p>

<h2 id="l-moves">Small changes</h2>
<p>Both AI methods improve a plan with small edits. Dashed grey lines are removed and bold lines are added.</p>
<div class="moves">
  <div class="move">${moveSVG('relocate')}<b>Relocate</b><span>Move one customer to another place or van.</span></div>
  <div class="move">${moveSVG('swap')}<b>Swap</b><span>Exchange two customers.</span></div>
  <div class="move">${moveSVG('2opt')}<b>2-opt</b><span>Reverse a stretch of one route to remove a crossing.</span></div>
  <div class="move">${moveSVG('2optx')}<b>2-opt*</b><span>Swap the endings of two routes.</span></div>
  <div class="move">${moveSVG('oropt')}<b>Or-opt</b><span>Move a chain of 2–3 neighbours together.</span></div>
</div>
<p>Only the routes a change touches are re-scored, so the app tests hundreds of thousands of changes per second.</p>

<h2 id="l-sa">Simulated annealing (the main method)</h2>
<p>Pick a random change. If the plan gets better, keep it. If it gets worse by Δ, keep it anyway with probability <code>e^(−Δ/T)</code>. The "temperature" <code>T</code> starts high, so early on the search wanders freely and can climb out of dead ends; it then cools down until only real improvements are kept. The name comes from how metal is heated and slowly cooled to make it stronger.</p>
<ul>
<li><b>Starting temperature:</b> set automatically so a typical worse change is accepted half the time at the start.</li>
<li><b>Learning which changes help:</b> changes that lead to a new best plan earn points, and the app picks those kinds of changes more often. Expert mode shows this live.</li>
</ul>

<h2 id="l-tabu">Tabu search</h2>
<p>Each step looks at up to 240 possible changes and takes the best one, even if it is slightly worse. To stop it from undoing that change and going round in circles, a short memory (the <b>tabu list</b>) blocks moving a customer back to the van it just left for a few steps. A blocked change is still allowed if it gives the best plan seen so far (<b>aspiration</b>). After a long time without progress the search shakes up the best plan and continues (<b>diversification</b>).</p>
<p>Annealing escapes dead ends with chance; tabu search escapes them with memory.</p>

<h2 id="l-dynamic">Live day</h2>
<p><b>New orders</b> are fitted into the cheapest spot of any van that can still change (cheapest insertion), then the plan keeps improving without starting over. A stop becomes <b>fixed</b> once its van has set off towards it, so re-planning only changes the future. When a van <b>breaks down</b>, it keeps the deliveries it already made and its other stops are handed to other vans. <b>Heavy traffic</b> makes trips slower around 1 PM (up to 1.8×) and 6 PM (up to 1.6×). After every change, a careful version of annealing re-plans in the background for about a second.</p>

<h2 id="l-multi">Trade-offs (Expert mode)</h2>
<p>Fewer vans, shorter distance and fewer late deliveries pull against each other. The Trade-offs view builds plans two ways: the <b>weighted sum</b> method makes lateness or vans cheaper or dearer; the <b>ε-constraint</b> method caps the number of vans and optimizes the rest, which finds plans the weighted sum can miss. A plan is <b>Pareto-optimal</b> when no other plan is at least as good on all three goals and better on one.</p>

<h2 id="l-stats">Fair comparison (Expert mode)</h2>
<p>Every method sees the same area, roads, cost rule and time limit. Because annealing and tabu search use chance, the Statistics view repeats each one many times with paired random seeds and reports best, average, spread and worst. Every finished plan is also re-checked by an independent checker that recomputes distances and arrival times and confirms every customer is visited exactly once.</p>

<h2 id="l-limits">Limits</h2>
<ul>
<li>One-way streets and turn restrictions are not considered, and travel speed is one average for all roads.</li>
<li>All vans are the same size and each makes one trip.</li>
<li>Rupee costs and the traffic curve are assumptions for illustration.</li>
<li>Results are very good but not guaranteed to be the best possible.</li>
<li>Street data depends on OpenStreetMap coverage in your area.</li>
</ul>

<h2 id="l-viva">Viva questions</h2>
${[
  ['What problem does this solve?', 'The vehicle routing problem with time windows (VRPTW): assign customers to vans and order each van\'s stops so that every parcel fits, arrives inside its time window, and total cost (distance, vans, driver time, lateness) is as low as possible. It is NP-hard.'],
  ['Why not solve it exactly?', 'Exact methods such as branch-and-price exist, but their run time grows very fast with size. A dispatcher needs a good answer in seconds and must re-plan when things change, which is what metaheuristics are good at.'],
  ['How are road distances computed?', 'The street network around the warehouse is downloaded from OpenStreetMap through the Overpass API, turned into a graph, and Dijkstra\'s algorithm is run from every stop. That gives a full matrix of road distances and the road shape of every leg. Customers are snapped to the nearest street point.'],
  ['Why accept worse moves in simulated annealing?', 'A search that only accepts improvements stops at the first local optimum. Accepting some uphill moves while the temperature is high lets it leave that valley. Cooling then turns it into a pure improvement search at the end.'],
  ['What stops tabu search from cycling?', 'The tabu list blocks moving a customer back to the van it just left for a number of steps. Aspiration allows a blocked move if it gives the best plan so far, and diversification restarts from the best plan after a long stall.'],
  ['Why soft time windows?', 'If lateness were simply forbidden, the search could get stuck when every neighbouring plan breaks a window. Charging for lateness lets it pass through slightly late plans, and adaptive penalties push it back to on-time plans.'],
  ['How do you know the numbers are right?', 'An independent checker recomputes every distance and arrival time and confirms each customer appears exactly once. The engine and road routing have automated tests, including one that compares incremental cost tracking with a full re-evaluation after 20,000 moves.'],
  ['How does re-planning avoid changing the past?', 'Stops a van has already set off for are locked. Changes are only generated after the locked part of each route, and new orders are only inserted there too.'],
  ['What would you add next?', 'One-way streets and live traffic, different van sizes, multiple trips per van, electric vans with charging stops, and a hybrid genetic algorithm, which is the current state of the art on benchmarks.']
].map(([q, a]) => `<details class="qa"><summary>${q}</summary><p>${a}</p></details>`).join('')}

<h2 id="l-refs">References</h2>
<ul>
<li>M. M. Solomon (1987). Algorithms for the vehicle routing and scheduling problems with time window constraints. <i>Operations Research</i> 35(2).</li>
<li>G. Clarke and J. W. Wright (1964). Scheduling of vehicles from a central depot to a number of delivery points. <i>Operations Research</i> 12(4).</li>
<li>S. Kirkpatrick, C. D. Gelatt and M. P. Vecchi (1983). Optimization by simulated annealing. <i>Science</i> 220.</li>
<li>F. Glover (1986). Future paths for integer programming and links to artificial intelligence. <i>Computers & Operations Research</i> 13(5).</li>
<li>E. W. Dijkstra (1959). A note on two problems in connexion with graphs. <i>Numerische Mathematik</i> 1.</li>
<li>W.-C. Chiang and R. A. Russell (1996). Simulated annealing metaheuristics for the VRPTW. <i>Annals of Operations Research</i> 63.</li>
<li>J.-F. Cordeau, G. Laporte and A. Mercier (2001). A unified tabu search heuristic for vehicle routing problems with time windows. <i>Journal of the Operational Research Society</i> 52.</li>
<li>OpenStreetMap contributors, <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">openstreetmap.org/copyright</a>; map style © <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>.</li>
<li>SINTEF, <a href="https://www.sintef.no/projectweb/top/vrptw/" target="_blank" rel="noopener">VRPTW benchmark instances and best-known results</a>.</li>
</ul>
</article></div></div>`;
    $$('#wide .toc a').forEach(a => a.addEventListener('click', e => { e.preventDefault(); const el = document.getElementById(a.dataset.to); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  }
};
