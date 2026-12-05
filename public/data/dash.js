/* Dec 3: the Stag Hunt Data example dashboard on /data.
   Everything here is SIMULATED: a seeded random model of what the data could look like at scale.
   No real deal, member or company is in it. The page says so above and inside the dashboard. */
(function () {
  var root = document.getElementById("dash"); if (!root) return;

  /* ---------------- tooltip ---------------- */
  var tip = document.createElement("div"); tip.className = "dtip"; tip.hidden = true; document.body.appendChild(tip);
  function showTip(e, html) { tip.innerHTML = html; tip.hidden = false; var x = e.clientX + 14, y = e.clientY + 14, r = tip.getBoundingClientRect();
    if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14; if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 14; tip.style.left = x + "px"; tip.style.top = y + "px"; }
  root.addEventListener("mousemove", function (e) { var t = e.target.closest("[data-tip]"); if (t) showTip(e, t.getAttribute("data-tip")); else tip.hidden = true; });
  root.addEventListener("mouseleave", function () { tip.hidden = true; });

  // Drawn once, then again whenever Reading help changes the theme, so the colours follow it.
  draw();
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-a11y-theme"] });

  function draw() {
    // The colours live in the page's styles (.dash{--d-…}). The second value is the light theme, used if a style is missing.
    var css = getComputedStyle(root), c = function (name, light) { return css.getPropertyValue(name).trim() || light; };
    var BLUE = c("--d-blue", "#2E5AAC"), GOLD = c("--d-gold", "#B3832B"), GREEN = c("--d-green", "#0F8F6E"), MID = c("--d-mid", "#F1EEE8"), SELF = c("--d-self", "#E9E4DA"),
      GRID = c("--d-grid", "#E7E1D6"), INK = c("--fg", "#1B2233"), FAINT = c("--faint", "#8C8E98"), SURF = c("--panel", "#FFFFFF");
    // seeded random numbers, so every visitor sees the same example
    var seed = 20270101; function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    function gauss() { var u = rnd() || 1e-9, v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
    var fmt = function (n) { return Math.round(n).toLocaleString("en-US"); };
    var pct = function (x, d) { return (100 * x).toFixed(d == null ? 1 : d) + "%"; };
    var sgn = function (x, s) { return (x > 0 ? "+" : x < 0 ? "−" : "") + s(Math.abs(x)); };
    function el(tag, attrs, kids) { var s = "<" + tag; for (var k in attrs) s += " " + k + '="' + attrs[k] + '"'; return s + ">" + (kids || "") + "</" + tag + ">"; }
    function mix(a, b, t) { var p = function (h, i) { return parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16); };
      return "#" + [0, 1, 2].map(function (i) { return ("0" + Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16)).slice(-2); }).join(""); }
    function div(z) { var t = Math.max(-1, Math.min(1, z / 2.5)); return t < 0 ? mix(MID, BLUE, -t) : mix(MID, GOLD, t); } // blue ← gray → gold

    /* ---------------- the simulated world ---------------- */
    var SECT = ["AI infrastructure", "AI applications", "Nuclear", "Fusion", "Climate", "Grid & storage", "Bio", "Health care", "Fintech", "Defense", "Space", "Robotics", "Developer tools", "Consumer"];
    var S = SECT.length, SEAS = 12, seasonName = function (i) { return ["Winter", "Spring", "Summer", "Fall"][i % 4].slice(0, 3) + " Y" + (1 + Math.floor(i / 4)); };
    var base = [9.5, 13, 3.2, 1.4, 7.5, 5.2, 8.4, 9.1, 10.5, 4.6, 2.9, 5.3, 8.1, 11.2];
    var drift = [0.09, 0.05, 0.11, 0.13, 0.02, 0.06, -0.01, 0.0, -0.03, 0.08, 0.07, 0.06, -0.02, -0.05];
    var flow = [], yes = [], total = [];
    for (var s = 0; s < S; s++) { flow.push([]); yes.push([]); var lvl = Math.log(base[s]), y = 0.22 + 0.1 * rnd(); for (var t = 0; t < SEAS; t++) {
      lvl += drift[s] + 0.07 * gauss() + 0.04 * Math.sin(t * 1.57 + s); flow[s].push(Math.exp(lvl) * 1000 * (0.55 + 0.045 * t));
      y = Math.max(0.08, Math.min(0.55, y + 0.012 * drift[s] * 10 + 0.018 * gauss())); yes[s].push(y); } }
    for (var t2 = 0; t2 < SEAS; t2++) { var sum = 0; for (var s2 = 0; s2 < S; s2++) sum += flow[s2][t2]; total.push(sum); }
    var share = flow.map(function (r) { return r.map(function (v, t) { return v / total[t]; }); });
    // z-score of each season's change in share, against that sector's own history
    var zs = share.map(function (r) { var d = r.map(function (v, t) { return t ? Math.log(v / r[t - 1]) : 0; }).slice(1);
      var m = d.reduce(function (a, b) { return a + b; }, 0) / d.length, sd = Math.sqrt(d.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / d.length) || 1;
      return [0].concat(d.map(function (x) { return (x - m) / sd * 0.9 + m / sd * 1.6; })); });
    var L = SEAS - 1;
    var deals = total[L], dealsPrev = total[L - 1];
    var weeks = 156, wk = [], lvlw = Math.log(2400);
    for (var w = 0; w < weeks; w++) { lvlw += 0.0105 + 0.045 * gauss(); var seasonal = 1 + 0.08 * Math.sin(2 * Math.PI * (w / 52) - 1.2); wk.push(Math.exp(lvlw) * seasonal * (w % 52 > 49 ? 0.62 : 1)); }

    /* ---------------- pieces ---------------- */
    function spark(vals, w, h, col) { var mn = Math.min.apply(0, vals), mx = Math.max.apply(0, vals), d = vals.map(function (v, i) {
        return (i ? "L" : "M") + (i * (w - 2) / (vals.length - 1) + 1).toFixed(1) + " " + (h - 2 - (v - mn) / (mx - mn || 1) * (h - 4)).toFixed(1); }).join("");
      return el("svg", { viewBox: "0 0 " + w + " " + h, width: w, height: h, "aria-hidden": "true" }, el("path", { d: d, fill: "none", stroke: col || BLUE, "stroke-width": 1.6, "stroke-linejoin": "round" })); }
    function panel(title, sub, body, wide, foot) { return '<div class="dp' + (wide ? " wide" : "") + '"><div class="dh"><h3>' + title + "</h3>" + (sub ? '<div class="dsub">' + sub + "</div>" : "") + "</div>" + body + (foot ? '<div class="dfoot">' + foot + "</div>" : "") + "</div>"; }

    // 1. KPI tiles
    var members = 41870, ic = 0.214, hitTop = 0.214, hitBase = 0.069;
    var medYes = yes.map(function (r) { return r[L]; }).sort()[Math.floor(S / 2)];
    var disp = Math.sqrt(yes.reduce(function (a, r) { return a + Math.pow(r[L] - medYes, 2); }, 0) / S);
    var tiles = [
      ["Deals shared this season", fmt(deals), sgn(deals / dealsPrev - 1, function (x) { return pct(x); }) + " vs last season", total],
      ["Members active", fmt(members), "+8.9% vs last season", total.map(function (v, i) { return v * (0.9 + 0.01 * i); })],
      ["Median yes rate", pct(medYes), "Share of members who said yes", yes[0].map(function (_, t) { return yes.map(function (r) { return r[t]; }).sort()[7]; })],
      ["Sector dispersion", (100 * disp).toFixed(1) + " pts", "Spread of yes rates across sectors", total.map(function (_, t) { return 0.04 + 0.02 * Math.sin(t) + 0.004 * t; })],
      ["Signal IC", ic.toFixed(2), "Rank correlation: yes rate vs next round", [0.11, 0.13, 0.15, 0.14, 0.17, 0.18, 0.18, 0.2, 0.19, 0.2, 0.21, 0.214]],
      ["Top-decile lift", (hitTop / hitBase).toFixed(1) + "×", "Next-round rate vs all deals", [2.1, 2.3, 2.2, 2.5, 2.6, 2.7, 2.9, 2.8, 3.0, 3.0, 3.1, 3.1]],
    ];
    var kpi = '<div class="kpis">' + tiles.map(function (k) { return '<div class="kpi"><div class="kl">' + k[0] + '</div><div class="kv">' + k[1] + '</div><div class="kd">' + k[2] + "</div>" + spark(k[3], 120, 26) + "</div>"; }).join("") + "</div>";

    // 2. Deal flow with 13-week mean and ±2σ band
    var W = 960, H = 260, P = { l: 52, r: 16, t: 14, b: 28 }, iw = W - P.l - P.r, ih = H - P.t - P.b;
    var ma = [], up = [], lo = []; for (var i = 0; i < weeks; i++) { var a = wk.slice(Math.max(0, i - 12), i + 1), m2 = a.reduce(function (x, y) { return x + y; }, 0) / a.length,
      sd2 = Math.sqrt(a.reduce(function (x, y) { return x + (y - m2) * (y - m2); }, 0) / a.length); ma.push(m2); up.push(m2 + 2 * sd2); lo.push(Math.max(0, m2 - 2 * sd2)); }
    var ymax = Math.max.apply(0, up.concat(wk)) * 1.05, X = function (i) { return P.l + i * iw / (weeks - 1); }, Y = function (v) { return P.t + ih - v / ymax * ih; };
    var line = function (arr) { return arr.map(function (v, i) { return (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1); }).join(""); };
    var band = line(up) + lo.slice().reverse().map(function (v, j) { return "L" + X(weeks - 1 - j).toFixed(1) + " " + Y(v).toFixed(1); }).join("") + "Z";
    var g = ""; for (var k = 0; k <= 4; k++) { var v = ymax * k / 4; g += el("line", { x1: P.l, x2: W - P.r, y1: Y(v), y2: Y(v), stroke: GRID, "stroke-width": 1 }) + el("text", { x: P.l - 8, y: Y(v) + 4, "text-anchor": "end", class: "ax" }, fmt(v)); }
    for (var yy = 0; yy < 3; yy++) g += el("text", { x: X(yy * 52 + 26), y: H - 8, "text-anchor": "middle", class: "ax" }, "Year " + (yy + 1));
    var hits = ""; for (var h2 = 0; h2 < weeks; h2++) { var z = (wk[h2] - ma[h2]) / ((up[h2] - ma[h2]) / 2 || 1);
      hits += el("rect", { x: X(h2) - iw / weeks / 2, y: P.t, width: iw / weeks, height: ih, fill: "transparent", "data-tip": "<b>Week " + (h2 + 1) + "</b><br>" + fmt(wk[h2]) + " deals<br>13-week mean " + fmt(ma[h2]) + "<br>z " + z.toFixed(2) }); }
    var out = []; for (var o = 13; o < weeks; o++) if (wk[o] > up[o] || wk[o] < lo[o]) out.push(o);
    var flowSvg = el("svg", { viewBox: "0 0 " + W + " " + H, class: "dsvg", role: "img", "aria-label": "Weekly deals shared over three years, with a 13-week mean and a two standard deviation band" },
      g + el("path", { d: band, fill: BLUE, "fill-opacity": 0.1 }) + el("path", { d: line(ma), fill: "none", stroke: GOLD, "stroke-width": 2 }) +
      el("path", { d: line(wk), fill: "none", stroke: BLUE, "stroke-width": 1.5, "stroke-linejoin": "round" }) +
      out.map(function (o) { return el("circle", { cx: X(o), cy: Y(wk[o]), r: 4, fill: SURF, stroke: BLUE, "stroke-width": 2 }); }).join("") + hits);
    var legend2 = '<div class="dleg"><span><i style="background:' + BLUE + '"></i>Weekly deals</span><span><i style="background:' + GOLD + '"></i>13-week mean</span><span><i class="band"></i>±2σ band</span><span><i class="ring"></i>Outside the band (' + out.length + ")</span></div>";

    // 3. Momentum heatmap: z-score of share change, sector × season
    var cw = 50, ch = 24, hx = 132, hy = 22, HW = hx + SEAS * cw, HH = hy + S * ch + 4;
    var order = SECT.map(function (_, s) { return s; }).sort(function (a, b) { return zs[b][L] - zs[a][L]; });
    var cells = "";
    order.forEach(function (s, r) { cells += el("text", { x: hx - 8, y: hy + r * ch + ch / 2 + 4, "text-anchor": "end", class: "ax ink" }, SECT[s]);
      for (var t = 1; t < SEAS; t++) { var zz = zs[s][t];
        cells += el("rect", { x: hx + (t - 1) * cw + 1, y: hy + r * ch + 1, width: cw - 2, height: ch - 2, rx: 2, fill: div(zz), "data-tip": "<b>" + SECT[s] + "</b> · " + seasonName(t) + "<br>Share " + pct(share[s][t]) + "<br>z " + zz.toFixed(2) });
        if (Math.abs(zz) >= 1.8) cells += el("text", { x: hx + (t - 1) * cw + cw / 2, y: hy + r * ch + ch / 2 + 4, "text-anchor": "middle", class: "cell" + (Math.abs(zz) > 2.1 ? " on" : "") }, zz.toFixed(1)); } });
    for (var t3 = 1; t3 < SEAS; t3++) cells += el("text", { x: hx + (t3 - 1) * cw + cw / 2, y: 14, "text-anchor": "middle", class: "ax" }, seasonName(t3));
    var heat = el("svg", { viewBox: "0 0 " + (hx + (SEAS - 1) * cw + 4) + " " + HH, class: "dsvg", role: "img", "aria-label": "Heatmap of sector momentum by season" }, cells);
    var heatLeg = '<div class="dleg grad"><span>Falling</span><i style="background:linear-gradient(90deg,' + BLUE + ',' + MID + ',' + GOLD + ')"></i><span>Rising</span><span class="faint">z-score of the change in each sector\'s share of deals, against its own history</span></div>';

    // 4. Sector rotation: relative strength vs momentum, 4-season tails
    var RW = 460, RH = 380, rp = 40, rs = [], rm = [];
    SECT.forEach(function (_, s) { var tail = []; for (var t = L - 3; t <= L; t++) { var rsv = 100 * share[s][t] / (share[s].slice(0, t + 1).reduce(function (a, b) { return a + b; }, 0) / (t + 1));
        var mom = 100 + 100 * Math.log(share[s][t] / share[s][t - 1]); tail.push([rsv, mom]); } rs.push(tail); });
    var all = [].concat.apply([], rs), xr = [Math.min.apply(0, all.map(function (p) { return p[0]; })), Math.max.apply(0, all.map(function (p) { return p[0]; }))],
      yr = [Math.min.apply(0, all.map(function (p) { return p[1]; })), Math.max.apply(0, all.map(function (p) { return p[1]; }))];
    var xs = Math.max(100 - xr[0], xr[1] - 100) * 1.12, ysp = Math.max(100 - yr[0], yr[1] - 100) * 1.12;
    var RX = function (v) { return rp + (v - (100 - xs)) / (2 * xs) * (RW - 2 * rp); }, RY = function (v) { return RH - rp - (v - (100 - ysp)) / (2 * ysp) * (RH - 2 * rp); };
    var rr = el("rect", { x: RX(100), y: rp, width: RX(100 + xs) - RX(100), height: RY(100) - rp, fill: GOLD, "fill-opacity": 0.06 }) + el("rect", { x: rp, y: RY(100), width: RX(100) - rp, height: RH - rp - RY(100), fill: BLUE, "fill-opacity": 0.06 }) +
      el("line", { x1: RX(100), x2: RX(100), y1: rp, y2: RH - rp, stroke: GRID }) + el("line", { x1: rp, x2: RW - rp, y1: RY(100), y2: RY(100), stroke: GRID }) +
      el("text", { x: RW - rp - 4, y: rp + 14, "text-anchor": "end", class: "q" }, "Leading") + el("text", { x: RW - rp - 4, y: RH - rp - 6, "text-anchor": "end", class: "q" }, "Weakening") +
      el("text", { x: rp + 4, y: RH - rp - 6, class: "q" }, "Lagging") + el("text", { x: rp + 4, y: rp + 14, class: "q" }, "Improving") +
      el("text", { x: RW / 2, y: RH - 10, "text-anchor": "middle", class: "ax" }, "Relative strength →") + el("text", { x: 14, y: RH / 2, "text-anchor": "middle", class: "ax", transform: "rotate(-90 14 " + RH / 2 + ")" }, "Momentum →");
    var labelled = order.slice(0, 3).concat(order.slice(-2));
    rs.forEach(function (tail, s) { var col = labelled.indexOf(s) >= 0 ? (zs[s][L] > 0 ? GOLD : BLUE) : FAINT;
      rr += el("path", { d: tail.map(function (p, i) { return (i ? "L" : "M") + RX(p[0]).toFixed(1) + " " + RY(p[1]).toFixed(1); }).join(""), fill: "none", stroke: col, "stroke-width": 1.5, "stroke-opacity": 0.55 });
      var hp = tail[tail.length - 1]; rr += el("circle", { cx: RX(hp[0]), cy: RY(hp[1]), r: 5, fill: col, stroke: SURF, "stroke-width": 2, "data-tip": "<b>" + SECT[s] + "</b><br>Relative strength " + hp[0].toFixed(0) + "<br>Momentum " + hp[1].toFixed(0) });
      if (labelled.indexOf(s) >= 0) rr += el("text", { x: RX(hp[0]) + 8, y: RY(hp[1]) + 4, class: "lbl" }, SECT[s]); });
    var rot = el("svg", { viewBox: "0 0 " + RW + " " + RH, class: "dsvg", role: "img", "aria-label": "Sector rotation chart" }, rr);

    // 5. Correlation of seasonal deal-flow changes between sectors
    var C = 10, ret = flow.slice(0, C).map(function (r) { return r.slice(1).map(function (v, t) { return Math.log(v / r[t]); }); });
    function corr(a, b) { var ma2 = a.reduce(function (x, y) { return x + y; }) / a.length, mb = b.reduce(function (x, y) { return x + y; }) / b.length, n = 0, da = 0, db = 0;
      for (var i = 0; i < a.length; i++) { n += (a[i] - ma2) * (b[i] - mb); da += (a[i] - ma2) * (a[i] - ma2); db += (b[i] - mb) * (b[i] - mb); } return n / Math.sqrt(da * db); }
    var cc = 30, cx0 = 128, cy0 = 8, cm = "";
    for (var a2 = 0; a2 < C; a2++) { cm += el("text", { x: cx0 - 8, y: cy0 + a2 * cc + cc / 2 + 4, "text-anchor": "end", class: "ax ink" }, SECT[a2]);
      for (var b2 = 0; b2 < C; b2++) { var r2 = a2 === b2 ? 1 : corr(ret[a2], ret[b2]);
        cm += el("rect", { x: cx0 + b2 * cc + 1, y: cy0 + a2 * cc + 1, width: cc - 2, height: cc - 2, rx: 2, fill: a2 === b2 ? SELF : div(r2 * 2.5), "data-tip": "<b>" + SECT[a2] + "</b> × <b>" + SECT[b2] + "</b><br>ρ = " + r2.toFixed(2) }); } }
    for (var b3 = 0; b3 < C; b3++) cm += el("text", { x: cx0 + b3 * cc + cc / 2, y: cy0 + C * cc + 12, "text-anchor": "end", class: "ax", transform: "rotate(-45 " + (cx0 + b3 * cc + cc / 2) + " " + (cy0 + C * cc + 12) + ")" }, ["AI infra", "AI apps", "Nuclear", "Fusion", "Climate", "Grid", "Bio", "Health", "Fintech", "Defense"][b3]);
    var corrSvg = el("svg", { viewBox: "0 0 " + (cx0 + C * cc + 6) + " " + (cy0 + C * cc + 74), class: "dsvg", role: "img", "aria-label": "Correlation matrix of sector deal flow" }, cm);

    // 6. Calibration: yes-rate decile vs share that raised a next round within 18 months
    var dec = []; for (var d = 0; d < 10; d++) { var p = 0.028 + 0.0205 * d + 0.0015 * d * d + 0.006 * gauss(), n2 = 12000 + Math.round(900 * rnd()); dec.push([p, 1.96 * Math.sqrt(p * (1 - p) / n2) * 2.5, n2]); }
    var KW = 460, KH = 300, kp = { l: 46, r: 12, t: 14, b: 40 }, kiw = KW - kp.l - kp.r, kih = KH - kp.t - kp.b, kmax = 0.36;
    var KY = function (v) { return kp.t + kih - v / kmax * kih; }, bw = kiw / 10;
    var ks = ""; for (var k2 = 0; k2 <= 3; k2++) { var v2 = 0.12 * k2; ks += el("line", { x1: kp.l, x2: KW - kp.r, y1: KY(v2), y2: KY(v2), stroke: GRID }) + el("text", { x: kp.l - 6, y: KY(v2) + 4, "text-anchor": "end", class: "ax" }, pct(v2, 0)); }
    ks += el("line", { x1: kp.l, x2: KW - kp.r, y1: KY(hitBase), y2: KY(hitBase), stroke: GOLD, "stroke-width": 1.5, "stroke-dasharray": "4 4" }) + el("text", { x: KW - kp.r, y: KY(hitBase) - 6, "text-anchor": "end", class: "lbl" }, "All deals " + pct(hitBase));
    dec.forEach(function (q, i) { var x = kp.l + i * bw + 3, top = KY(q[0]);
      ks += el("path", { d: "M" + x + " " + KY(0) + "V" + (top + 4) + "q0 -4 4 -4h" + (bw - 14) + "q4 0 4 4V" + KY(0) + "Z", fill: BLUE, "data-tip": "<b>Decile " + (i + 1) + "</b><br>" + pct(q[0]) + " raised a next round<br>95% range ±" + pct(q[1]) + "<br>" + fmt(q[2]) + " deals" });
      ks += el("line", { x1: x + (bw - 6) / 2, x2: x + (bw - 6) / 2, y1: KY(q[0] + q[1]), y2: KY(Math.max(0, q[0] - q[1])), stroke: INK, "stroke-width": 1.2 });
      ks += el("text", { x: x + (bw - 6) / 2, y: KH - kp.b + 16, "text-anchor": "middle", class: "ax" }, i + 1); });
    ks += el("text", { x: kp.l + kiw / 2, y: KH - 6, "text-anchor": "middle", class: "ax" }, "Members' yes rate, lowest to highest tenth");
    var calib = el("svg", { viewBox: "0 0 " + KW + " " + KH, class: "dsvg", role: "img", "aria-label": "Next-round rate by decile of member yes rate" }, ks);

    // 7. Survival: months until a next round, by yes-rate third (Kaplan-Meier style)
    var SW = 460, SH = 300, sp = { l: 46, r: 96, t: 14, b: 40 }, siw = SW - sp.l - sp.r, sih = SH - sp.t - sp.b, months = 24;
    var groups = [["Top third", GOLD, 0.052], ["Middle third", BLUE, 0.031], ["Bottom third", GREEN, 0.016]];
    var SX = function (m) { return sp.l + m / months * siw; }, SY = function (v) { return sp.t + sih - v * sih; };
    var sv = ""; for (var k3 = 0; k3 <= 4; k3++) sv += el("line", { x1: sp.l, x2: sp.l + siw, y1: SY(k3 / 4), y2: SY(k3 / 4), stroke: GRID }) + el("text", { x: sp.l - 6, y: SY(k3 / 4) + 4, "text-anchor": "end", class: "ax" }, pct(k3 / 4, 0));
    for (var m3 = 0; m3 <= months; m3 += 6) sv += el("text", { x: SX(m3), y: SH - sp.b + 16, "text-anchor": "middle", class: "ax" }, m3);
    sv += el("text", { x: sp.l + siw / 2, y: SH - 6, "text-anchor": "middle", class: "ax" }, "Months after being shared");
    groups.forEach(function (gr) { var surv = 1, d2 = "M" + SX(0) + " " + SY(0), pts = [];
      for (var m = 1; m <= months; m++) { var h = gr[2] * (1 + 0.6 * Math.sin(m / 4)) * (m < 3 ? 0.3 : 1); surv *= 1 - Math.max(0, h + 0.004 * gauss()); d2 += "H" + SX(m).toFixed(1) + "V" + SY(1 - surv).toFixed(1); pts.push(1 - surv); }
      sv += el("path", { d: d2, fill: "none", stroke: gr[1], "stroke-width": 2 }) + el("text", { x: SX(months) + 6, y: SY(pts[months - 1]) + 4, class: "lbl" }, gr[0]);
      pts.forEach(function (v, m) { if ((m + 1) % 3 === 0) sv += el("circle", { cx: SX(m + 1), cy: SY(v), r: 7, fill: "transparent", "data-tip": "<b>" + gr[0] + "</b><br>Month " + (m + 1) + "<br>" + pct(v) + " have raised again" }); }); });
    var surv = el("svg", { viewBox: "0 0 " + SW + " " + SH, class: "dsvg", role: "img", "aria-label": "Share of deals that raised a next round over time, by member yes rate" }, sv);
    var survLeg = '<div class="dleg">' + groups.map(function (gr) { return '<span><i style="background:' + gr[1] + '"></i>' + gr[0] + "</span>"; }).join("") + "</div>";

    // 8. Screener
    var rows = order.map(function (s) { var r = flow[s], d1 = r[L] / r[L - 1] - 1, m4 = r[L] / r[L - 4] - 1, chg = r.slice(1).map(function (v, t) { return Math.log(v / r[t]); }),
        mu = chg.reduce(function (a, b) { return a + b; }) / chg.length, vol = Math.sqrt(chg.reduce(function (a, b) { return a + (b - mu) * (b - mu); }, 0) / chg.length), shp = mu / vol * 2;
      return "<tr><td>" + SECT[s] + '</td><td class="n">' + fmt(r[L]) + '</td><td class="n">' + sgn(d1, function (x) { return pct(x); }) + '</td><td class="n">' + sgn(m4, function (x) { return pct(x, 0); }) +
        '</td><td class="n"><span class="zchip" style="background:' + div(zs[s][L]) + (Math.abs(zs[s][L]) > 1.3 ? ";color:var(--d-on)" : "") + '">' + zs[s][L].toFixed(2) + '</span></td><td class="n">' + pct(yes[s][L]) + '</td><td class="n">' + pct(vol, 1) + '</td><td class="n">' + shp.toFixed(2) +
        '</td><td class="n">' + pct(0.18 + 0.7 * rnd(), 0) + "</td><td>" + spark(r, 90, 22, zs[s][L] > 0 ? GOLD : BLUE) + "</td></tr>"; }).join("");
    var screener = '<div class="dtable"><table><thead><tr><th>Sector</th><th class="n">Deals</th><th class="n">Δ season</th><th class="n">Δ year</th><th class="n">z</th><th class="n">Yes rate</th><th class="n">Volatility</th><th class="n">Sharpe-style</th><th class="n">Breadth</th><th>12 seasons</th></tr></thead><tbody>' + rows + "</tbody></table></div>";

    root.innerHTML =
      '<div class="dbar"><span class="dlive">Example</span><b>Stag Hunt Data</b><span class="faint">Season ' + seasonName(L) + " · simulated world of " + fmt(total.reduce(function (a, b) { return a + b; }, 0)) + " deals and " + fmt(members) + " members</span></div>" + kpi +
      '<div class="dgrid">' +
      panel("Deal flow", "Weekly deals shared, with a 13-week mean and a two standard deviation band. Dots mark weeks outside the band.", flowSvg + legend2, true) +
      panel("Sector momentum", "Which sectors are gaining share of deals, season by season. Stronger colour means further from normal.", heat + heatLeg, true, "Labeled cells are more than 1.8 standard deviations from that sector's usual change.") +
      panel("Sector rotation", "Where each sector sits now, with its last four seasons as a tail. Sectors move clockwise: improving, leading, weakening, lagging.", rot, false) +
      panel("How sectors move together", "Correlation of season-to-season changes in deal flow. Gold moves together, blue moves opposite.", corrSvg, false) +
      panel("Do members' yes votes mean anything?", "Share of deals that raised a next round within 18 months, by how many members said yes. Whiskers are 95% ranges.", calib, false, "Information coefficient " + ic.toFixed(2) + ". Top tenth raised again " + (hitTop / hitBase).toFixed(1) + "× as often as the average deal.") +
      panel("Time to next round", "Share of deals that have raised again, by the third of yes votes they got.", surv + survLeg, false) +
      panel("Sector screener", "Every sector, sorted by momentum. Volatility and Sharpe-style use season-to-season changes in deal flow. Breadth is the share of hunts posting in the sector.", screener, true) +
      "</div>";
  }
})();
