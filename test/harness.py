"""Shared Playwright helpers: fake internet (streets, tiles, search) for SaffronRoute tests."""
import os, re, json, subprocess, urllib.parse
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + os.path.join(ROOT, 'dist', 'index.html')
TILE = {k: open(os.path.join(ROOT, 'test', 'assets', f'tile-{k}.png'), 'rb').read() for k in ('light', 'dark')}
HOME = {'latitude': 12.9719, 'longitude': 77.6412}
PLACES = [
    ('Indiranagar', 'Bengaluru, Karnataka, India', 12.9719, 77.6412),
    ('100 Feet Road', 'Indiranagar, Bengaluru, India', 12.9705, 77.6400),
    ('Koramangala', 'Bengaluru, Karnataka, India', 12.9352, 77.6245),
]
stats = {'overpass': 0, 'tiles': 0, 'photon': 0}

def overpass(route):
    stats['overpass'] += 1
    body = urllib.parse.unquote_plus(route.request.post_data or '')
    m = re.search(r'\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\)', body)
    out = subprocess.run(['node', os.path.join(ROOT, 'test', 'fake-osm-cli.js'), *m.groups()], capture_output=True, text=True).stdout
    route.fulfill(status=200, content_type='application/json', body=out, headers={'Access-Control-Allow-Origin': '*'})

def photon(route):
    stats['photon'] += 1
    q = urllib.parse.parse_qs(urllib.parse.urlparse(route.request.url).query).get('q', [''])[0].lower()
    feats = []
    for i, (name, where, lat, lng) in enumerate(PLACES):
        if q and (q.split(',')[0].strip()[:5] in name.lower() or 'road' in q or 'indiranagar' in q or 'bengaluru' in q):
            feats.append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [lng + i * 0.001, lat]}, 'properties': {'name': name, 'city': where.split(',')[0], 'country': 'India'}})
    route.fulfill(status=200, content_type='application/json', body=json.dumps({'features': feats}), headers={'Access-Control-Allow-Origin': '*'})

def tile(route):
    stats['tiles'] += 1
    route.fulfill(status=200, content_type='image/png', body=TILE['dark' if 'dark_all' in route.request.url else 'light'], headers={'Access-Control-Allow-Origin': '*'})

def online(ctx):
    ctx.route(re.compile(r'.*/api/interpreter.*'), overpass)
    ctx.route(re.compile(r'.*photon\.komoot\.io.*'), photon)
    ctx.route(re.compile(r'.*basemaps\.cartocdn\.com.*'), tile)
    ctx.route(re.compile(r'.*fonts\.(googleapis|gstatic)\.com.*'), lambda r: r.fulfill(status=200, content_type='text/css', body=''))

def offline(ctx):
    ctx.route(re.compile(r'^https?://.*'), lambda r: r.abort())

def watch(page, errors, tag):
    page.on('pageerror', lambda e: errors.append(f'[{tag}] pageerror: {e}'))
    page.on('console', lambda m: errors.append(f'[{tag}] console.{m.type}: {m.text}') if m.type == 'error' and 'net::ERR' not in m.text else None)

def map_point(page, frac_x, frac_y):
    box = page.locator('#mapwrap canvas').bounding_box()
    return box['x'] + box['width'] * frac_x, box['y'] + box['height'] * frac_y

def node_screen(page, node):
    """Screen position (page coords) of an instance node's pin tip."""
    box = page.locator('#mapwrap canvas').bounding_box()
    p = page.evaluate(f"(() => {{ const m = nodeMerc(S.map.provider().inst, {node}); const s = S.map.toScreen(m); return [s.x, s.y]; }})()")
    return box['x'] + p[0], box['y'] + p[1]
