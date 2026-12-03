"""Google map layer test with a stand-in for Google's script (no real Google access needed)."""
import re, sys
from playwright.sync_api import sync_playwright
from harness import *

STUB_OK = """
window.__moves = [];
window.google = { maps: { ColorScheme: {DARK:'DARK',LIGHT:'LIGHT'}, Map: function(div, o){ window.__opts = o; div.textContent='STUB'; this.moveCamera = c => window.__moves.push(c); } } };
setTimeout(() => window.__gmReady(), 20);
"""
STUB_BAD = "setTimeout(() => { window.gm_authFailure && window.gm_authFailure(); }, 20);"
fails = []
def check(n, c, i=''):
    print(('PASS ' if c else 'FAIL ') + n + (' ' + str(i) if i and not c else ''))
    if not c: fails.append(n)

with sync_playwright() as p:
    b = p.chromium.launch()
    for mode in ('ok', 'bad'):
        ctx = b.new_context(viewport={'width': 1280, 'height': 800}, geolocation=HOME, permissions=['geolocation'])
        online(ctx)
        ctx.route(re.compile(r'.*maps\.googleapis\.com/maps/api/js.*'), (lambda body: lambda r, *a: r.fulfill(status=200, content_type='application/javascript', body=body))(STUB_OK if mode == 'ok' else STUB_BAD))
        pg = ctx.new_page(); errs = []; watch(pg, errs, mode)
        pg.goto(URL); pg.wait_for_selector('#welcome:not([hidden])')
        pg.get_by_text('Try the example').first.click(); pg.wait_for_selector('#mapwrap canvas')
        pg.wait_for_timeout(800)
        pg.click('#setBtn'); pg.fill('#stGkey', 'DEMO-KEY-123'); pg.click('#stGuse'); pg.wait_for_timeout(600)
        pg.mouse.click(5, 5)
        if mode == 'ok':
            check('google ready', pg.evaluate('GMaps.ready()'))
            check('key stored', pg.evaluate("store.get('gkey','')") == 'DEMO-KEY-123')
            pg.wait_for_timeout(300)
            check('camera synced', pg.evaluate('window.__moves.length') > 0)
            mv = pg.evaluate('window.__moves.at(-1)')
            c = pg.evaluate('(() => { const u = Geo.unmerc(S.map.view.cx, S.map.view.cy); return [u.lat, u.lng, S.map.view.zoom]; })()')
            check('camera = app view', abs(mv['center']['lat'] - c[0]) < 1e-6 and abs(mv['zoom'] - c[2]) < 1e-9, (mv, c))
            check('attribution says Google', 'Google' in pg.inner_text('#mapAttr'))
            pg.mouse.move(700, 450); pg.mouse.wheel(0, -300); pg.wait_for_timeout(300)
            check('zoom moves camera', pg.evaluate('window.__moves.at(-1).zoom') != mv['zoom'])
            pg.click('#themeBtn'); pg.wait_for_timeout(400)
            check('dark scheme', pg.evaluate('window.__opts.colorScheme') == 'DARK')
            pg.screenshot(path='/tmp/gm-ok.png')
        else:
            check('rejected key falls back', not pg.evaluate('GMaps.ready()') and pg.evaluate("GMaps.status") == 'failed')
            check('osm attribution back', 'OpenStreetMap' in pg.inner_text('#mapAttr') and 'Google' not in pg.inner_text('#mapAttr'))
        check('no page errors ' + mode, not errs, errs)
        ctx.close()
    b.close()
sys.exit(1 if fails else 0)
