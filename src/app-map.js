/* ===================== Map: street tiles, routes along roads, icons ===================== */

// Glyphs drawn inside map pins and used as inline SVG in the page (24 x 24 box).
const GLYPH = {
  home: 'M12 3.2 2.5 11h2.6v9.3h5.2v-6h3.4v6h5.2V11h2.6z',
  shop: 'M3.6 3.5h16.8L22 9c0 1.7-1.3 3-3 3-1 0-1.9-.5-2.5-1.3-.5.8-1.4 1.3-2.5 1.3s-1.9-.5-2.5-1.3c-.5.8-1.4 1.3-2.5 1.3S7.1 11.5 6.5 10.7C6 11.5 5 12 4 12c-1.7 0-3-1.3-3-3zM3.5 13.6c.2 0 .3.1.5.1 1 0 1.8-.3 2.5-.8.7.5 1.6.8 2.5.8s1.8-.3 2.5-.8c.7.5 1.6.8 2.5.8s1.8-.3 2.5-.8c.7.5 1.6.8 2.5.8.2 0 .3 0 .5-.1V21h-17zM10 15.5V21h4v-5.5z',
  office: 'M4.5 21V3h11v5H20v13h-6v-4h-3.5v4zM7 5.5v2.2h2.2V5.5zm4 0v2.2h2.2V5.5zm-4 4v2.2h2.2V9.5zm4 0v2.2h2.2V9.5zm4.5 1v2.2h2.2v-2.2zM7 13.5v2.2h2.2v-2.2zm4 0v2.2h2.2v-2.2zm4.5 1v2.2h2.2v-2.2z',
  health: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  school: 'M12 3 1 8.5 12 14l9-4.5V16h2V8.5zM5 12.7v4.1C5 18.6 8.1 20.5 12 20.5s7-1.9 7-3.7v-4.1L12 16.2z',
  food: 'M5 2h1.5v6h1V2H9v6h1V2h1.5v7a2.5 2.5 0 0 1-2.1 2.5V22H7.1V11.5A2.5 2.5 0 0 1 5 9zM17.5 2C15.6 2 14 4.7 14 8.5V13h2.2v9h2.3V2z',
  warehouse: 'M12 2.5 1.5 7.6V21.5h3.3V12h14.4v9.5h3.3V7.6zM7 14v2.3h10V14zm0 3.6v2.3h10v-2.3z',
  truck: 'M1.5 5h12.5v3.5h3.8l4.7 4.8v4H20a2.6 2.6 0 0 0-5.2 0H9.2a2.6 2.6 0 0 0-5.2 0H1.5zM15.5 10v3.2h4.6L17 10zM6.6 15.8a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm10.8 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z',
  bolt: 'M13.5 1.5 3.5 14h6.5l-1.5 8.5 10-12.5h-6.5z',
  wrench: 'M21.6 6.2a5.6 5.6 0 0 1-7.3 6.3l-8.4 8.4a2.3 2.3 0 0 1-3.3-3.3l8.4-8.4A5.6 5.6 0 0 1 17.3 2l-3.5 3.5.6 3.2 3.2.6z',
  pin: 'M12 1.5a7.5 7.5 0 0 0-7.5 7.5c0 5.6 7.5 13.5 7.5 13.5s7.5-7.9 7.5-13.5A7.5 7.5 0 0 0 12 1.5zm0 4.3a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4z'
};
const CUSTOMER_TYPES = [
  { id: 'home', label: 'Home' }, { id: 'shop', label: 'Shop' }, { id: 'office', label: 'Office' },
  { id: 'health', label: 'Clinic' }, { id: 'school', label: 'School' }, { id: 'food', label: 'Food' }
];
const P2D = {};
function glyphPath(name) { if (!P2D[name]) P2D[name] = new Path2D(GLYPH[name] || GLYPH.home); return P2D[name]; }
function svgIcon(name, cls) {
  return `<svg class="gi ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${GLYPH[name] || GLYPH.home}"/></svg>`;
}

/* ---------- Street tiles (OpenStreetMap data, CARTO style) ---------- */
const Tiles = {
  cache: new Map(), loaded: 0, failed: 0, status: 'unknown', views: new Set(),
  url(z, x, y) {
    const s = 'abcd'[(x + y) % 4];
    const style = Theme.current() === 'dark' ? 'dark_all' : 'rastertiles/voyager';
    const r = (window.devicePixelRatio || 1) > 1.5 ? '@2x' : '';
    return `https://${s}.basemaps.cartocdn.com/${style}/${z}/${x}/${y}${r}.png`;
  },
  get(z, x, y) {
    const key = Theme.current() + z + '/' + x + '/' + y;
    let t = this.cache.get(key);
    if (t) return t;
    if (this.status === 'failed') return null;
    const img = new Image();
    t = { img, ok: false };
    img.onload = () => { t.ok = true; this.loaded++; if (this.status !== 'ok') { this.status = 'ok'; Bus.emit('tiles'); } this.views.forEach(v => v.requestDraw()); };
    img.onerror = () => { this.failed++; if (!this.loaded && this.failed >= 6 && this.status !== 'failed') { this.status = 'failed'; Bus.emit('tiles'); this.views.forEach(v => v.requestDraw()); } };
    img.src = this.url(z, x, y);
    this.cache.set(key, t);
    if (this.cache.size > 600) { const first = this.cache.keys().next().value; this.cache.delete(first); }
    return t;
  },
  peek(z, x, y) { const t = this.cache.get(Theme.current() + z + '/' + x + '/' + y); return t && t.ok ? t : null; }
};

