"""Live day: breakdown rescue (pick-up from the broken van), 2nd trips, day summary, Quick vs Best."""
import os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from harness import *
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots'
os.makedirs(OUT, exist_ok=True)
errors, checks = [], {}
def check(name, cond, info=''):
    checks[name] = bool(cond)
    if not cond: errors.append(f'CHECK FAILED {name} {info}')
def shot(page, name): page.screenshot(path=os.path.join(OUT, name + '.png'))

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1440, 'height': 900}, geolocation=HOME, permissions=['geolocation'])
    online(ctx)
    page = ctx.new_page(); watch(page, errors, 'rescue')
    page.goto(URL); page.wait_for_timeout(600)
    page.click('#wcLoc'); page.wait_for_function("Geo.Roads.status === 'ready'", timeout=20000); page.wait_for_timeout(500)
    page.click('#arSamples'); page.wait_for_timeout(800)
    page.click('#arSamples'); page.wait_for_timeout(800)
    n = page.evaluate("S.area.customers.length")
    page.evaluate("S.area.vans.count = 4; S.area.vans.size = 'S'; S.area.customers = S.area.customers.slice(0, 21); commit('vans')"); page.wait_for_timeout(300)
    print('customers', n, 'vans', page.evaluate("S.area.vans"))
    page.click('#arNext'); page.wait_for_timeout(500)
    # ---- Quick vs Best on the same area
    res = {}
    for q in ('quick', 'best'):
        page.click(f'#plQuality button[data-v="{q}"]'); page.wait_for_timeout(200)
        page.click('#plGo')
        page.wait_for_function("PL.phase === 'done'", timeout=60000); page.wait_for_timeout(300)
        res[q] = page.evaluate("({algo: S.plan.algo, cost: Math.round(S.plan.after.cost), dist: +S.plan.after.dist.toFixed(2), dur: Math.round(S.plan.after.dur), late: S.plan.after.lateStops, used: S.plan.after.used, iters: S.plan.iters, ms: Math.round(S.plan.ms), ok: PL.checked.ok, stages: PL.log.filter(l => /^Step \\d of/.test(l.title)).length})")
        shot(page, f'r-plan-{q}')
    print(json.dumps(res))
    check('quick uses one stage, best uses four', res['quick']['stages'] == 1 and res['best']['stages'] == 4, res)
    check('quick is a full search too (not a cut-short one)', res['quick']['ms'] > 5000, res)
    check('best drives no further than quick', res['best']['dist'] <= res['quick']['dist'] * 1.02, res)
    check('best is cheaper or equal overall', res['best']['cost'] <= res['quick']['cost'] + 1, res)
    check('both plans valid', res['quick']['ok'] and res['best']['ok'])
    # ---- Live day
    page.click('#nav [data-page="live"]'); page.wait_for_timeout(500)
    check('speed choices are slower', page.evaluate("SPEEDS.map(s => s.v).join(',')") == '2,5,12,40')
    page.evaluate("DS.speed = 60"); page.click('#lvPlay')
    # wait until some van has finished 3 stops and is still on the road
    page.wait_for_function("""(() => DS.sol.routes.some((r, i) => { const sc = DS.disp.scheds[i]; return !r.broken && sc.stops.filter(s => s.end <= DS.t).length >= 3 && DS.t < sc.stops[sc.stops.length-1].end - 5; }))()""", timeout=60000)
    page.click('#lvPlay')  # pause
    ri = page.evaluate("""DS.sol.routes.findIndex((r, i) => { const sc = DS.disp.scheds[i]; return !r.broken && sc.stops.filter(s => s.end <= DS.t).length >= 3 && DS.t < sc.stops[sc.stops.length-1].end - 5; })""")
    states = page.evaluate(f"DS.sol.routes.map((r, i) => i === {ri} ? 'x' : VRP.vanState(DS.inst, DS.sol, i, DS.t))")
    print('states before breakdown', states)
    before = page.evaluate(f"({{ t: DS.t, left: DS.sol.routes[{ri}].seq.filter((n, k) => DS.disp.scheds[{ri}].stops[k].end > DS.t), pos: DS.vans.find(v => v.ri === {ri}).m }})")
    page.select_option('#lvVan', str(ri)); page.click('#lvBreak'); page.wait_for_function("!DS.busy"); page.wait_for_timeout(400)
    info = page.evaluate(f"""(() => {{ const inst = DS.inst, ev = DS.events.filter(e => e.kind === 'breakdown').pop();
      const pk = inst.customers.map((c, i) => c.pickup ? i + 1 : 0).filter(Boolean);
      const out = {{ helpers: ev.helpers, lost: ev.lost, pickups: pk.length, checks: [] }};
      for (const h of ev.helpers) {{
        const r = DS.sol.routes[h.route], seq = r.seq, sc = DS.disp.scheds[h.route];
        const p = seq.find(n => inst.customers[n-1].pickup && h.nodes.every(x => inst.customers[x-1].viaPickup === n));
        const st = sc.stops.find(s => s.node === p);
        const m = nodeMerc(inst, p), bm = DS.sol.routes[{ri}].brokenAt;
        out.checks.push({{ route: h.route, kind: h.kind, pickupBefore: h.nodes.every(x => seq.indexOf(x) > seq.indexOf(p)), arriveAfterBreak: st.arrive > DS.t + 0.5, travel: +(st.arrive - st.depart).toFixed(1), atBrokenVan: Math.hypot(m.x - bm.x, m.y - bm.y) < 1e-9, locked: r.locked >= seq.indexOf(p) + 1 + h.nodes.length }});
      }}
      out.covered = ev.helpers.reduce((a, h) => a + h.nodes.length, 0) + ev.lost;
      out.chk = VRP.checkSolution(inst, DS.sol).ok;
      return out; }})()""")
    print('breakdown 1', json.dumps(info))
    check('every stranded parcel is collected', info['covered'] == len(before['left']) and info['lost'] == 0, (info, before['left']))
    check('collection happens at the broken van', all(c['atBrokenVan'] for c in info['checks']))
    check('collection before delivery', all(c['pickupBefore'] for c in info['checks']))
    check('rescue van arrives after the breakdown (it must drive there)', all(c['arriveAfterBreak'] and c['travel'] > 0 for c in info['checks']), info['checks'])
    check('rescue block is committed', all(c['locked'] for c in info['checks']))
    check('a van on the road is used first when there is one', info['checks'][0]['kind'] == 'running' if 'running' in states else info['checks'][0]['kind'] in ('idle', 'waiting', 'second'), (states, info['checks']))
    check('plan still valid', info['chk'])
    shot(page, 'r-live-break1')
    # play until every van is home or broken, breaking each van that is still out (cascade)
    page.evaluate("DS.speed = 60"); page.click('#lvPlay')
    breaks = 1
    for k in range(80):
        page.wait_for_timeout(250)
        if page.evaluate("DS.ended"): break
        out = page.evaluate("DS.sol.routes.map((r, i) => ({ i, st: VRP.vanState(DS.inst, DS.sol, i, DS.t), sc: DS.disp.scheds[i] })).filter(x => x.st === 'running' && x.sc.stops.some(s => s.end > DS.t + 3)).map(x => x.i)")
        if out and breaks < 3:
            page.click('#lvPlay')
            page.select_option('#lvVan', str(out[0])); page.click('#lvBreak'); page.wait_for_function("!DS.busy"); page.wait_for_timeout(300)
            breaks += 1
            print('broke', out[0], page.evaluate("JSON.stringify(DS.events.filter(e => e.kind === 'breakdown').pop().helpers.map(h => [h.route, h.kind, h.nodes.length]))"), 'valid', page.evaluate("VRP.checkSolution(DS.inst, DS.sol).ok"))
            page.click('#lvPlay')
    kinds = page.evaluate("DS.events.filter(e => e.kind === 'breakdown').flatMap(e => e.helpers.map(h => h.kind))")
    print('rescue kinds', kinds)
    shot(page, 'r-live-cascade')
    page.wait_for_function("DS.ended", timeout=90000); page.wait_for_timeout(600)
    check('summary opened at end of day', page.is_visible('.modal.report'))
    txt = page.inner_text('.modal.report').lower()
    check('summary has costs, vans and breakdowns', all(w in txt for w in ['total cost of the day', 'running cost', 'each van', 'breakdowns', 'what happened during the day']))
    summ = page.evaluate("(() => { const R = daySummary(); return { delivered: R.delivered, n: R.n, km: +R.km.toFixed(2), total: Math.round(R.total), vans: R.vans.length, broken: R.vans.filter(v => v.broken).length, trip2: R.vans.filter(v => v.trip2).length, transfers: R.transfers }; })()")
    print('summary', json.dumps(summ))
    check('all parcels delivered despite breakdowns', summ['delivered'] == summ['n'], summ)
    check('checker ok at end', page.evaluate("VRP.checkSolution(DS.inst, DS.sol).ok"))
    shot(page, 'r-summary')
    b.close()
print(json.dumps(checks, indent=1)); print(json.dumps(errors, indent=1))
print('FAILED', len(errors)) if errors else print('ALL OK')
