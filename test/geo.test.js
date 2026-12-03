const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { fakeOverpass } = require('./fake-osm.js');

function loadGeo(fetchImpl) {
  const ctx = { console, performance, setTimeout, clearTimeout, Math, fetch: fetchImpl, navigator: { onLine: true }, encodeURIComponent, AbortController };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'geo.js'), 'utf8') + '\n;this.Geo = Geo;', ctx);
  return ctx.Geo;
}
const center = { lat: 12.9719, lng: 77.6412 };

test('projections round-trip', () => {
  const G = loadGeo();
  const m = G.merc(center.lat, center.lng), u = G.unmerc(m.x, m.y);
  assert.ok(Math.abs(u.lat - center.lat) < 1e-9 && Math.abs(u.lng - center.lng) < 1e-9);
  const k = G.toKm({ lat: 12.98, lng: 77.65 }, center), b = G.fromKm(k.x, k.y, center);
  assert.ok(Math.abs(b.lat - 12.98) < 1e-9 && Math.abs(b.lng - 77.65) < 1e-9);
  assert.ok(Math.abs(G.haversine(center, { lat: center.lat + 0.01, lng: center.lng }) - 1.112) < 0.01);
});

test('roads load, snap, route along streets, and fall back when every server fails', async () => {
  let calls = 0;
  const G = loadGeo(async (url, opts) => {
    calls++;
    if (calls === 1) return { ok: false, status: 504 };
    const bb = decodeURIComponent(opts.body).match(/\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\)/);
    const b = { s: +bb[1], w: +bb[2], n: +bb[3], e: +bb[4] };
    return { ok: true, json: async () => fakeOverpass(b, 3) };
  });
  const ok = await G.Roads.load(center, 'S');
  assert.equal(ok, true);
  assert.equal(calls, 2, 'second mirror used after the first failed');
  assert.equal(G.Roads.status, 'ready');
  const net = G.Roads.net;
  assert.ok(net.mainSize > 200 && net.mainSize < net.n, 'disconnected stub excluded');
  assert.ok(G.Roads.pois().length > 30);
  const p1 = G.Roads.snap({ lat: center.lat + 0.004, lng: center.lng - 0.005 });
  const p2 = G.Roads.snap({ lat: center.lat - 0.006, lng: center.lng + 0.007 });
  const pts = [{ uid: 'depot', ...G.Roads.snap(center) }, { uid: 'a', ...p1 }, { uid: 'b', ...p2 }];
  assert.equal(await G.Router.ensure(pts), true);
  const M = G.Router.matrix(['depot', 'a', 'b']);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    if (i === j) continue;
    const straight = G.haversine(pts[i], pts[j]);
    assert.ok(M[i * 3 + j] >= straight - 1e-6, 'road at least as long as straight line');
    assert.ok(M[i * 3 + j] < straight * 3, 'road not absurdly long');
    assert.equal(M[i * 3 + j], M[j * 3 + i]);
  }
  const leg = G.Router.leg('a', 'b'), back = G.Router.leg('b', 'a');
  assert.ok(leg.length >= 6, 'leg has bends');
  const ma = G.merc(p1.lat, p1.lng), mb = G.merc(p2.lat, p2.lng);
  assert.ok(Math.abs(leg[0] - ma.x) < 1e-9 && Math.abs(leg[leg.length - 1] - mb.y) < 1e-9);
  assert.ok(Math.abs(back[0] - mb.x) < 1e-9);
  // Moving a point invalidates only its pairs
  G.Router.setPoint('b', G.Roads.snap({ lat: center.lat + 0.006, lng: center.lng + 0.006 }));
  assert.equal(G.Router.km('a', 'b'), null);
  assert.ok(G.Router.km('depot', 'a') > 0);
  await G.Router.ensure([{ uid: 'depot', ...pts[0] }, { uid: 'a', ...p1 }, { uid: 'b', ...G.Router.pts.get('b') }]);
  assert.ok(G.Router.km('a', 'b') > 0);

  const G2 = loadGeo(async () => { throw new Error('blocked'); });
  const ok2 = await G2.Roads.load(center, 'S');
  assert.equal(ok2, false);
  assert.equal(G2.Roads.status, 'failed');
  assert.equal(G2.Router.matrix(['x', 'y']), null);
  const s = G2.Roads.snap({ lat: 1, lng: 2 });
  assert.equal(s.lat, 1);
});

test('large fake town builds quickly', async () => {
  const G = loadGeo(async (url, opts) => {
    const bb = decodeURIComponent(opts.body).match(/\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\)/);
    return { ok: true, json: async () => fakeOverpass({ s: +bb[1], w: +bb[2], n: +bb[3], e: +bb[4] }, 5) };
  });
  const t0 = Date.now();
  await G.Roads.load(center, 'L');
  const tLoad = Date.now() - t0;
  const pts = [];
  for (let i = 0; i < 61; i++) pts.push(Object.assign({ uid: 'p' + String(i).padStart(3, '0') }, G.Roads.snap({ lat: center.lat + (Math.sin(i) * 0.03), lng: center.lng + Math.cos(i * 1.7) * 0.03 })));
  const t1 = Date.now();
  await G.Router.ensure(pts);
  const tRoute = Date.now() - t1;
  assert.ok(G.Router.matrix(pts.map(p => p.uid)));
  console.log(`nodes ${G.Roads.net.n}, load ${tLoad} ms, 61-point matrix ${tRoute} ms`);
  assert.ok(tRoute < 15000);
});
