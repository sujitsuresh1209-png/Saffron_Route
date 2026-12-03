/* ===================== Charts ===================== */
function chartFrame(ctx, w, hh, o) {
  const C = Theme.c;
  const pad = Object.assign({ l: 52, r: 12, t: 10, b: 26 }, o.pad || {});
  const L = pad.l, R = w - pad.r, T = pad.t, B = hh - pad.b;
  const xs = v => L + (v - o.xLo) / ((o.xHi - o.xLo) || 1) * (R - L);
  const ys = v => B - (v - o.yLo) / ((o.yHi - o.yLo) || 1) * (B - T);
  ctx.font = `500 10.5px ${C.mono}`;
  ctx.lineWidth = 1;
  if (o.yTicks !== 0) {
    const yt = niceTicks(o.yLo, o.yHi, o.yTicks || 4).ticks.filter(v => v >= o.yLo - 1e-9 && v <= o.yHi + 1e-9);
    let yf = o.yFmt || (v => String(v));
    const labels = yt.map(yf);
    if (new Set(labels).size < labels.length) {
      const pre = /^₹/.test(labels[0] || '') ? '₹' : '';
      yf = v => pre + Math.round(v).toLocaleString('en-IN');
    }
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of yt) {
      const y = Math.round(ys(v)) + 0.5;
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.fillText(yf(v), L - 6, y);
    }
  }
  if (o.xTicks !== 0) {
    const xt = niceTicks(o.xLo, o.xHi, o.xTicks || 5).ticks;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const v of xt) {
      if (v < o.xLo - 1e-9 || v > o.xHi + 1e-9) continue;
      const x = xs(v);
      ctx.fillStyle = C.muted; ctx.fillText(o.xFmt ? o.xFmt(v) : String(v), x, B + 6);
      if (o.xGrid) { ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, T); ctx.lineTo(Math.round(x) + 0.5, B); ctx.stroke(); }
    }
  }
  ctx.strokeStyle = C.line2; ctx.beginPath(); ctx.moveTo(L, B + 0.5); ctx.lineTo(R, B + 0.5); ctx.stroke();
  if (o.xLabel) { ctx.fillStyle = C.muted; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.font = `600 10.5px ${C.body}`; ctx.fillText(o.xLabel, R, B - 4); }
  if (o.yLabel) { ctx.save(); ctx.fillStyle = C.muted; ctx.font = `600 10.5px ${C.body}`; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(o.yLabel, L + 4, T); ctx.restore(); }
  return { xs, ys, L, R, T, B };
}

