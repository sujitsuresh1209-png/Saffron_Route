"""Several warehouses: add one on the map, own vans, nearest-warehouse customers, plan, simulate all
or one warehouse, cross-warehouse rescue after a breakdown inside another warehouse's zone, summary."""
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
    page = ctx.new_page(); watch(page, errors, 'wh')
    page.goto(URL); page.wait_for_timeout(600)
    page.click('#wcLoc'); page.wait_for_function("Geo.Roads.status === 'ready'", timeout=20000); page.wait_for_timeout(400)
    page.click('#arSamples'); page.wait_for_timeout(700); page.click('#arSamples'); page.wait_for_timeout(700)
    # add a second warehouse by clicking the map, far from the first one
    page.click('#arAddWh'); page.wait_for_timeout(200)
    spot = page.evaluate("""(() => { const d = S.area.depot, cs = S.area.customers.filter(c => c.lat != null);
      let best = null, bd = -1; for (const c of cs) { const k = Geo.haversine(d, c); if (k > bd) { bd = k; best = c; } }
      const m = Geo.merc(best.lat, best.lng), s = S.map.toScreen(m); return [s.x, s.y, bd]; })()""")
    box = page.locator('#mapwrap canvas').bounding_box()
    page.mouse.click(box['x'] + spot[0] + 25, box['y'] + spot[1] + 25); page.wait_for_timeout(600)
    hubs = page.evaluate("S.area.hubs")
    check('second warehouse added on the map', hubs and len(hubs) == 1, hubs)
    page.evaluate("S.area.hubs[0].vans.count = 3; S.area.vans.count = 3; commit()"); page.wait_for_timeout(1500)
    shot(page, 'w1-area-two-warehouses')
    groups = page.evaluate("S.inst.customers.filter(c => !c.isDepot).map(c => c.grp)")
    check('customers split between warehouses (nearest)', 0 in groups and 1 in groups, groups)
    check('instance has 6 vans with their own warehouses', page.evaluate("S.inst.K === 6 && S.inst.vans.filter(v => v.grp === 1).every(v => v.home === S.inst.customers.findIndex(c => c.isDepot) + 1)"))
    check('warehouse names in the list', page.evaluate("document.querySelectorAll('#arWhList .whb').length") == 2)
    # pick a warehouse for one customer by hand
    cid = page.evaluate("S.area.customers.find(c => S.inst.customers.find(x => x.uid === c.uid).grp === 0).uid")
    page.evaluate(f"Area.select('{cid}', true)"); page.wait_for_timeout(300)
    page.select_option(f'[data-cid="{cid}"] select[name="cwh"]', hubs[0]['uid']); page.wait_for_timeout(500)
    check('customer moved to the chosen warehouse', page.evaluate(f"S.inst.customers.find(x => x.uid === '{cid}').grp") == 1)
    # and give warehouse 1 a customer right next to warehouse 2, so one of its vans drives into warehouse 2's zone
    near = page.evaluate("""(() => { const hub = S.area.hubs[0]; let best = null, bd = 1e9;
      for (const c of S.area.customers) { if (c.lat == null) continue; const d = Geo.haversine(hub, c); if (d < bd && d > 0.05) { bd = d; best = c; } }
      best.wh = 'depot'; best.anytime = true; commit(); return [best.uid, bd]; })()""")
    page.wait_for_timeout(600)
    # plan
    page.click('#arNext'); page.wait_for_timeout(400)
    page.click('#plQuality button[data-v="best"]'); page.click('#plGo')
    page.wait_for_function("PL.phase === 'done'", timeout=90000); page.wait_for_timeout(400)
    shot(page, 'w2-plan')
    plan = page.evaluate("""(() => { const sol = currentSol(); return { ok: PL.checked.ok, own: sol.routes.every(r => r.seq.every(n => (S.inst.customers[n-1].grp || 0) === r.grp)),
      homes: sol.routes.map(r => r.home), used: sol.routes.map(r => r.seq.length) }; })()""")
    check('plan valid and every van serves its own warehouse', plan['ok'] and plan['own'], plan)
    page.click('#plSee'); page.wait_for_timeout(400)
    check('van names show the warehouse', page.evaluate("document.querySelector('.van .vt b').textContent").find('·') > 0)
    shot(page, 'w3-routes')
    # live day: all warehouses
    page.click('#nav [data-page="live"]'); page.wait_for_timeout(500)
    check('simulate selector shown', page.is_visible('#lvWhField'))
    shot(page, 'w4-live')
    page.evaluate("DS.speed = 40"); page.click('#lvPlay')
    # break a van of warehouse 1 when it is inside the hub's zone (or nearest to the hub)
    page.evaluate("S.settings.helpKm = 5")
    page.evaluate("S.settings.helpKm = 3")
    cond = """(() => { const hub = S.area.hubs[0], dep = S.area.depot;
      return DS.sol.routes.findIndex((r, i) => { if (r.grp !== 0 || VRP.vanState(DS.inst, DS.sol, i, DS.t) !== 'running' || !DS.disp.scheds[i].stops.some(s => s.end > DS.t + 5)) return false;
        const v = DS.vans.find(x => x.ri === i); if (!v) return false; const ll = Geo.unmerc(v.m.x, v.m.y);
        return Geo.haversine(ll, hub) <= helpKm() && Geo.haversine(ll, hub) < Geo.haversine(ll, dep); }); })()"""
    page.wait_for_function(cond + ' >= 0', timeout=120000)
    page.click('#lvPlay')
    ri = page.evaluate(cond)
    page.select_option('#lvVan', str(ri)); page.click('#lvBreak'); page.wait_for_function("!DS.busy"); page.wait_for_timeout(400)
    ev = page.evaluate("DS.events.filter(e => e.kind === 'breakdown').pop()")
    print('breakdown', json.dumps({k: ev[k] for k in ('grp', 'parcels', 'lost')}), json.dumps(ev['helpers']))
    hp = page.evaluate("DS.lastHelp")
    check('breakdown inside the other warehouse zone is handled by that warehouse', hp['inZone'] and ev['helpers'] and all(h['grp'] == 1 for h in ev['helpers']), (hp, ev['helpers']))
    check('the rescuing van returns to its own warehouse', all(page.evaluate(f"DS.sol.routes[{h['route']}].home === (DS.sol.routes[{h['route']}].grp === 0 ? 0 : S.inst.customers.findIndex(c => c.isDepot) + 1)") for h in ev['helpers']))
    check('plan valid after rescue', page.evaluate("VRP.checkSolution(DS.inst, DS.sol).ok"))
    shot(page, 'w5-live-rescue')
    page.evaluate("DS.speed = 240"); page.click('#lvPlay')
    page.wait_for_function("DS.ended", timeout=120000); page.wait_for_timeout(600)
    txt = page.inner_text('.modal.report').lower()
    check('summary per warehouse with advice', 'each warehouse' in txt and ('most room to improve' in txt or 'all warehouses ran well' in txt), txt[:300])
    shot(page, 'w6-summary')
    page.keyboard.press('Escape'); page.evaluate("document.querySelectorAll('.modal-back').forEach(m => m.remove())")
    # simulate only the second warehouse
    page.click('#lvWh button[data-v="1"]'); page.wait_for_timeout(500)
    only = page.evaluate("({ off: DS.sol.routes.filter(r => r.grp === 0).every(r => r.off && !r.seq.length), on: DS.sol.routes.filter(r => r.grp === 1).some(r => r.seq.length), n: DS.sum.n, cust: S.inst.customers.filter(c => !c.isDepot && c.grp === 1).length })")
    check('only the chosen warehouse is simulated', only['off'] and only['on'] and only['n'] == only['cust'], only)
    page.evaluate("DS.speed = 240"); page.click('#lvPlay')
    page.wait_for_function("DS.ended", timeout=120000); page.wait_for_timeout(600)
    summ = page.evaluate("(() => { const R = daySummary(); return { delivered: R.delivered, n: R.n, whs: R.whs.list.filter(o => o.simulated).map(o => o.name) }; })()")
    check('single-warehouse day delivers its parcels', summ['delivered'] == summ['n'] and len(summ['whs']) == 1, summ)
    shot(page, 'w7-one-warehouse-summary')
    b.close()
print(json.dumps(checks, indent=1)); print(json.dumps(errors, indent=1))
print('FAILED', len(errors)) if errors else print('ALL OK')