function nodeMerc(inst, node) {
  const p = node === 0 ? inst.depot : inst.customers[node - 1];
  if (!p) return { x: 0, y: 0 };
  if (p._mk !== p.lat + ',' + p.lng + ',' + p.x + ',' + p.y) {
    p._m = p.lat != null ? Geo.merc(p.lat, p.lng) : { x: p.x, y: -p.y };
    p._mk = p.lat + ',' + p.lng + ',' + p.x + ',' + p.y;
  }
  return p._m;
}
function isGeo(inst) { return inst && inst.depot && inst.depot.lat != null; }
// Node 0 is the first warehouse; more warehouses are extra nodes marked isDepot.
function depotNodes(inst) {
  const out = [0];
  inst.customers.forEach((c, i) => { if (c.isDepot) out.push(i + 1); });
  return out;
}

// Split a flat polyline at fraction f of its length.
function polySplit(flat, f) {
  let total = 0;
  const seg = [];
  for (let i = 2; i < flat.length; i += 2) { const d = Math.hypot(flat[i] - flat[i - 2], flat[i + 1] - flat[i - 1]); seg.push(d); total += d; }
  if (f <= 0 || total === 0) return { head: [flat[0], flat[1]], tail: flat, pt: { x: flat[0], y: flat[1] } };
  if (f >= 1) { const n = flat.length; return { head: flat, tail: [flat[n - 2], flat[n - 1]], pt: { x: flat[n - 2], y: flat[n - 1] } }; }
  let want = total * f, acc = 0;
  for (let k = 0; k < seg.length; k++) {
    if (acc + seg[k] >= want) {
      const r = (want - acc) / (seg[k] || 1), i = 2 * k;
      const x = flat[i] + (flat[i + 2] - flat[i]) * r, y = flat[i + 1] + (flat[i + 3] - flat[i + 1]) * r;
      return { head: flat.slice(0, i + 2).concat([x, y]), tail: [x, y].concat(flat.slice(i + 2)), pt: { x, y } };
    }
    acc += seg[k];
  }
  const n = flat.length;
  return { head: flat, tail: [flat[n - 2], flat[n - 1]], pt: { x: flat[n - 2], y: flat[n - 1] } };
}
function legFlat(M, a, b) {
  const inst = M.inst;
  const g = M.legs ? M.legs(a, b) : null;
  if (g && g.length >= 4) return g;
  const A = nodeMerc(inst, a), B = nodeMerc(inst, b);
  return [A.x, A.y, B.x, B.y];
}