// Line chart: series = [{pts:[[x,y]], color, width, alpha, dash, fill, end}]
function drawLineChart(cv, cfg) {
  const { ctx, w, h: hh } = setupCanvas(cv);
  const C = Theme.c;
  ctx.clearRect(0, 0, w, hh);
  const all = cfg.series.flatMap(s => s.pts);
  const hl = (cfg.hlines || []).map(l => l.y);
  if (!all.length && !hl.length) {
    ctx.fillStyle = C.muted; ctx.font = `500 12px ${C.body}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(cfg.empty || 'No data yet', w / 2, hh / 2);
    return;
  }
  let yLo = Math.min(...all.map(p => p[1]), ...hl), yHi = Math.max(...all.map(p => p[1]), ...hl);
  if (cfg.yClip && isFinite(cfg.yClip)) yHi = Math.min(yHi, cfg.yClip);
  const span = (yHi - yLo) || Math.abs(yHi) * 0.1 || 1;
  yLo -= span * 0.06; yHi += span * 0.08;
  if (cfg.yZero) yLo = Math.min(0, yLo);
  const xHi = Math.max(cfg.xMax || 0, ...all.map(p => p[0]), 1e-6);
  const F = chartFrame(ctx, w, hh, { xLo: 0, xHi, yLo, yHi, xFmt: cfg.xFmt, yFmt: cfg.yFmt, pad: cfg.pad, xLabel: cfg.xLabel, yTicks: cfg.yTicks });
  ctx.save();
  ctx.beginPath(); ctx.rect(F.L, F.T - 2, F.R - F.L, F.B - F.T + 4); ctx.clip();
  for (const l of cfg.hlines || []) {
    const y = F.ys(l.y);
    ctx.setLineDash([4, 4]); ctx.strokeStyle = l.color || C.muted; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(F.L, y); ctx.lineTo(F.R, y); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const s of cfg.series) {
    if (!s.pts.length) continue;
    ctx.strokeStyle = s.color; ctx.lineWidth = s.width || 2; ctx.globalAlpha = s.alpha == null ? 1 : s.alpha;
    ctx.lineJoin = 'round';
    if (s.dash) ctx.setLineDash(s.dash);
    ctx.beginPath();
    s.pts.forEach((p, i) => {
      const x = F.xs(p[0]), y = F.ys(Math.min(p[1], yHi));
      if (i === 0) ctx.moveTo(x, y);
      else if (s.step) { ctx.lineTo(x, F.ys(Math.min(s.pts[i - 1][1], yHi))); ctx.lineTo(x, y); }
      else ctx.lineTo(x, y);
    });
    ctx.stroke(); ctx.setLineDash([]);
    if (s.fill) {
      ctx.lineTo(F.xs(s.pts[s.pts.length - 1][0]), F.B); ctx.lineTo(F.xs(s.pts[0][0]), F.B); ctx.closePath();
      ctx.globalAlpha = 0.09; ctx.fillStyle = s.color; ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (s.end) {
      const p = s.pts[s.pts.length - 1];
      ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(F.xs(p[0]), F.ys(Math.min(p[1], yHi)), 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (const v of cfg.vlines || []) {
    const x = F.xs(v.x);
    ctx.strokeStyle = v.color || C.accent; ctx.lineWidth = 1.2; ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(x, F.T); ctx.lineTo(x, F.B); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
  for (const l of cfg.hlines || []) {
    if (!l.label) continue;
    ctx.fillStyle = l.color || C.muted; ctx.font = `600 10px ${C.body}`; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.fillText(l.label, F.R - 2, F.ys(l.y) - 2);
  }
  for (const v of cfg.vlines || []) {
    if (!v.label) continue;
    ctx.fillStyle = v.color || C.accent; ctx.font = `700 10px ${C.body}`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(v.label, F.xs(v.x) + 3, F.T + 1);
  }
}

// Horizontal box plots: groups = [{label, values, color, single}]
function drawBoxPlot(cv, groups, o) {
  const { ctx, w, h: hh } = setupCanvas(cv);
  const C = Theme.c;
  ctx.clearRect(0, 0, w, hh);
  const vals = groups.flatMap(g => g.values);
  if (!vals.length) {
    ctx.fillStyle = C.muted; ctx.font = `500 12px ${C.body}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(o.empty || 'No runs yet', w / 2, hh / 2); return;
  }
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const span = (hi - lo) || Math.abs(hi) * 0.05 || 1;
  lo -= span * 0.08; hi += span * 0.08;
  const F = chartFrame(ctx, w, hh, { xLo: lo, xHi: hi, yLo: 0, yHi: 1, yTicks: 0, xTicks: 5, xGrid: true, xFmt: o.fmt, pad: { l: 150, r: 16, t: 8, b: 26 } });
  const rowH = (F.B - F.T) / groups.length;
  const q = (a, p) => { const i = (a.length - 1) * p, f = Math.floor(i); return a[f] + (a[Math.min(a.length - 1, f + 1)] - a[f]) * (i - f); };
  groups.forEach((g, gi) => {
    const cy = F.T + rowH * (gi + 0.5);
    ctx.fillStyle = C.ink2; ctx.font = `600 12px ${C.body}`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText(g.label, F.L - 12, cy);
    if (!g.values.length) return;
    const a = g.values.slice().sort((x, y) => x - y);
    const bh = Math.min(26, rowH * 0.5);
    ctx.strokeStyle = g.color; ctx.fillStyle = g.color;
    if (a.length === 1 || g.single) {
      ctx.lineWidth = 3; const x = F.xs(a[0]);
      ctx.beginPath(); ctx.moveTo(x, cy - bh / 2); ctx.lineTo(x, cy + bh / 2); ctx.stroke();
      ctx.font = `500 10.5px ${C.body}`; ctx.fillStyle = C.muted; ctx.textAlign = 'left';
      ctx.fillText('deterministic', Math.min(x + 6, F.R - 70), cy);
      return;
    }
    const q1 = q(a, .25), q2 = q(a, .5), q3 = q(a, .75);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(F.xs(a[0]), cy); ctx.lineTo(F.xs(q1), cy); ctx.moveTo(F.xs(q3), cy); ctx.lineTo(F.xs(a[a.length - 1]), cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(F.xs(a[0]), cy - bh / 4); ctx.lineTo(F.xs(a[0]), cy + bh / 4); ctx.moveTo(F.xs(a[a.length - 1]), cy - bh / 4); ctx.lineTo(F.xs(a[a.length - 1]), cy + bh / 4); ctx.stroke();
    ctx.globalAlpha = 0.18; ctx.fillRect(F.xs(q1), cy - bh / 2, Math.max(2, F.xs(q3) - F.xs(q1)), bh); ctx.globalAlpha = 1;
    ctx.strokeRect(F.xs(q1), cy - bh / 2, Math.max(2, F.xs(q3) - F.xs(q1)), bh);
    ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(F.xs(q2), cy - bh / 2); ctx.lineTo(F.xs(q2), cy + bh / 2); ctx.stroke();
    // individual runs as dots, jittered by index
    g.values.forEach((v, i) => {
      const jy = cy + bh / 2 + 6 + (i % 3) * 3;
      ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.arc(F.xs(v), jy, 2, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    });
  });
}

// Schedule (Gantt): one row per used van, windows as faint bars, service as blocks.
function drawGantt(cv, disp) {
  const inst = disp.inst;
  const used = disp.sol.routes.map((r, i) => ({ r, i })).filter(x => x.r.seq.length);
  const rowH = 30;
  cv.style.height = Math.max(90, used.length * rowH + 40) + 'px';
  const { ctx, w, h: hh } = setupCanvas(cv);
  const C = Theme.c;
  ctx.clearRect(0, 0, w, hh);
  if (!used.length) {
    ctx.fillStyle = C.muted; ctx.font = `500 12px ${C.body}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Build a plan to see the timetable', w / 2, hh / 2); return;
  }
  const t0 = inst.depot.open, t1 = Math.max(inst.depot.close, ...disp.scheds.map(s => s.end));
  const city = inst.kind === 'city';
  const F = chartFrame(ctx, w, hh, {
    xLo: t0, xHi: t1, yLo: 0, yHi: 1, yTicks: 0, xTicks: 6, xGrid: true,
    xFmt: v => city ? fmt.clockParts(v).hm.replace(':00', '') + fmt.clockParts(v).ap[0].toLowerCase() : Math.round(v),
    pad: { l: 46, r: 10, t: 6, b: 24 }
  });
  used.forEach(({ r, i }, row) => {
    const y = F.T + row * rowH + 4, col = Theme.route(i);
    const sc = disp.scheds[i];
    ctx.fillStyle = C.ink2; ctx.font = `700 11px ${C.body}`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText('Van ' + (i + 1), F.L - 6, y + 10);
    ctx.strokeStyle = col; ctx.globalAlpha = 0.35; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(F.xs(sc.start), y + 10); ctx.lineTo(F.xs(sc.end), y + 10); ctx.stroke(); ctx.globalAlpha = 1;
    for (const st of sc.stops) {
      const c = inst.customers[st.node - 1];
      ctx.fillStyle = col; ctx.globalAlpha = 0.16;
      ctx.fillRect(F.xs(c.ready), y + 15, Math.max(1, F.xs(c.due) - F.xs(c.ready)), 6);
      ctx.globalAlpha = 1;
      const bx = F.xs(st.begin), bw = Math.max(3, F.xs(st.end) - F.xs(st.begin));
      ctx.fillStyle = st.late > 0 ? C.late : col;
      ctx.fillRect(bx, y + 3, bw, 12);
      if (st.wait > 1) { ctx.strokeStyle = C.muted; ctx.setLineDash([2, 2]); ctx.beginPath(); ctx.moveTo(F.xs(st.arrive), y + 9); ctx.lineTo(bx, y + 9); ctx.stroke(); ctx.setLineDash([]); }
    }
  });
}
