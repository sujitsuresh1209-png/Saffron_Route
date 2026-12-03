/* ===================== Geo: location, roads, routing, places =====================
   Street data comes from OpenStreetMap (Overpass API). Routes are computed locally on
   that road network with Dijkstra, so every leg follows real streets and the map can
   animate thousands of plan changes without asking a server each time. */
const Geo = (() => {
  const RAD = Math.PI / 180;
  const EARTH_KM = 6371.0088;

  function haversine(a, b) {
    const dLat = (b.lat - a.lat) * RAD, dLng = (b.lng - a.lng) * RAD;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(s)));
  }
  // Local flat km coordinates around an origin (good to well under 1% inside a city).
  function toKm(p, o) {
    return { x: (p.lng - o.lng) * RAD * EARTH_KM * Math.cos(o.lat * RAD), y: (p.lat - o.lat) * RAD * EARTH_KM };
  }
  function fromKm(x, y, o) {
    return { lat: o.lat + y / (RAD * EARTH_KM), lng: o.lng + x / (RAD * EARTH_KM * Math.cos(o.lat * RAD)) };
  }
  // Web Mercator "world" coordinates at zoom 0 (0..256 across the world).
  function merc(lat, lng) {
    const s = Math.sin(Math.max(-85.0511, Math.min(85.0511, lat)) * RAD);
    return { x: (lng + 180) / 360 * 256, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 };
  }
  function unmerc(x, y) {
    const n = Math.PI - 2 * Math.PI * y / 256;
    return { lat: Math.atan(Math.sinh(n)) / RAD, lng: x / 256 * 360 - 180 };
  }

  /* ---------- Network helpers ---------- */
  const OVERPASS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter'
  ];
  async function fetchTimeout(url, opts, ms) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => ctl && ctl.abort(), ms);
    try {
      return await fetch(url, Object.assign({}, opts, ctl ? { signal: ctl.signal } : {}));
    } finally { clearTimeout(timer); }
  }

  /* ---------- Tiny IndexedDB cache (streets survive reloads and work offline) ---------- */
  const Cache = {
    db: null,
    open() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise(res => {
        try {
          const rq = indexedDB.open('saffronroute', 1);
          rq.onupgradeneeded = () => { try { rq.result.createObjectStore('roads'); } catch (e) { /* exists */ } };
          rq.onsuccess = () => { this.db = rq.result; res(this.db); };
          rq.onerror = () => res(null);
        } catch (e) { res(null); }
      });
    },
    async get(key) {
      const db = await this.open(); if (!db) return null;
      return new Promise(res => {
        try {
          const rq = db.transaction('roads').objectStore('roads').get(key);
          rq.onsuccess = () => res(rq.result || null); rq.onerror = () => res(null);
        } catch (e) { res(null); }
      });
    },
    async put(key, val) {
      const db = await this.open(); if (!db) return;
      try { db.transaction('roads', 'readwrite').objectStore('roads').put(val, key); } catch (e) { /* quota */ }
    }
  };

  /* ---------- Road network ---------- */
  const SIZES = {
    S: { km: 1.5, label: 'Neighbourhood', note: 'about 1.5 km around the warehouse' },
    M: { km: 3, label: 'Town', note: 'about 3 km around the warehouse' },
    L: { km: 5, label: 'City', note: 'about 5 km, main roads only' }
  };
  function roadQuery(b, size) {
    const types = size === 'L'
      ? 'motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified'
      : 'motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|road';
    const bb = `${b.s.toFixed(6)},${b.w.toFixed(6)},${b.n.toFixed(6)},${b.e.toFixed(6)}`;
    return `[out:json][timeout:60];
way["highway"~"^(${types})$"]["access"!~"^(private|no)$"]["area"!="yes"](${bb})->.r;
.r out body qt;
.r >; out skel qt;
(
  node["name"]["shop"](${bb});
  node["name"]["amenity"~"^(restaurant|cafe|fast_food|pharmacy|hospital|clinic|doctors|dentist|school|college|university|kindergarten|bank|post_office|marketplace|library|ice_cream|community_centre)$"](${bb});
  node["name"]["office"](${bb});
  node["name"]["healthcare"](${bb});
);
out body qt 800;`;
  }
  function iconFor(tags) {
    const a = tags.amenity || '', h = tags.healthcare || '';
    if (/^(hospital|clinic|doctors|dentist|pharmacy)$/.test(a) || h) return 'health';
    if (/^(school|college|university|kindergarten|library)$/.test(a)) return 'school';
    if (/^(restaurant|cafe|fast_food|ice_cream)$/.test(a)) return 'food';
    if (tags.office || /^(bank|post_office|community_centre)$/.test(a)) return 'office';
    return 'shop';
  }

  // Build a compact undirected graph from Overpass JSON. Long segments are split so a
  // dropped pin never snaps more than ~30 m away from where it was placed.
  function buildNet(json) {
    const els = json.elements || [];
    const coords = new Map();
    const pois = [];
    for (const e of els) {
      if (e.type !== 'node') continue;
      coords.set(e.id, [e.lat, e.lon]);
      if (e.tags && e.tags.name) pois.push({ name: e.tags.name, lat: e.lat, lng: e.lon, icon: iconFor(e.tags) });
    }
    const idx = new Map();
    const lat = [], lng = [], ea = [], eb = [], ew = [];
    const nodeOf = id => {
      let i = idx.get(id);
      if (i === undefined) { const c = coords.get(id); if (!c) return -1; i = lat.length; lat.push(c[0]); lng.push(c[1]); idx.set(id, i); }
      return i;
    };
    for (const e of els) {
      if (e.type !== 'way' || !e.nodes) continue;
      let prev = -1;
      for (const id of e.nodes) {
        const cur = nodeOf(id);
        if (cur < 0) { prev = -1; continue; }
        if (prev >= 0 && prev !== cur) {
          const A = { lat: lat[prev], lng: lng[prev] }, B = { lat: lat[cur], lng: lng[cur] };
          const d = haversine(A, B);
          const parts = Math.max(1, Math.ceil(d / 0.05));
          let p = prev;
          for (let k = 1; k <= parts; k++) {
            let q = cur;
            if (k < parts) { q = lat.length; lat.push(A.lat + (B.lat - A.lat) * k / parts); lng.push(A.lng + (B.lng - A.lng) * k / parts); }
            ea.push(p); eb.push(q); ew.push(d / parts);
            p = q;
          }
        }
        prev = cur;
      }
    }
    return compact({ lat, lng, ea, eb, ew, pois });
  }
  function compact(r) {
    const n = r.lat.length, m = r.ea.length;
    const deg = new Int32Array(n + 1);
    for (let k = 0; k < m; k++) { deg[r.ea[k] + 1]++; deg[r.eb[k] + 1]++; }
    for (let i = 0; i < n; i++) deg[i + 1] += deg[i];
    const off = Int32Array.from(deg), fill = Int32Array.from(deg.subarray(0, n));
    const to = new Int32Array(2 * m), w = new Float64Array(2 * m);
    for (let k = 0; k < m; k++) {
      const a = r.ea[k], b = r.eb[k];
      to[fill[a]] = b; w[fill[a]++] = r.ew[k];
      to[fill[b]] = a; w[fill[b]++] = r.ew[k];
    }
    return new RoadNet({ lat: Float64Array.from(r.lat), lng: Float64Array.from(r.lng), off, to, w, pois: r.pois });
  }

  class RoadNet {
    constructor(d) {
      Object.assign(this, d);
      this.n = this.lat.length;
      this.markLargest();
      this.index();
      this.heap = null;
    }
    // Keep the largest connected piece so every snapped point can reach every other.
    markLargest() {
      const n = this.n, comp = new Int32Array(n).fill(-1), q = new Int32Array(n);
      let best = -1, bestSize = 0, c = 0;
      for (let s = 0; s < n; s++) {
        if (comp[s] >= 0 || this.off[s] === this.off[s + 1]) continue;
        let h = 0, t = 0; q[t++] = s; comp[s] = c;
        while (h < t) { const u = q[h++]; for (let k = this.off[u]; k < this.off[u + 1]; k++) { const v = this.to[k]; if (comp[v] < 0) { comp[v] = c; q[t++] = v; } } }
        if (t > bestSize) { bestSize = t; best = c; }
        c++;
      }
      this.main = new Uint8Array(n);
      for (let i = 0; i < n; i++) if (comp[i] === best) this.main[i] = 1;
      this.mainSize = bestSize;
    }
    index() {
      this.cell = 0.0015;
      this.grid = new Map();
      for (let i = 0; i < this.n; i++) {
        if (!this.main[i]) continue;
        const k = Math.floor(this.lat[i] / this.cell) * 1e6 + Math.floor(this.lng[i] / this.cell);
        let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(i);
      }
    }
    nearest(lat, lng) {
      const cy = Math.floor(lat / this.cell), cx = Math.floor(lng / this.cell);
      const kx = Math.cos(lat * RAD);
      let best = -1, bd = Infinity;
      for (let r = 0; r <= 12; r++) {
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const a = this.grid.get((cy + dy) * 1e6 + (cx + dx)); if (!a) continue;
          for (const i of a) {
            const ex = (this.lng[i] - lng) * kx, ey = this.lat[i] - lat, d = ex * ex + ey * ey;
            if (d < bd) { bd = d; best = i; }
          }
        }
        if (best >= 0 && r >= 1) break;
      }
      if (best < 0) for (let i = 0; i < this.n; i++) {
        if (!this.main[i]) continue;
        const ex = (this.lng[i] - lng) * kx, ey = this.lat[i] - lat, d = ex * ex + ey * ey;
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    }
    dijkstra(src) {
      const n = this.n, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1);
      const cap = this.to.length + 8;
      if (!this.heap || this.heap.k.length < cap) this.heap = { k: new Float64Array(cap), v: new Int32Array(cap) };
      const hk = this.heap.k, hv = this.heap.v;
      let size = 0;
      const push = (key, val) => {
        let i = size++;
        while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= key) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; }
        hk[i] = key; hv[i] = val;
      };
      const pop = () => {
        const top = hv[0], key = hk[--size], val = hv[size];
        let i = 0;
        for (;;) {
          let c = 2 * i + 1; if (c >= size) break;
          if (c + 1 < size && hk[c + 1] < hk[c]) c++;
          if (hk[c] >= key) break;
          hk[i] = hk[c]; hv[i] = hv[c]; i = c;
        }
        hk[i] = key; hv[i] = val;
        return top;
      };
      dist[src] = 0; push(0, src);
      while (size) {
        const d0 = hk[0], u = pop();
        if (d0 > dist[u]) continue;
        for (let k = this.off[u]; k < this.off[u + 1]; k++) {
          const v = this.to[k], nd = d0 + this.w[k];
          if (nd < dist[v]) { dist[v] = nd; prev[v] = u; push(nd, v); }
        }
      }
      return { dist, prev };
    }
    pathTo(tree, target) {
      const out = [];
      for (let v = target; v >= 0; v = tree.prev[v]) out.push(v);
      return out.reverse();
    }
    toStore() { return { lat: this.lat, lng: this.lng, off: this.off, to: this.to, w: this.w, pois: this.pois }; }
  }

  // Douglas-Peucker on a flat [x0,y0,x1,y1,...] array.
  function simplify(pts, tol) {
    const n = pts.length / 2;
    if (n <= 2) return pts;
    const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
    const stack = [[0, n - 1]];
    const t2 = tol * tol;
    while (stack.length) {
      const [a, b] = stack.pop();
      const ax = pts[2 * a], ay = pts[2 * a + 1], bx = pts[2 * b], by = pts[2 * b + 1];
      const vx = bx - ax, vy = by - ay, L = vx * vx + vy * vy || 1e-30;
      let best = -1, bd = t2;
      for (let i = a + 1; i < b; i++) {
        const px = pts[2 * i] - ax, py = pts[2 * i + 1] - ay;
        const f = Math.max(0, Math.min(1, (px * vx + py * vy) / L));
        const dx = px - f * vx, dy = py - f * vy, d = dx * dx + dy * dy;
        if (d > bd) { bd = d; best = i; }
      }
      if (best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
    }
    const out = [];
    for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[2 * i], pts[2 * i + 1]);
    return out;
  }

  /* ---------- Roads service ---------- */
  const Roads = {
    status: 'none',   // none | loading | ready | failed
    net: null, center: null, size: 'M', bbox: null, error: '', source: '',
    listeners: [],
    on(f) { this.listeners.push(f); },
    emit() { this.listeners.forEach(f => { try { f(this.status); } catch (e) { console.error(e); } }); },
    radiusKm() { return SIZES[this.size].km; },
    covers(p) {
      if (!this.center || this.status !== 'ready') return false;
      return haversine(this.center, p) <= this.radiusKm() * 1.02;
    },
    bboxFor(c, km) {
      const m = km * 1.15;
      const dLat = m / (RAD * EARTH_KM), dLng = m / (RAD * EARTH_KM * Math.cos(c.lat * RAD));
      return { s: c.lat - dLat, n: c.lat + dLat, w: c.lng - dLng, e: c.lng + dLng };
    },
    async load(center, size, onStep) {
      const job = ++this.job || (this.job = 1);
      this.size = size || this.size;
      this.center = { lat: center.lat, lng: center.lng };
      this.bbox = this.bboxFor(this.center, this.radiusKm());
      this.status = 'loading'; this.error = ''; this.emit();
      const key = `v1:${this.size}:${center.lat.toFixed(3)},${center.lng.toFixed(3)}`;
      try {
        const cached = await Cache.get(key);
        if (job !== this.job) return false;
        if (cached && cached.lat) {
          onStep && onStep('Opening saved streets…');
          this.net = new RoadNet(cached); this.source = 'saved';
        } else {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('offline');
          onStep && onStep('Downloading streets from OpenStreetMap…');
          const q = roadQuery(this.bbox, this.size);
          let json = null, lastErr = null;
          for (const url of OVERPASS) {
            try {
              const r = await fetchTimeout(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, 70000);
              if (!r.ok) throw new Error('HTTP ' + r.status);
              json = await r.json();
              break;
            } catch (e) { lastErr = e; if (job !== this.job) return false; }
          }
          if (!json) throw lastErr || new Error('no data');
          if (job !== this.job) return false;
          onStep && onStep('Connecting the streets…');
          await new Promise(r => setTimeout(r, 0));
          this.net = buildNet(json); this.source = 'live';
          if (this.net.mainSize < 20) throw new Error('too few streets');
          Cache.put(key, this.net.toStore());
        }
        if (job !== this.job) return false;
        this.status = 'ready';
        Router.reset();
        this.emit();
        return true;
      } catch (e) {
        if (job !== this.job) return false;
        this.net = null; this.status = 'failed';
        this.error = String(e && e.message || e);
        Router.reset();
        this.emit();
        return false;
      }
    },
    useSimple(center, size) {
      this.job = (this.job || 0) + 1;
      this.size = size || this.size;
      this.center = { lat: center.lat, lng: center.lng };
      this.net = null; this.status = 'failed'; this.error = 'simple';
      Router.reset(); this.emit();
    },
    snap(p) {
      if (this.status !== 'ready' || !this.net) return { lat: p.lat, lng: p.lng };
      const i = this.net.nearest(p.lat, p.lng);
      return i < 0 ? { lat: p.lat, lng: p.lng } : { lat: this.net.lat[i], lng: this.net.lng[i] };
    },
    pois() { return this.net ? this.net.pois : []; },
    randomNode(rng, within) {
      const net = this.net;
      for (let k = 0; k < 400; k++) {
        const i = (rng() * net.n) | 0;
        if (!net.main[i]) continue;
        const p = { lat: net.lat[i], lng: net.lng[i] };
        if (!within || haversine(within.c, p) <= within.km) return p;
      }
      return null;
    }
  };

  /* ---------- Router: road distances and leg shapes between named points ---------- */
  const Router = {
    pts: new Map(),     // uid -> {lat, lng, node}
    dist: new Map(),    // "a|b" (a<b) -> km
    path: new Map(),    // "a|b" -> flat merc coords from a to b
    rev: new Map(),
    reset() { this.pts.clear(); this.dist.clear(); this.path.clear(); this.rev.clear(); },
    key(a, b) { return a < b ? a + '|' + b : b + '|' + a; },
    active() { return Roads.status === 'ready' && !!Roads.net; },
    setPoint(uid, p) {
      if (!this.active()) return;
      const node = Roads.net.nearest(p.lat, p.lng);
      const old = this.pts.get(uid);
      if (old && old.node === node) return;
      this.pts.set(uid, { lat: p.lat, lng: p.lng, node });
      this.drop(uid);
    },
    removePoint(uid) { this.pts.delete(uid); this.drop(uid); },
    drop(uid) {
      for (const m of [this.dist, this.path, this.rev]) for (const k of Array.from(m.keys())) {
        const [a, b] = k.split('|'); if (a === uid || b === uid) m.delete(k);
      }
    },
    // Fewest sources whose trees cover every missing pair (greedy): a single new
    // point costs one search, not one per existing point.
    missing(uids) {
      const miss = new Map();
      for (let i = 0; i < uids.length; i++) for (let j = i + 1; j < uids.length; j++) {
        if (this.dist.has(this.key(uids[i], uids[j]))) continue;
        for (const [a, b] of [[uids[i], uids[j]], [uids[j], uids[i]]]) { let s = miss.get(a); if (!s) miss.set(a, s = new Set()); s.add(b); }
      }
      const out = [];
      while (miss.size) {
        let best = null, bn = -1;
        for (const [u, s] of miss) if (s.size > bn) { bn = s.size; best = u; }
        out.push(best);
        for (const v of miss.get(best)) { const s = miss.get(v); if (s) { s.delete(best); if (!s.size) miss.delete(v); } }
        miss.delete(best);
      }
      return out;
    },
    // Compute every missing pair among `points` ([{uid, lat, lng}]). Yields to keep the page smooth.
    async ensure(points, onProgress) {
      if (!this.active()) return false;
      for (const p of points) this.setPoint(p.uid, p);
      const uids = points.map(p => p.uid);
      const todo = this.missing(uids);
      const net = Roads.net;
      let done = 0, t0 = performance.now();
      for (const src of todo) {
        const sp = this.pts.get(src);
        const tree = net.dijkstra(sp.node);
        const ax = [];
        for (const dst of uids) {
          if (dst === src) continue;
          const k = this.key(src, dst);
          if (this.dist.has(k)) continue;
          const dp = this.pts.get(dst);
          this.dist.set(k, tree.dist[dp.node]);
          const nodes = net.pathTo(tree, dp.node);
          const flat = [];
          for (const v of nodes) { const m = merc(net.lat[v], net.lng[v]); flat.push(m.x, m.y); }
          const simp = simplify(flat, 1.2e-6);
          // stored oriented from the smaller uid to the larger one
          this.path.set(k, src < dst ? simp : reverseFlat(simp));
          ax.push(dst);
        }
        done++;
        if (performance.now() - t0 > 40) {
          onProgress && onProgress(done / todo.length);
          await new Promise(r => setTimeout(r, 0));
          t0 = performance.now();
        }
      }
      onProgress && onProgress(1);
      return true;
    },
    km(a, b) {
      if (a === b) return 0;
      const v = this.dist.get(this.key(a, b));
      return v === undefined ? null : v;
    },
    matrix(uids) {
      if (!this.active()) return null;
      const N = uids.length, M = new Float64Array(N * N);
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        const d = this.km(uids[i], uids[j]);
        if (d == null || !isFinite(d)) return null;
        M[i * N + j] = d; M[j * N + i] = d;
      }
      return M;
    },
    // Leg shape from a to b in merc coords, or null (then a straight line is drawn).
    leg(a, b) {
      if (a === b) return null;
      const k = this.key(a, b);
      const p = this.path.get(k);
      if (!p) return null;
      if (a < b) return p;
      let r = this.rev.get(k);
      if (!r) { r = reverseFlat(p); this.rev.set(k, r); }
      return r;
    }
  };
  function reverseFlat(p) {
    const out = new Array(p.length);
    for (let i = 0, n = p.length / 2; i < n; i++) { out[2 * i] = p[2 * (n - 1 - i)]; out[2 * i + 1] = p[2 * (n - 1 - i) + 1]; }
    return out;
  }

  /* ---------- Place search (Photon, OpenStreetMap data) ---------- */
  const Places = {
    async search(q, near) {
      let url = 'https://photon.komoot.io/api/?limit=6&lang=en&q=' + encodeURIComponent(q);
      if (near) url += `&lat=${near.lat.toFixed(5)}&lon=${near.lng.toFixed(5)}`;
      const r = await fetchTimeout(url, {}, 12000);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      return (j.features || []).map(f => {
        const p = f.properties || {};
        const where = [p.street && p.housenumber ? p.housenumber + ' ' + p.street : p.street, p.district || p.locality, p.city || p.county, p.state, p.country]
          .filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 3).join(', ');
        return { name: p.name || p.street || where.split(',')[0] || q, where, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
      });
    }
  };

  /* ---------- Your location ---------- */
  function locate() {
    return new Promise((res, rej) => {
      if (!navigator.geolocation) { rej({ code: 0, message: 'This browser cannot share your location.' }); return; }
      navigator.geolocation.getCurrentPosition(
        p => res({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
        e => rej({ code: e.code, message: e.message }),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 120000 });
    });
  }

  return { haversine, toKm, fromKm, merc, unmerc, Roads, Router, Places, locate, SIZES, RoadNet, buildNet, simplify, Cache };
})();