class MapView {
  constructor(wrap, opts) {
    this.wrap = wrap;
    this.opts = Object.assign({ interactive: true, mini: false, tiles: true }, opts || {});
    this.cv = h('canvas', { 'aria-label': 'Delivery map', role: 'img' });
    wrap.prepend(this.cv);
    this.provider = null; this.handlers = {};
    this.pulses = [];
    this.view = null; // {cx, cy, zoom}
    this.raf = 0; this.hoverHit = null;
    this.ptrs = new Map();
    if (this.opts.interactive) {
      this.tip = h('div', { class: 'overlay map-tip', hidden: true });
      this.delta = h('div', { class: 'overlay map-delta', hidden: true });
      wrap.append(this.tip, this.delta);
      this.bind();
    }
    if (this.opts.tiles) Tiles.views.add(this);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.requestDraw()).observe(wrap);
    else window.addEventListener('resize', () => this.requestDraw());
    Bus.on('theme', () => this.requestDraw());
    Bus.on('gmaps', () => this.requestDraw());
  }
  setProvider(fn) { this.provider = fn; this.requestDraw(); }
  setHandlers(hd) { this.handlers = hd || {}; this.hideTip(); }
  requestDraw() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => { this.raf = 0; try { this.draw(); } catch (e) { console.error(e); } });
  }
  size() { return { w: this.wrap.clientWidth || 1, h: this.wrap.clientHeight || 1 }; }
  scale() { return Math.pow(2, this.view.zoom); }
  toScreen(m) { const { w, h: hh } = this.size(), s = this.scale(); return { x: (m.x - this.view.cx) * s + w / 2, y: (m.y - this.view.cy) * s + hh / 2 }; }
  fromScreen(x, y) { const { w, h: hh } = this.size(), s = this.scale(); return { x: (x - w / 2) / s + this.view.cx, y: (y - hh / 2) / s + this.view.cy }; }
  toLatLng(m) { return Geo.unmerc(m.x, m.y); }
  zoomLimits(geo) { return geo ? [3, 19] : [-6, 14]; }

  // Fit a set of merc points (or lat/lng objects) in view.
  fit(points, opts) {
    opts = opts || {};
    const pts = points.map(p => p.lat != null ? Geo.merc(p.lat, p.lng) : p);
    if (!pts.length) return;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const { w, h: hh } = this.size();
    const pad = opts.pad != null ? opts.pad : (this.opts.mini ? 14 : Math.max(40, Math.min(w, hh) * 0.08));
    const spanX = Math.max(x1 - x0, 1e-7), spanY = Math.max(y1 - y0, 1e-7);
    let zoom = Math.log2(Math.min((w - 2 * pad) / spanX, (hh - 2 * pad - (this.opts.mini ? 0 : 30)) / spanY));
    const geo = points[0] && points[0].lat != null;
    const [zmin, zmax] = this.zoomLimits(geo || opts.geo);
    zoom = clamp(zoom, zmin, opts.maxZoom || (geo ? 17 : zmax));
    this.view = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 + (this.opts.mini ? 0 : -12 / Math.pow(2, zoom)), zoom };
    this.requestDraw();
  }
  zoomBy(dz, sx, sy) {
    if (!this.view) return;
    const M = this.provider && this.provider();
    const [zmin, zmax] = this.zoomLimits(M && isGeo(M.inst));
    const { w, h: hh } = this.size();
    if (sx == null) { sx = w / 2; sy = hh / 2; }
    const before = this.fromScreen(sx, sy);
    this.view.zoom = clamp(this.view.zoom + dz, zmin, zmax);
    const after = this.fromScreen(sx, sy);
    this.view.cx += before.x - after.x; this.view.cy += before.y - after.y;
    this.requestDraw();
  }
  pulse(m, color, dur) {
    const p = m.lat != null ? Geo.merc(m.lat, m.lng) : m;
    this.pulses.push({ m: p, color, t0: performance.now(), dur: dur || 900 });
    this.requestDraw();
  }

  /* ---- sizes ---- */
  pinR(inst) {
    const n = inst.customers.length;
    if (this.opts.mini) return n > 60 ? 2.2 : 3;
    return n > 90 ? 8 : n > 45 ? 10 : 12;
  }

  /* ---- hit testing ---- */
  hitTest(px, py) {
    const M = this.provider && this.provider();
    if (!M || !M.inst || !this.view) return null;
    const inst = M.inst, o = M.opts || {};
    if (o.vans) for (const v of o.vans) {
      const s = this.toScreen(v.m);
      if ((s.x - px) ** 2 + (s.y - py) ** 2 <= 16 * 16) return { type: 'van', ri: v.ri };
    }
    for (const node of depotNodes(inst)) {
      const d = this.toScreen(nodeMerc(inst, node));
      if (Math.abs(d.x - px) <= 18 && py <= d.y + 4 && py >= d.y - 40) return { type: 'depot', node };
    }
    const r = this.pinR(inst);
    let best = null, bd = (r + 6) ** 2;
    inst.customers.forEach((c, i) => {
      if (c.cancelled || c.isDepot || c.off) return;
      const s = this.toScreen(nodeMerc(inst, i + 1));
      const hx = s.x, hy = s.y - r * 1.85;
      const dd = (hx - px) ** 2 + (hy - py) ** 2;
      const tip = (s.x - px) ** 2 + (s.y - 4 - py) ** 2;
      const v = Math.min(dd, tip);
      if (v <= bd) { bd = v; best = { type: 'customer', node: i + 1 }; }
    });
    return best;
  }

  /* ---- pointer interaction: drag objects, pan, pinch, wheel ---- */
  bind() {
    const cv = this.cv;
    const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    let down = null, mode = null, pinch = null;
    cv.addEventListener('pointerdown', e => {
      if (!this.view) return;
      const p = pos(e);
      this.ptrs.set(e.pointerId, p);
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (this.ptrs.size === 2) {
        const [a, b] = Array.from(this.ptrs.values());
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.view.zoom, mid: this.fromScreen((a.x + b.x) / 2, (a.y + b.y) / 2) };
        if (mode === 'drag' && this.handlers.dragEnd) this.handlers.dragEnd(null, null);
        mode = 'pinch'; return;
      }
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const hit = this.hitTest(p.x, p.y);
      down = { p, hit, view: Object.assign({}, this.view), moved: false };
      mode = null;
      if (this.handlers.dragStart && this.handlers.dragStart(hit, this.fromScreen(p.x, p.y), p)) { mode = 'drag'; this.hideTip(); }
      else mode = 'pan';
      e.preventDefault();
    });
    cv.addEventListener('pointermove', e => {
      if (!this.view) return;
      const p = pos(e);
      if (this.ptrs.has(e.pointerId)) this.ptrs.set(e.pointerId, p);
      if (mode === 'pinch' && this.ptrs.size >= 2 && pinch) {
        const [a, b] = Array.from(this.ptrs.values());
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const M = this.provider && this.provider();
        const [zmin, zmax] = this.zoomLimits(M && isGeo(M.inst));
        this.view.zoom = clamp(pinch.zoom + Math.log2(d / pinch.d), zmin, zmax);
        const s = this.scale(), { w, h: hh } = this.size();
        this.view.cx = pinch.mid.x - ((a.x + b.x) / 2 - w / 2) / s;
        this.view.cy = pinch.mid.y - ((a.y + b.y) / 2 - hh / 2) / s;
        this.requestDraw(); return;
      }
      if (down && Math.hypot(p.x - down.p.x, p.y - down.p.y) > 5) down.moved = true;
      if (mode === 'drag') { this.handlers.dragMove && this.handlers.dragMove(this.fromScreen(p.x, p.y), p); return; }
      if (mode === 'pan' && down) {
        if (!down.moved) return;
        const s = this.scale();
        this.view.cx = down.view.cx - (p.x - down.p.x) / s;
        this.view.cy = down.view.cy - (p.y - down.p.y) / s;
        cv.style.cursor = 'grabbing';
        this.hideTip(); this.requestDraw(); return;
      }
      if (e.pointerType === 'touch') return;
      const hit = this.hitTest(p.x, p.y);
      const same = JSON.stringify(hit) === JSON.stringify(this.hoverHit);
      this.hoverHit = hit;
      cv.style.cursor = hit ? (this.handlers.cursorFor ? this.handlers.cursorFor(hit) : 'pointer') : (this.handlers.armed && this.handlers.armed() ? 'crosshair' : 'grab');
      const M = this.provider && this.provider();
      if (hit && M && M.tooltip) {
        const html = M.tooltip(hit);
        if (html) {
          this.tip.innerHTML = html; this.tip.hidden = false;
          const tw = this.tip.offsetWidth, ww = this.wrap.clientWidth;
          this.tip.style.left = (p.x + tw + 30 > ww ? p.x - tw - 24 : p.x) + 'px'; this.tip.style.top = p.y + 'px';
        } else this.hideTip();
      } else this.hideTip();
      if (!same) { this.handlers.hover && this.handlers.hover(hit); this.requestDraw(); }
    });
    const end = e => {
      const p = pos(e);
      this.ptrs.delete(e.pointerId);
      if (mode === 'pinch') { if (this.ptrs.size === 0) { mode = null; pinch = null; down = null; } return; }
      if (mode === 'drag') this.handlers.dragEnd && this.handlers.dragEnd(this.fromScreen(p.x, p.y), p, down && down.moved);
      else if (down && !down.moved && e.type === 'pointerup') this.handlers.click && this.handlers.click(down.hit, this.fromScreen(p.x, p.y), p);
      cv.style.cursor = this.hoverHit ? 'pointer' : 'grab';
      down = null; mode = null;
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch' && !mode) this.hideTip(); });
    cv.addEventListener('wheel', e => {
      if (!this.view) return;
      e.preventDefault();
      const p = pos(e);
      const dz = -e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0022);
      this.zoomBy(clamp(dz, -0.8, 0.8), p.x, p.y);
    }, { passive: false });
    cv.addEventListener('dblclick', e => { const p = pos(e); if (!this.hitTest(p.x, p.y)) this.zoomBy(1, p.x, p.y); });
  }
  hideTip() { if (this.tip) this.tip.hidden = true; }
  showDelta(p, text, kind) {
    if (!this.delta) return;
    if (!p) { this.delta.hidden = true; return; }
    this.delta.hidden = false;
    this.delta.className = 'overlay map-delta ' + (kind || 'neutral');
    this.delta.textContent = text;
    this.delta.style.left = p.x + 'px'; this.delta.style.top = p.y + 'px';
  }

  /* ---- drawing ---- */
  draw() {
    const { ctx, w, h: hh } = setupCanvas(this.cv);
    const C = Theme.c;
    ctx.fillStyle = C.mapBg; ctx.fillRect(0, 0, w, hh);
    const M = this.provider && this.provider();
    if (!M || !M.inst) return;
    const inst = M.inst, geo = isGeo(inst), o = M.opts || {};
    if (!this.view || this.opts.mini || o.autoFit) {
      const pts = [nodeMerc(inst, 0)].concat(inst.customers.map((c, i) => nodeMerc(inst, i + 1)));
      if (o.fitExtra) pts.push(...o.fitExtra);
      this.fit(pts, { geo });
    }
    const wantMap = geo && this.opts.tiles && !o.noTiles;
    const useG = wantMap && GMaps.ready() && GMaps.sync(this);
    if (!useG) GMaps.hide(this);
    const tilesOn = useG || (wantMap && Tiles.status !== 'failed');
    if (useG) ctx.clearRect(0, 0, w, hh);
    else if (tilesOn) this.drawTiles(ctx, w, hh); else this.drawGrid(ctx, w, hh, geo);
    if (o.circle && geo) this.drawCircle(ctx, o.circle);
    if (o.rings && geo) for (const rg of o.rings) this.drawCircle(ctx, rg, rg.color);
    this.labelBoxes = [];
    if (!this.opts.mini && o.depotLabel !== false && this.view.zoom >= 13) {
      for (const node of depotNodes(inst)) {
        const ds = this.toScreen(nodeMerc(inst, node));
        this.labelBoxes.push({ x0: ds.x - 30, x1: ds.x + 30, y0: ds.y - 44, y1: ds.y + 18 });
      }
    }
    if (M.disp && o.showRoutes !== false) this.drawRoutes(ctx, M, o, tilesOn);
    if (o.hint) this.drawHint(ctx, inst, o.hint, M);
    this.drawCustomers(ctx, M, o);
    this.drawDepot(ctx, inst, o);
    if (o.vans) this.drawVans(ctx, o.vans);
    if (o.drag) this.drawDrag(ctx, inst, o.drag);
    let anim = this.drawPulses(ctx);
    if (o.animate) anim = true;
    if (anim) this.requestDraw();
  }

  drawTiles(ctx, w, hh) {
    const z = clamp(Math.round(this.view.zoom), 1, 19);
    const n = Math.pow(2, z), ts = 256 * Math.pow(2, this.view.zoom - z);
    const tl = this.fromScreen(0, 0), br = this.fromScreen(w, hh);
    const k = n / 256;
    const x0 = Math.floor(tl.x * k), x1 = Math.floor(br.x * k), y0 = Math.max(0, Math.floor(tl.y * k)), y1 = Math.min(n - 1, Math.floor(br.y * k));
    ctx.imageSmoothingQuality = 'high';
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const wx = ((tx % n) + n) % n;
      const s = this.toScreen({ x: tx / k, y: ty / k });
      const t = Tiles.get(z, wx, ty);
      if (t && t.ok) { ctx.drawImage(t.img, Math.round(s.x), Math.round(s.y), Math.ceil(ts) + 1, Math.ceil(ts) + 1); continue; }
      // fall back to a loaded parent tile, scaled up
      for (let up = 1; up <= 4; up++) {
        const pz = z - up; if (pz < 0) break;
        const px = Math.floor(wx / Math.pow(2, up)), py = Math.floor(ty / Math.pow(2, up));
        const pt = Tiles.peek(pz, px, py);
        if (pt) {
          const f = Math.pow(2, up), sub = pt.img.naturalWidth / f;
          ctx.drawImage(pt.img, (wx % f) * sub, (ty % f) * sub, sub, sub, Math.round(s.x), Math.round(s.y), Math.ceil(ts) + 1, Math.ceil(ts) + 1);
          break;
        }
      }
    }
  }
  drawGrid(ctx, w, hh, geo) {
    const C = Theme.c;
    // ~ 1 km grid for maps, 5 units for test scenarios
    const unit = geo ? 256 / 40075 / Math.cos((this.provider() && this.provider().inst.depot.lat || 0) * Math.PI / 180) : 5;
    let step = unit;
    const s = this.scale();
    while (step * s < 40) step *= 2;
    while (step * s > 160) step /= 2;
    const tl = this.fromScreen(0, 0), br = this.fromScreen(w, hh);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.floor(tl.x / step) * step; x <= br.x; x += step) { const px = Math.round(this.toScreen({ x, y: 0 }).x) + 0.5; ctx.moveTo(px, 0); ctx.lineTo(px, hh); }
    for (let y = Math.floor(tl.y / step) * step; y <= br.y; y += step) { const py = Math.round(this.toScreen({ x: 0, y }).y) + 0.5; ctx.moveTo(0, py); ctx.lineTo(w, py); }
    ctx.stroke();
    if (this.opts.mini) return;
    const km = geo ? step / unit : step;
    const barW = step * s;
    const bx = w - barW - 16, by = hh - 14;
    ctx.strokeStyle = C.gridLabel; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(bx, by - 4); ctx.lineTo(bx, by); ctx.lineTo(bx + barW, by); ctx.lineTo(bx + barW, by - 4); ctx.stroke();
    ctx.fillStyle = C.gridLabel; ctx.font = `600 10.5px ${C.mono}`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText(geo ? (km >= 1 ? +km.toFixed(1) + ' km' : Math.round(km * 1000) + ' m') : +km.toFixed(2) + ' units', bx + barW / 2, by - 5);
  }
  drawCircle(ctx, c, color) {
    const m = Geo.merc(c.center.lat, c.center.lng);
    const s = this.toScreen(m);
    const r = c.km / (40075 * Math.cos(c.center.lat * Math.PI / 180)) * 256 * this.scale();
    ctx.save();
    if (color) { ctx.globalAlpha = 0.07; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.setLineDash([7, 6]); ctx.lineWidth = 2; ctx.strokeStyle = color || Theme.c.primary; ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  routeAlpha(o, ri) {
    if (o.highlight != null && o.highlight >= 0) return o.highlight === ri ? 1 : 0.15;
    return o.dim ? 0.55 : 0.95;
  }
  strokeFlat(ctx, flat) {
    ctx.beginPath();
    for (let i = 0; i < flat.length; i += 2) {
      const s = this.toScreen({ x: flat[i], y: flat[i + 1] });
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    }
    ctx.stroke();
  }
  drawRoutes(ctx, M, o, onTiles) {
    const disp = M.disp, C = Theme.c;
    const reveal = o.reveal == null ? 1 : o.reveal;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const base = this.opts.mini ? 1.8 : 3.6;
    disp.sol.routes.forEach((r, ri) => {
      if (!r.seq.length) return;
      const nodes = [r.home || 0].concat(r.seq, r.broken ? [] : [r.home || 0]);
      const col = Theme.route(ri), a = this.routeAlpha(o, ri);
      const sc = disp.scheds[ri];
      const segs = nodes.length - 1, limit = reveal * segs;
      const lw = base * (o.highlight === ri ? 1.35 : 1) * (o.thin ? 0.7 : 1);
      for (let k = 0; k < segs; k++) {
        if (k >= limit) break;
        let flat = legFlat(M, nodes[k], nodes[k + 1]);
        const f = Math.min(1, limit - k);
        if (f < 1) flat = polySplit(flat, f).head;
        let past = 0;
        if (o.time != null && sc) {
          const leg = k < sc.stops.length ? sc.stops[k] : { depart: sc.lastDepart, arrive: sc.end };
          if (o.time >= leg.arrive) past = 1;
          else if (o.time > leg.depart) past = (o.time - leg.depart) / Math.max(1e-6, leg.arrive - leg.depart);
        }
        let ahead = flat;
        if (past > 0) {
          const sp = polySplit(flat, past);
          ctx.globalAlpha = a * 0.28; ctx.strokeStyle = col; ctx.lineWidth = lw * 0.8; ctx.setLineDash([2, 6]);
          this.strokeFlat(ctx, sp.head); ctx.setLineDash([]);
          ahead = sp.tail;
          if (past >= 1) continue;
        }
        if (onTiles && !this.opts.mini) {
          ctx.globalAlpha = a * 0.9; ctx.strokeStyle = C.surface; ctx.lineWidth = lw + 3.2;
          this.strokeFlat(ctx, ahead);
        }
        ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = lw;
        if (r.broken) ctx.setLineDash([5, 5]);
        this.strokeFlat(ctx, ahead);
        ctx.setLineDash([]);
        if ((o.highlight === ri || o.arrows) && !this.opts.mini && f >= 1) this.arrowOn(ctx, ahead, col, a);
      }
    });
    ctx.globalAlpha = 1;
  }
  arrowOn(ctx, flat, col, a) {
    if (flat.length < 4) return;
    const mid = polySplit(flat, 0.5), after = polySplit(flat, 0.52);
    const s0 = this.toScreen(mid.pt), s1 = this.toScreen(after.pt);
    if (Math.hypot(s1.x - s0.x, s1.y - s0.y) < 0.5) return;
    const total = this.toScreen({ x: flat[0], y: flat[1] }), end = this.toScreen({ x: flat[flat.length - 2], y: flat[flat.length - 1] });
    if (Math.hypot(end.x - total.x, end.y - total.y) < 40) return;
    const ang = Math.atan2(s1.y - s0.y, s1.x - s0.x), s = 5.5;
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = col;
    ctx.translate(s0.x, s0.y); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s, -s * 0.85); ctx.lineTo(-s * 0.35, 0); ctx.lineTo(-s, s * 0.85); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  glyph(ctx, name, x, y, size, color) {
    ctx.save();
    ctx.translate(x - size / 2, y - size / 2); ctx.scale(size / 24, size / 24);
    ctx.fillStyle = color; ctx.fill(glyphPath(name), 'evenodd');
    ctx.restore();
  }
  pinPath(ctx, x, y, r) {
    const cy = y - r * 1.85;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x - r * 0.35, y - r * 0.45, x - r, cy + r * 0.62, x - r, cy);
    ctx.arc(x, cy, r, Math.PI, 0);
    ctx.bezierCurveTo(x + r, cy + r * 0.62, x + r * 0.35, y - r * 0.45, x, y);
    ctx.closePath();
  }
  badge(ctx, x, y, r, fill, draw) {
    ctx.fillStyle = fill; ctx.strokeStyle = Theme.c.surface; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    draw();
  }
  drawCustomers(ctx, M, o) {
    const inst = M.inst, disp = M.disp, C = Theme.c;
    const r = this.pinR(inst);
    const many = inst.customers.length;
    const showLabels = !this.opts.mini && (o.labels === 'all' || (o.labels !== 'none' && many <= 40 && this.view.zoom >= 14.3));
    const order = inst.customers.map((c, i) => i).sort((a, b) => nodeMerc(inst, a + 1).y - nodeMerc(inst, b + 1).y);
    for (const i of order) {
      const c = inst.customers[i], node = i + 1;
      if (c.isDepot || c.off) continue;
      const s = this.toScreen(nodeMerc(inst, node));
      if (s.x < -40 || s.y < -10 || s.x > this.size().w + 40 || s.y > this.size().h + 60) continue;
      if (c.cancelled) {
        ctx.globalAlpha = 0.5; ctx.strokeStyle = C.muted; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(s.x - 5, s.y - 5); ctx.lineTo(s.x + 5, s.y + 5); ctx.moveTo(s.x + 5, s.y - 5); ctx.lineTo(s.x - 5, s.y + 5); ctx.stroke();
        ctx.globalAlpha = 1; continue;
      }
      const ri = disp ? (disp.routeOf.has(node) ? disp.routeOf.get(node) : -1) : -2;
      const col = ri >= 0 ? Theme.route(ri) : (ri === -2 ? (o.pinColor ? o.pinColor(node) : C.pin) : C.muted);
      const dimmed = o.highlight != null && o.highlight >= 0 && ri !== o.highlight;
      const served = o.served && o.served.has(node);
      const late = disp && disp.late.has(node);
      ctx.globalAlpha = dimmed ? 0.25 : served ? 0.55 : 1;
      if (this.opts.mini) {
        ctx.fillStyle = late ? C.late : col; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1; continue;
      }
      const sel = o.selected === node, hov = this.hoverHit && this.hoverHit.type === 'customer' && this.hoverHit.node === node;
      const rr = r * (sel || hov ? 1.15 : 1);
      // shadow
      ctx.fillStyle = 'rgba(40,20,5,0.22)';
      ctx.beginPath(); ctx.ellipse(s.x, s.y, rr * 0.55, rr * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      this.pinPath(ctx, s.x, s.y, rr);
      ctx.fillStyle = col; ctx.fill();
      ctx.lineWidth = sel ? 3 : 2; ctx.strokeStyle = sel ? C.ink : C.surface; ctx.stroke();
      this.glyph(ctx, c.icon || 'home', s.x, s.y - rr * 1.85, rr * 1.25, '#fff');
      const hx = s.y - rr * 1.85;
      if (late && !served) this.badge(ctx, s.x + rr * 0.85, hx - rr * 0.8, Math.max(6, rr * 0.5), C.late, () => {
        ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.max(8, rr * 0.7)}px ${C.body}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('!', s.x + rr * 0.85, hx - rr * 0.78);
      });
      if (served) this.badge(ctx, s.x + rr * 0.85, hx - rr * 0.8, Math.max(6, rr * 0.5), C.ok, () => {
        const bx = s.x + rr * 0.85, by = hx - rr * 0.8, q = Math.max(6, rr * 0.5) * 0.5;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx - q, by); ctx.lineTo(bx - q * 0.2, by + q * 0.7); ctx.lineTo(bx + q, by - q * 0.6); ctx.stroke();
      });
      if (c.urgent || c.priority) this.badge(ctx, s.x - rr * 0.85, hx - rr * 0.8, Math.max(6, rr * 0.5), C.warn, () => {
        this.glyph(ctx, 'bolt', s.x - rr * 0.85, hx - rr * 0.8, Math.max(9, rr * 0.75), '#fff');
      });
      ctx.globalAlpha = dimmed ? 0.25 : 1;
      if (showLabels || sel || hov) this.label(ctx, c.label, s.x, s.y + 4, sel || hov);
      ctx.globalAlpha = 1;
    }
  }
  label(ctx, text, x, y, force) {
    const C = Theme.c;
    let t = String(text);
    if (t.length > 18) t = t.slice(0, 17) + '…';
    ctx.font = `600 11px ${C.body}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const w = ctx.measureText(t).width / 2 + 2, box = { x0: x - w, x1: x + w, y0: y - 1, y1: y + 13 };
    if (this.labelBoxes && !force && this.labelBoxes.some(b => b.x0 < box.x1 && box.x0 < b.x1 && b.y0 < box.y1 && box.y0 < b.y1)) return;
    if (this.labelBoxes) this.labelBoxes.push(box);
    ctx.lineWidth = 3.5; ctx.strokeStyle = C.mapBg; ctx.lineJoin = 'round';
    ctx.strokeText(t, x, y); ctx.fillStyle = C.ink; ctx.fillText(t, x, y);
  }
  drawDepot(ctx, inst, o) {
    for (const node of depotNodes(inst)) this.drawOneDepot(ctx, inst, o, node);
  }
  drawOneDepot(ctx, inst, o, node) {
    const C = Theme.c, s = this.toScreen(nodeMerc(inst, node));
    const name = node === 0 ? inst.depot.name : inst.customers[node - 1].name;
    if (this.opts.mini) {
      ctx.fillStyle = C.ink; ctx.fillRect(s.x - 5, s.y - 5, 10, 10); return;
    }
    const sz = 36, x = s.x - sz / 2, y = s.y - sz - 6;
    ctx.fillStyle = 'rgba(40,20,5,0.25)';
    ctx.beginPath(); ctx.ellipse(s.x, s.y, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
    const ring = o.depotRing === true ? node === 0 : o.depotRing === node;
    ctx.fillStyle = C.ink; ctx.strokeStyle = ring ? C.primary : C.surface; ctx.lineWidth = ring ? 3 : 2.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, sz, sz, 9); else ctx.rect(x, y, sz, sz);
    ctx.moveTo(s.x - 6, y + sz); ctx.lineTo(s.x, s.y); ctx.lineTo(s.x + 6, y + sz);
    ctx.fill(); ctx.stroke();
    this.glyph(ctx, 'warehouse', s.x, y + sz / 2, 22, C.surface);
    if (o.depotLabel !== false && this.view.zoom >= 13) this.label(ctx, name || 'Warehouse', s.x, s.y + 4, true);
  }
  drawVans(ctx, vans) {
    const C = Theme.c;
    for (const v of vans) {
      const s = this.toScreen(v.m);
      const col = v.broken ? C.late : Theme.route(v.ri);
      ctx.globalAlpha = v.done ? 0.5 : 1;
      ctx.fillStyle = 'rgba(40,20,5,0.25)'; ctx.beginPath(); ctx.arc(s.x + 1, s.y + 2, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col; ctx.strokeStyle = C.surface; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(s.x, s.y, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (v.broken) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(s.x - 5, s.y - 5); ctx.lineTo(s.x + 5, s.y + 5); ctx.moveTo(s.x + 5, s.y - 5); ctx.lineTo(s.x - 5, s.y + 5); ctx.stroke();
      } else this.glyph(ctx, 'truck', s.x, s.y, 17, '#fff');
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(s.x + 11, s.y - 11, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.surface; ctx.font = `800 9.5px ${C.body}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(v.ri + 1), s.x + 11, s.y - 10.5);
      ctx.globalAlpha = 1;
    }
  }
  drawDrag(ctx, inst, dr) {
    const C = Theme.c;
    ctx.save();
    if (dr.legA) {
      ctx.setLineDash([5, 5]); ctx.lineWidth = 2.5; ctx.strokeStyle = dr.color || C.ink;
      ctx.beginPath();
      const a = this.toScreen(dr.legA), b = this.toScreen(dr.legB);
      ctx.moveTo(a.x, a.y); ctx.lineTo(dr.px, dr.py); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.globalAlpha = 0.9;
    this.pinPath(ctx, dr.px, dr.py + 18, 12);
    ctx.fillStyle = dr.color || C.ink; ctx.fill(); ctx.strokeStyle = C.surface; ctx.lineWidth = 2; ctx.stroke();
    if (dr.icon) this.glyph(ctx, dr.icon, dr.px, dr.py + 18 - 22, 15, '#fff');
    ctx.restore();
  }
  drawHint(ctx, inst, hint, M) {
    const C = Theme.c;
    const from = this.toScreen(nodeMerc(inst, hint.node));
    const flat = legFlat(M, hint.a, hint.b);
    const mid = this.toScreen(polySplit(flat, 0.5).pt);
    ctx.save();
    ctx.strokeStyle = C.ok; ctx.lineWidth = 7; ctx.globalAlpha = 0.35; ctx.lineCap = 'round';
    this.strokeFlat(ctx, flat);
    ctx.globalAlpha = 1; ctx.lineWidth = 2.5; ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(from.x, from.y - 22); ctx.lineTo(mid.x, mid.y); ctx.stroke(); ctx.setLineDash([]);
    const ang = Math.atan2(mid.y - from.y + 22, mid.x - from.x);
    ctx.fillStyle = C.ok; ctx.translate(mid.x, mid.y); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-11, -7); ctx.lineTo(-11, 7); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  drawPulses(ctx) {
    const t = performance.now();
    this.pulses = this.pulses.filter(p => t - p.t0 < p.dur);
    for (const p of this.pulses) {
      const f = (t - p.t0) / p.dur, s = this.toScreen(p.m);
      ctx.globalAlpha = 1 - f; ctx.strokeStyle = p.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(s.x, s.y - 14, 10 + f * 26, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return this.pulses.length > 0;
  }
}

// Screen-space distance from point p to a polyline (flat merc coords).
function distToFlat(map, flat, p) {
  let best = Infinity, bi = 0;
  let prev = map.toScreen({ x: flat[0], y: flat[1] });
  for (let i = 2; i < flat.length; i += 2) {
    const cur = map.toScreen({ x: flat[i], y: flat[i + 1] });
    const vx = cur.x - prev.x, vy = cur.y - prev.y, L = vx * vx + vy * vy || 1;
    const f = clamp(((p.x - prev.x) * vx + (p.y - prev.y) * vy) / L, 0, 1);
    const d = Math.hypot(prev.x + vx * f - p.x, prev.y + vy * f - p.y);
    if (d < best) { best = d; bi = i; }
    prev = cur;
  }
  return best;
}
