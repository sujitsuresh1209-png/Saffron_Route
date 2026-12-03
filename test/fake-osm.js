// Builds a fake Overpass response: a street grid with gaps, two diagonal main roads,
// a disconnected stub, and named shops/clinics/schools. Used to test routing offline.
function fakeOverpass(bbox, seed) {
  let a = (seed || 7) >>> 0;
  const rng = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const els = [];
  let id = 1000;
  const node = (lat, lon) => { const n = { type: 'node', id: id++, lat, lon }; els.push(n); return n.id; };
  const dLat = 0.0014, dLng = 0.0014;
  const rows = Math.floor((bbox.n - bbox.s) / dLat), cols = Math.floor((bbox.e - bbox.w) / dLng);
  const grid = [];
  for (let r = 0; r <= rows; r++) { grid.push([]); for (let c = 0; c <= cols; c++) grid[r].push(node(bbox.s + r * dLat + (rng() - 0.5) * 0.0002, bbox.w + c * dLng + (rng() - 0.5) * 0.0002)); }
  const ways = [];
  let wid = 1;
  const way = (nodes, hw) => ways.push({ type: 'way', id: wid++, nodes, tags: { highway: hw } });
  for (let r = 0; r <= rows; r++) {
    let seg = [grid[r][0]];
    for (let c = 1; c <= cols; c++) {
      if (rng() < 0.12 && r % 4) { if (seg.length > 1) way(seg, 'residential'); seg = [grid[r][c]]; continue; }
      seg.push(grid[r][c]);
    }
    if (seg.length > 1) way(seg, r % 4 ? 'residential' : 'secondary');
  }
  for (let c = 0; c <= cols; c++) {
    let seg = [grid[0][c]];
    for (let r = 1; r <= rows; r++) {
      if (rng() < 0.12 && c % 5) { if (seg.length > 1) way(seg, 'residential'); seg = [grid[r][c]]; continue; }
      seg.push(grid[r][c]);
    }
    if (seg.length > 1) way(seg, c % 5 ? 'residential' : 'primary');
  }
  const diag = [];
  for (let k = 0; k <= Math.min(rows, cols); k++) diag.push(grid[k][k]);
  way(diag, 'primary');
  const stub = [node(bbox.n + 0.01, bbox.e + 0.01), node(bbox.n + 0.011, bbox.e + 0.011)];
  way(stub, 'residential');
  const kinds = [['shop', 'supermarket', 'Fresh Mart'], ['shop', 'bakery', 'Sunrise Bakery'], ['amenity', 'pharmacy', 'Apollo Pharmacy'],
    ['amenity', 'clinic', 'City Clinic'], ['amenity', 'school', 'Green Valley School'], ['amenity', 'restaurant', 'Udupi Kitchen'],
    ['office', 'company', 'Infotech Offices'], ['shop', 'clothes', 'Style Point'], ['amenity', 'cafe', 'Brew House'], ['shop', 'hardware', 'Sri Hardware']];
  for (let i = 0; i < 70; i++) {
    const [k, v, nm] = kinds[i % kinds.length];
    const n = { type: 'node', id: id++, lat: bbox.s + rng() * (bbox.n - bbox.s), lon: bbox.w + rng() * (bbox.e - bbox.w), tags: { name: nm + ' ' + (Math.floor(i / kinds.length) + 1), [k]: v } };
    els.push(n);
  }
  return { version: 0.6, elements: ways.concat(els) };
}
if (typeof module !== 'undefined') module.exports = { fakeOverpass };
