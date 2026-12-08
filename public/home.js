// The Game, chapters one to three: the interactive figures (the payoff table, the two belief charts and the group-size chart).
// Loaded by /learn/the-game/, /learn/the-proof/ and /learn/why-groups-settle/. The homepage no longer loads this file.
// (The old homepage board animation lived here until Dec 7, 2026; nothing showed it any more. A copy is in backups/2026-12-07-deep-clean/.)
"use strict";
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/* =========================================================== the payoff lab */
(function lab() {
  const st = { S: 4, H: 1, L: 0, p: 0.5 };
  // Each page can set its own starting values on the sliders
  ["S", "H", "L", "p"].forEach((k) => { const i = document.getElementById("sl-" + k); if (i) st[k] = +i.defaultValue; });
  const defaults = { ...st };
  // Carry the reader's numbers between folders (per-tab convenience only)
  // Chapter I tells its story with the starting numbers, so it always opens on them.
  if (!document.querySelector("[data-fresh]")) try { const saved = JSON.parse(sessionStorage.getItem("stag-lab") || "null"); if (saved) Object.assign(st, saved); } catch {}
  ["S", "H", "L"].forEach((k) => { st[k] = Math.round(st[k]); });
  const save = () => { try { sessionStorage.setItem("stag-lab", JSON.stringify(st)); } catch {} };
  const $ = (id) => document.getElementById(id);
  const fmt = (v, d = 2) => (Math.round(v * 10 ** d) / 10 ** d).toString();
  const pct = (v) => (v * 100).toFixed(v > 0.99 && v < 1 ? 1 : 0) + "%";
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs = {}, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; return e; };

  ["S", "H", "L", "p"].forEach((k) => { const i = $("sl-" + k); if (!i) return; i.value = st[k]; i.oninput = () => { st[k] = +i.value; save(); render(); }; });
  $("reset")?.addEventListener("click", () => { Object.assign(st, defaults); save(); ["S", "H", "L", "p"].forEach((k) => { const i = $("sl-" + k); if (i) i.value = st[k]; }); render(); });

  const kind = () => {
    const { S, H, L } = st;
    if (S > H && H > L) return "stag";
    if (L >= H && S >= H) return "coop";   // stag is always at least as good: no dilemma
    if (H >= S) return "hare";             // hare always at least as good
    return "other";
  };
  const pstar = () => { const { S, H, L } = st; return S > L ? Math.min(1, Math.max(0, (H - L) / (S - L))) : 1; };

  /* ---- payoff matrix as an SVG board with best-response arrows */
  function drawMatrix() {
    const svg = $("matrix"); if (!svg) return;
    svg.innerHTML = "";
    const { S, H, L } = st, fg = css("--fg"), muted = css("--muted"), sq = css("--sq"), bg = css("--bg"), accent = css("--accent");
    const pay = [[[S, S], [L, H]], [[H, L], [H, H]]]; // [row A][col B] -> [A, B]; 0 = Stag, 1 = Hare
    const x0 = 130, y0 = 70, cw = 210, ch = 150;
    svg.setAttribute("viewBox", "0 0 560 400");
    const defs = el("defs"); const mk = el("marker", { id: "ah", viewBox: "0 0 10 10", refX: "8", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" });
    mk.appendChild(el("path", { d: "M0,0 L10,5 L0,10 z", fill: accent })); defs.appendChild(mk); svg.appendChild(defs);
    svg.appendChild(el("text", { x: x0 + cw, y: 20, "text-anchor": "middle", fill: muted, "font-family": "Cormorant Garamond, Georgia, serif", "font-size": 17, "font-style": "italic" }, "Your partner"));
    ["Stag", "Hare"].forEach((t, j) => svg.appendChild(el("text", { x: x0 + cw * j + cw / 2, y: 52, "text-anchor": "middle", fill: fg, "font-family": "Cormorant Garamond, Georgia, serif", "font-size": 20, "font-weight": 500 }, t)));
    svg.appendChild(el("text", { x: 34, y: y0 + ch + 6, "text-anchor": "middle", fill: muted, "font-family": "Cormorant Garamond, Georgia, serif", "font-size": 17, "font-style": "italic" }, "You"));
    ["Stag", "Hare"].forEach((t, i) => svg.appendChild(el("text", { x: x0 - 16, y: y0 + ch * i + ch / 2 + 6, "text-anchor": "end", fill: fg, "font-family": "Cormorant Garamond, Georgia, serif", "font-size": 20, "font-weight": 500 }, t)));
    const isNE = (i, j) => pay[i][j][0] >= pay[1 - i][j][0] && pay[i][j][1] >= pay[i][1 - j][1];
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const x = x0 + cw * j, y = y0 + ch * i;
      svg.appendChild(el("rect", { x, y, width: cw, height: ch, fill: (i + j) % 2 ? sq : bg, stroke: fg, "stroke-width": 1 }));
      // Two short lines per square, so nobody has to guess whose number is whose.
      [["You", pay[i][j][0], fg, -6], ["Partner", pay[i][j][1], muted, 34]].forEach(([who, v, c, dy]) => {
        const t = el("text", { x: x + cw / 2, y: y + ch / 2 + dy, "text-anchor": "middle", fill: c, "font-family": "Cormorant Garamond, Georgia, serif", "font-size": 24, "font-weight": 500 });
        t.append(el("tspan", { "font-style": "italic", "font-size": 25 }, who + "  "), el("tspan", { "font-size": 36 }, fmt(v, 1)));
        svg.appendChild(t);
      });
      if (isNE(i, j)) {
        svg.appendChild(el("rect", { x: x + 3, y: y + 3, width: cw - 6, height: ch - 6, fill: "none", stroke: css("--forest"), "stroke-width": 2 }));
        svg.appendChild(el("text", { x: x + cw - 14, y: y + 26, "text-anchor": "end", fill: css("--forest"), "font-family": "Cormorant Garamond, Georgia, serif", "font-size": 16, "font-style": "italic" }, "safe spot"));
      }
    }
    // Best-response arrows. Each sits on the wall between two squares, at its middle, in line with the numbers:
    // A's cross the wall between the rows, B's the wall between the columns. Placed this way no two ever cross.
    const reach = 28, arrow = (x1, y1, x2, y2) => svg.appendChild(el("line", { x1, y1, x2, y2, stroke: accent, "stroke-width": 2, "marker-end": "url(#ah)" }));
    for (let j = 0; j < 2; j++) {
      const a0 = pay[0][j][0], a1 = pay[1][j][0];
      if (a0 === a1) continue;
      const d = a0 > a1 ? -reach : reach, x = x0 + cw * j + cw / 2, y = y0 + ch;   // up toward Stag, or down toward Hare
      arrow(x, y - d, x, y + d);
    }
    for (let i = 0; i < 2; i++) {
      const b0 = pay[i][0][1], b1 = pay[i][1][1];
      if (b0 === b1) continue;
      const d = b0 > b1 ? -reach : reach, x = x0 + cw, y = y0 + ch * i + ch / 2;   // left toward Stag, or right toward Hare
      arrow(x - d, y, x + d, y);
    }
  }

  /* ---- chart: expected payoff vs belief p */
  function axes(svg, W, Hh, m, xTicks, yTicks, xLabel, yLabel, sx, sy) {
    const fg = css("--fg"), muted = css("--muted"), line = css("--line");
    for (const v of yTicks) { svg.appendChild(el("line", { x1: m.l, x2: W - m.r, y1: sy(v), y2: sy(v), stroke: line })); svg.appendChild(el("text", { x: m.l - 8, y: sy(v) + 4, "text-anchor": "end", fill: muted, "font-size": 11, "font-family": "Inter" }, v.label ?? v)); }
    for (const v of xTicks) svg.appendChild(el("text", { x: sx(v.v ?? v), y: Hh - m.b + 18, "text-anchor": "middle", fill: muted, "font-size": 11, "font-family": "Inter" }, v.label ?? v));
    svg.appendChild(el("line", { x1: m.l, x2: W - m.r, y1: Hh - m.b, y2: Hh - m.b, stroke: fg }));
    svg.appendChild(el("text", { x: (m.l + W - m.r) / 2, y: Hh - 4, "text-anchor": "middle", fill: muted, "font-size": 12, "font-family": "Inter" }, xLabel));
    svg.appendChild(el("text", { x: 12, y: (m.t + Hh - m.b) / 2, "text-anchor": "middle", fill: muted, "font-size": 12, "font-family": "Inter", transform: `rotate(-90 12 ${(m.t + Hh - m.b) / 2})` }, yLabel));
  }

  /* ---- labels that never touch a line
     A label is tried in a few places beside its own line and takes the nearest one that keeps clear of the other
     line, the grid, the labels already placed and the edges of the plot. Only the thin guide under the reader's own
     dot can still pass behind a label, and the paper-coloured edge round the letters stops it short of them. */
  const reach = (a, b, box) => {   // the gap between the straight line a-b and a box
    let gap = 1e9; const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2) || 1;
    for (let i = 0; i <= n; i++) {
      const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n;
      gap = Math.min(gap, Math.hypot(Math.max(box.x0 - x, 0, x - box.x1), Math.max(box.y0 - y, 0, y - box.y1)));
    }
    return gap;
  };
  const apart = (a, b) => Math.hypot(Math.max(a.x0 - b.x1, 0, b.x0 - a.x1), Math.max(a.y0 - b.y1, 0, b.y0 - a.y1));

  function drawBelief() {
    const svg = $("chart-belief"); if (!svg) return; svg.innerHTML = "";
    const W = (innerWidth < 600 ? 430 : 680), Hh = 366, m = { l: 56, r: 20, t: 24, b: 46 };
    svg.setAttribute("viewBox", `0 0 ${W} ${Hh}`);
    const { S, H, L, p } = st, ps = pstar(), tips = kind() === "stag";
    const ymax = Math.max(S, H, L, 1) * 1.15;
    const sx = (v) => m.l + v * (W - m.l - m.r), sy = (v) => Hh - m.b - (v / ymax) * (Hh - m.t - m.b);
    const fg = css("--fg"), muted = css("--muted"), accent = css("--accent"), sq = css("--sq"), bg = css("--bg");
    const plot = { x0: m.l, y0: m.t, x1: W - m.r, y1: Hh - m.b };
    if (tips) svg.appendChild(el("rect", { x: sx(ps), y: m.t, width: sx(1) - sx(ps), height: Hh - m.b - m.t, fill: sq }));
    const yt = []; const stepY = ymax > 8 ? 2 : 1; for (let v = 0; v <= ymax; v += stepY) yt.push(v);
    axes(svg, W, Hh, m, [0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: Math.round(v * 100) + "%" })), yt, "How sure you are that your partner hunts the stag", "Days of food, on average", sx, sy);
    const stagLine = [[sx(0), sy(L)], [sx(1), sy(S)]], hareLine = [[sx(0), sy(H)], [sx(1), sy(H)]];
    svg.appendChild(el("line", { x1: sx(0), y1: sy(L), x2: sx(1), y2: sy(S), stroke: accent, "stroke-width": 2.5 }));
    svg.appendChild(el("line", { x1: sx(0), y1: sy(H), x2: sx(1), y2: sy(H), stroke: fg, "stroke-width": 2.5 }));
    if (tips) {
      svg.appendChild(el("line", { x1: sx(ps), x2: sx(ps), y1: m.t, y2: Hh - m.b, stroke: fg, "stroke-dasharray": "4 4" }));
      // The tipping point is named above the plot, over its own dashed line, where no line or grid ever runs.
      // Near either edge it stays inside the plot's width, so it is never cut off.
      const tip = svg.appendChild(el("text", { y: m.t - 7, "text-anchor": "middle", fill: fg, "font-size": 12, "font-family": "Inter" }, `tipping point ${pct(ps)}`));
      const tw = tip.getComputedTextLength() || 104;
      tip.setAttribute("x", Math.max(m.l + tw / 2, Math.min(W - m.r - tw / 2, sx(ps))));
      svg.appendChild(el("circle", { cx: sx(ps), cy: sy(H), r: 4.5, fill: bg, stroke: fg, "stroke-width": 2 }));
    }
    const es = p * S + (1 - p) * L;
    svg.appendChild(el("line", { x1: sx(p), x2: sx(p), y1: sy(Math.max(es, H)), y2: Hh - m.b, stroke: muted, "stroke-width": 1 }));
    svg.appendChild(el("circle", { cx: sx(p), cy: sy(es), r: 5.5, fill: accent }));
    svg.appendChild(el("circle", { cx: sx(p), cy: sy(H), r: 5.5, fill: fg }));
    // The two line labels go on last, so the reader's guide passes behind them. Each starts at its own end of its
    // line, just above it, and moves only as far as it must: a little higher, under the line, or along it.
    const placed = [];
    const name = (text, color, own, other, fromRight, gap, desc) => {
      const t = svg.appendChild(el("text", { fill: color, "font-size": 13, "font-family": "Inter", "font-weight": 600, "stroke-width": 5, "stroke-linejoin": "round", "paint-order": "stroke" }, text));
      const tw = t.getComputedTextLength() || text.length * 7.2, asc = 10;
      const yAt = (x) => own[0][1] + (own[1][1] - own[0][1]) * (x - own[0][0]) / (own[1][0] - own[0][0]);
      const end = fromRight ? sx(0.97) - tw : sx(0) + 6;
      const xs = [end]; if (tips) xs.push(sx(ps) - 8 - tw, sx(ps) + 8);
      for (let d = 12; d < plot.x1 - plot.x0; d += 12) xs.push(fromRight ? end - d : end + d);
      let best = null;
      for (const x of xs) {
        if (x < plot.x0 + 4 || x + tw > plot.x1 - 2) continue;
        for (const above of [true, false]) for (const lift of [0, 4, 8, 12, 16, 20]) {
          const cost = Math.abs(x - end) + (above ? 0 : 150) + lift * 2;   // above its line reads best, so it would sooner slide along than drop below
          if (best && cost >= best.cost) continue;
          const y = above ? Math.min(yAt(x), yAt(x + tw)) - gap - desc - lift : Math.max(yAt(x), yAt(x + tw)) + gap + asc + lift;
          const box = { x0: x, y0: y - asc, x1: x + tw, y1: y + desc };
          if (box.y0 < plot.y0 + 3 || box.y1 > plot.y1 - 4) continue;                    // inside the plot
          if (yt.some((v) => sy(v) > box.y0 - 2.5 && sy(v) < box.y1 + 2.5)) continue;    // off the grid lines
          if (reach(other[0], other[1], box) < 9.5) continue;                            // clear of the other line and its dot
          if (tips && reach([sx(ps), m.t], [sx(ps), Hh - m.b], box) < 6) continue;       // clear of the dashed line
          if (placed.some((b) => apart(b, box) < 6)) continue;                           // clear of the other label
          best = { x, y, box, cost };
        }
      }
      if (!best) { const y = Math.min(yAt(end), yAt(end + tw)) - gap - desc; best = { x: end, y, box: { x0: end, y0: y - asc, x1: end + tw, y1: y + desc } }; }
      t.setAttribute("x", best.x); t.setAttribute("y", best.y);
      t.setAttribute("stroke", tips && best.box.x0 >= sx(ps) ? sq : bg);   // the paper behind it: the shaded side or the plain one
      placed.push(best.box);
    };
    name("Hunt the stag", accent, stagLine, hareLine, true, 11, 3);
    name("Take a hare", fg, hareLine, stagLine, false, 10, 0);
    if (!$("out-es")) return;
    $("out-es").textContent = fmt(es); $("out-eh").textContent = fmt(H);
    $("out-best").textContent = Math.abs(es - H) < 1e-9 ? "Either one" : es > H ? "Hunt the stag" : "Hunt the hare";
  }

  /* ---- chart: population dynamics (who's left hunting stag over time) */
  function drawDynamics() {
    const svg = $("chart-dyn"); if (!svg) return; svg.innerHTML = "";
    const W = (innerWidth < 600 ? 430 : 680), Hh = 248, m = { l: 56, r: 20, t: 20, b: 64 };
    svg.setAttribute("viewBox", `0 0 ${W} ${Hh}`);
    const { S, H, L } = st, ps = pstar(), k = kind();
    const g = (x) => x * (1 - x) * (x * S + (1 - x) * L - H);
    let gmax = 0; for (let i = 0; i <= 200; i++) gmax = Math.max(gmax, Math.abs(g(i / 200)));
    gmax = gmax || 1;
    const sx = (v) => m.l + v * (W - m.l - m.r), mid = (m.t + Hh - m.b) / 2, sy = (v) => mid - (v / gmax) * ((Hh - m.t - m.b) / 2);
    const fg = css("--fg"), muted = css("--muted"), accent = css("--accent"), bg = css("--bg");
    svg.appendChild(el("line", { x1: m.l, x2: W - m.r, y1: mid, y2: mid, stroke: fg }));
    [0, 0.25, 0.5, 0.75, 1].forEach((v) => svg.appendChild(el("text", { x: sx(v), y: Hh - m.b + 36, "text-anchor": "middle", fill: muted, "font-size": 11, "font-family": "Inter" }, Math.round(v * 100) + "%")));
    svg.appendChild(el("text", { x: (m.l + W - m.r) / 2, y: Hh - 4, "text-anchor": "middle", fill: muted, "font-size": 12, "font-family": "Inter" }, "Share of the crowd hunting the stag"));
    svg.appendChild(el("text", { x: m.l - 8, y: m.t + 10, "text-anchor": "end", fill: muted, "font-size": 11, "font-family": "Inter" }, "grows"));
    svg.appendChild(el("text", { x: m.l - 8, y: Hh - m.b - 4, "text-anchor": "end", fill: muted, "font-size": 11, "font-family": "Inter" }, "shrinks"));
    let d = ""; for (let i = 0; i <= 200; i++) { const x = i / 200; d += (i ? "L" : "M") + sx(x).toFixed(1) + "," + sy(g(x)).toFixed(1); }
    svg.appendChild(el("path", { d, fill: "none", stroke: accent, "stroke-width": 2.5 }));
    // Flow arrows: which way the share moves. They have a row of their own under the plot, above the scale,
    // because the curve can reach anywhere inside the plot and would run through them there.
    for (let i = 1; i < 20; i++) {
      const x = i / 20; if (k === "stag" && Math.abs(x - ps) < 0.03) continue;
      const dir = Math.sign(g(x)); if (!dir) continue;
      const cx = sx(x), y = Hh - m.b + 14;
      svg.appendChild(el("path", { d: `M${cx - 5 * dir},${y - 4} L${cx + 5 * dir},${y} L${cx - 5 * dir},${y + 4}`, fill: "none", stroke: muted, "stroke-width": 1.5 }));
    }
    const dot = (x, stable) => svg.appendChild(el("circle", { cx: sx(x), cy: mid, r: 6.5, fill: stable ? fg : bg, stroke: fg, "stroke-width": 2 }));
    if (k === "stag") { dot(0, true); dot(1, true); dot(ps, false);
      // The label sits beside the hollow dot, above the axis and above the curve, so the curve never runs through the words.
      // Left of the dot the curve dips below the axis, so that side is used whenever the words fit there.
      const tip = svg.appendChild(el("text", { fill: fg, "font-size": 12, "font-family": "Inter" }, `tipping point ${pct(ps)}`));
      const tw = tip.getComputedTextLength() || 104, left = sx(ps) - 10 - tw >= 2, from = left ? sx(ps) - 10 - tw : sx(ps) + 10;
      let top = mid; for (let x = from; x <= from + tw; x += 4) top = Math.min(top, sy(g((x - m.l) / (W - m.l - m.r))));
      tip.setAttribute("text-anchor", left ? "end" : "start"); tip.setAttribute("x", left ? from + tw : from); tip.setAttribute("y", top - 14); }
    else if (k === "hare") { dot(0, true); dot(1, false); }
    else { dot(0, false); dot(1, true); }
  }

  /* ---- chart: trust needed per person as the group grows */
  function drawGroup() {
    const svg = $("chart-n"); if (!svg) return; svg.innerHTML = "";
    const W = (innerWidth < 600 ? 430 : 680), Hh = 350, m = { l: 56, r: 20, t: 50, b: 46 };
    svg.setAttribute("viewBox", `0 0 ${W} ${Hh}`);
    const ps = pstar(), ns = []; for (let n = 2; n <= 20; n++) ns.push(n);
    const lo = Math.min(0.5, Math.floor(ps * 10) / 10);
    const fg = css("--fg"), muted = css("--muted"), accent = css("--accent");
    // A number over a bar can be as wide as "100.0%". Where each bar's share of the width is narrower than that
    // (phones), the number ends at its own bar's right edge: it then sits over the shorter bars to its left and never
    // over the taller one to its right. The bars start a little in from the axis, so the first number has room too.
    const probe = svg.appendChild(el("text", { "font-size": 10.5, "font-family": "Inter" }, "100.0%"));
    const wide = probe.getComputedTextLength() || 36; probe.remove();
    const pw = W - m.l - m.r, tight = wide / 2 + 3 > (pw / ns.length) * 0.68;
    const pad = tight ? Math.max(0, (wide + 2 - 0.82 * pw / ns.length) / (1 - 0.82 / ns.length)) : 0;
    const bw = (pw - pad) / ns.length;
    const sx = (i) => m.l + pad + i * bw, sy = (v) => Hh - m.b - ((v - lo) / (1 - lo)) * (Hh - m.t - m.b);
    const yt = []; for (let v = lo; v <= 1.0001; v += 0.1) yt.push({ v: +v.toFixed(1), label: Math.round(v * 100) + "%" });
    yt.forEach((t) => (t.valueOf = () => t.v));
    for (const t of yt) { svg.appendChild(el("line", { x1: m.l, x2: W - m.r, y1: sy(t.v), y2: sy(t.v), stroke: css("--line") })); svg.appendChild(el("text", { x: m.l - 8, y: sy(t.v) + 4, "text-anchor": "end", fill: muted, "font-size": 11, "font-family": "Inter" }, t.label)); }
    ns.forEach((n, i) => {
      const q = Math.pow(ps, 1 / (n - 1));
      svg.appendChild(el("rect", { x: sx(i) + bw * 0.18, y: sy(q), width: bw * 0.64, height: Math.max(0, Hh - m.b - sy(q)), fill: n === 2 ? accent : fg }));
      if (n === 2 || n === 5 || n === 10 || n === 15 || n === 20) {
        let y = sy(q) - 6;
        // A number never sits on a grid line: where one would run through it, it rests just above that line.
        for (const t of yt) { const gy = sy(t.v); if (gy > y - 10.5 && gy < y + 2.5) y = gy - 3.5; }
        svg.appendChild(el("text", { x: tight ? sx(i) + bw * 0.82 : sx(i) + bw / 2, y, "text-anchor": tight ? "end" : "middle", fill: fg, "font-size": 10.5, "font-family": "Inter" }, (q * 100).toFixed(1) + "%"));
      }
      svg.appendChild(el("text", { x: sx(i) + bw / 2, y: Hh - m.b + 16, "text-anchor": "middle", fill: muted, "font-size": 10.5, "font-family": "Inter" }, n));
    });
    svg.appendChild(el("line", { x1: m.l, x2: W - m.r, y1: Hh - m.b, y2: Hh - m.b, stroke: fg }));
    svg.appendChild(el("text", { x: (m.l + W - m.r) / 2, y: Hh - 4, "text-anchor": "middle", fill: muted, "font-size": 12, "font-family": "Inter" }, "Number of hunters who must all show up"));
    svg.appendChild(el("text", { x: 12, y: (m.t + Hh - m.b) / 2, "text-anchor": "middle", fill: muted, "font-size": 12, "font-family": "Inter", transform: `rotate(-90 12 ${(m.t + Hh - m.b) / 2})` }, "How reliable each must be"));
  }

  function render() {
    const { S, H, L } = st, ps = pstar(), k = kind();
    ["S", "H", "L", "p"].forEach((key) => { const o = $("o-" + key); if (o) o.textContent = key === "p" ? pct(st.p) : fmt(st[key], 1); });
    document.querySelectorAll("[data-bind]").forEach((n) => {
      const b = n.dataset.bind;
      const val = { S, H, L, ps: fmt(ps), pspct: pct(ps), lossHH: fmt(H - L, 1), lossSS: fmt(S - H, 1), prodHH: fmt((H - L) ** 2, 2), prodSS: fmt((S - H) ** 2, 2),
        n5: pct(Math.pow(ps, 1 / 4)), n10: pct(Math.pow(ps, 1 / 9)), n15: pct(Math.pow(ps, 1 / 14)), mixed: fmt(H, 1) }[b];
      if (val !== undefined) n.textContent = typeof val === "number" ? fmt(val, 1) : val;
    });
    const w = $("lab-warn");
    if (w) w.textContent = k === "stag" ? "" : k === "hare" ? "When a hare feeds you as long as your share of the stag, there is no reason to risk it. Everyone takes a hare." : k === "coop" ? "When the stag alone pays as much as a hare, there is no risk. Everyone hunts the stag." : "Not a stag hunt with these numbers.";
    const rd = $("rd-verdict");
    if (rd) rd.textContent = k !== "stag" ? "–" : (H - L) > (S - H) ? "the hare hunt is harder to break, so groups drift toward playing it safe" : (H - L) < (S - H) ? "the stag hunt is both better and harder to break" : "they're exactly as hard to break";
    drawMatrix(); drawBelief(); drawDynamics(); drawGroup();
  }
  render();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", render);
  // The drawings carry their colours, so they are drawn again when the reader picks another page colour in Reading help.
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ["data-a11y-theme"] });
  document.fonts && document.fonts.ready.then(render);
})();

;(function(){var n=document.querySelector("header nav.toc"),a=n&&n.querySelector("a.on");if(a&&n.scrollWidth>n.clientWidth){var r=a.getBoundingClientRect(),q=n.getBoundingClientRect();n.scrollLeft+=r.left-q.left-(q.width-r.width)/2;}})();
