"""The packaged local server: app served at http://localhost, Google key referrer, plan + breakdown work over http."""
import os, sys, re, json, subprocess, time
sys.path.insert(0, os.path.dirname(__file__))
from harness import *
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STUB = """window.google = { maps: { ColorScheme: {DARK:'DARK',LIGHT:'LIGHT'}, Map: function(div, o){ div.textContent='STUB'; this.moveCamera = c => {}; } } }; setTimeout(() => window.__gmReady(), 20);"""
fails = []
def check(n, c, i=''):
    print(('PASS ' if c else 'FAIL ') + n + (' ' + str(i) if not c else ''))
    if not c: fails.append(n)
srv = subprocess.Popen(['node', os.path.join(ROOT, 'local', 'serve.js'), '8080'], env=dict(os.environ, NO_OPEN='1'), stdout=subprocess.PIPE, text=True)
line = srv.stdout.readline(); print(line.strip())
url = re.search(r'(http://localhost:\d+/)', line).group(1)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 1440, 'height': 900}, geolocation=HOME, permissions=['geolocation'])
        online(ctx)
        seen = {}
        def g(route):
            seen['url'] = route.request.url; seen['referer'] = route.request.headers.get('referer', '')
            route.fulfill(status=200, content_type='application/javascript', body=STUB)
        ctx.route(re.compile(r'.*maps\.googleapis\.com/maps/api/js.*'), g)
        page = ctx.new_page(); errs = []; watch(page, errs, 'local')
        page.goto(url); page.wait_for_timeout(600)
        check('served over http://localhost', page.evaluate("location.origin").startswith('http://localhost'))
        page.click('#wcLoc'); page.wait_for_function("Geo.Roads.status === 'ready'", timeout=20000)
        page.click('#arSamples'); page.wait_for_timeout(800)
        # Google key from Settings
        page.click('#setBtn'); page.wait_for_timeout(300)
        page.fill('#stGkey', 'AIzaTEST-local-key'); page.click('#stGuse'); page.wait_for_timeout(1500)
        check('google script asked with the key', 'key=AIzaTEST-local-key' in seen.get('url', ''), seen)
        check('request comes from localhost (for key restrictions)', seen.get('referer', '').startswith('http://localhost'), seen)
        check('google layer ready', page.evaluate("GMaps.ready()"))
        page.keyboard.press('Escape'); page.evaluate("document.querySelectorAll('.modal-back').forEach(m => m.remove())")
        page.click('#arNext'); page.wait_for_timeout(400)
        page.click('#plQuality button[data-v="best"]'); page.click('#plGo')
        page.wait_for_function("PL.phase === 'done'", timeout=60000)
        check('best plan made over http (worker ok)', page.evaluate("PL.checked.ok && S.plan.algo === 'best'"))
        page.click('#nav [data-page="live"]'); page.wait_for_timeout(400)
        page.evaluate("DS.speed = 60"); page.click('#lvPlay')
        page.wait_for_function("DS.sol.routes.some((r, i) => VRP.vanState(DS.inst, DS.sol, i, DS.t) === 'running' && DS.disp.scheds[i].stops.some(s => s.end > DS.t + 5))", timeout=60000)
        page.click('#lvPlay')
        ri = page.evaluate("DS.sol.routes.findIndex((r, i) => VRP.vanState(DS.inst, DS.sol, i, DS.t) === 'running' && DS.disp.scheds[i].stops.some(s => s.end > DS.t + 5))")
        page.select_option('#lvVan', str(ri)); page.click('#lvBreak'); page.wait_for_function("!DS.busy"); page.wait_for_timeout(300)
        check('breakdown rescued over http', page.evaluate("DS.events.some(e => e.kind === 'breakdown' && e.helpers.length) && VRP.checkSolution(DS.inst, DS.sol).ok"))
        page.screenshot(path=os.path.join(sys.argv[1] if len(sys.argv) > 1 else '/tmp', 'local-live.png'))
        check('no page errors', not errs, errs)
        b.close()
finally:
    srv.terminate()
print('FAILED', len(fails) if fails else 0)
