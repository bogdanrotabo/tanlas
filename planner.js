/*
 * The wall planner (/planer/): a visitor lays out their own installation
 * wall -- its size, the frame system, the parts that run up to the ceiling,
 * the appliances and where each one sits -- and sends the plan to Tanlas
 * Modul as a request.
 *
 * It never shows a price or an article number. It draws and measures; the
 * offer is made by people, after they have read the plan.
 *
 * Everything lives in the browser. The plan travels in the address
 * (#p=...), so the link in the request opens exactly the wall the visitor
 * drew, and it is kept in localStorage so a reload does not lose it.
 */
(function () {
  "use strict";

  var doc = document;
  var $ = function (id) { return doc.getElementById(id); };
  var SVGNS = "http://www.w3.org/2000/svg";
  var MAIL = "info@tanlas.ch";
  var STORE = "tanlas-planner-v1";
  var MAX_WALLS = 15;

  // fw: width of the mounting frame in cm. h: default installation height
  // above the finished floor, with the range a visitor may set. need: the
  // lowest wall height in cm the appliance's frame fits into.
  var TYPES = {
    wc:      { fw: 50,  h: 41,  min: 35, max: 55,  need: 112 },
    bidet:   { fw: 50,  h: 40,  min: 35, max: 55,  need: 112 },
    basin:   { fw: 50,  h: 85,  min: 70, max: 100, need: 98 },
    double:  { fw: 130, h: 85,  min: 70, max: 100, need: 98 },
    shower:  { fw: 50,  h: 110, min: 90, max: 130, need: 130 },
    bathtub: { fw: 50,  h: 57,  min: 45, max: 70,  need: 82 },
    urinal:  { fw: 50,  h: 65,  min: 50, max: 75,  need: 112 },
    washer:  { fw: 50,  h: 104, min: 85, max: 120, need: 112 },
    sink:    { fw: 50,  h: 90,  min: 80, max: 100, need: 112 },
    slop:    { fw: 50,  h: 60,  min: 45, max: 80,  need: 112 },
    grab:    { fw: 50,  h: 80,  min: 60, max: 100, need: 112 },
    mirror:  { fw: 60,  h: 120, min: 100, max: 150, need: 200 }
  };
  var ORDER = ["wc", "bidet", "basin", "double", "shower", "bathtub", "urinal", "washer", "sink", "slop", "grab", "mirror"];

  function t(key, vars) {
    var s = (window.tanlasT && window.tanlasT("planner." + key)) || "";
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split("{" + k + "}").join(vars[k]); });
    return s;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function num(v, d) { var n = Math.round(parseFloat(String(v).replace(",", "."))); return isFinite(n) ? n : d; }
  function uid() { return Math.random().toString(36).slice(2, 9); }

  /* ------------------------------------------------------ the plan -- */

  function newWall(n, sys) {
    return {
      name: "", sys: sys === "duofix" ? "duofix" : "gis", base: "solid",
      room: 250, ph: 115, depth: 20, fixL: true, fixR: true,
      segs: [{ w: 300, full: false }],
      objs: []
    };
  }

  var plan = { walls: [], cur: 0 };
  var ui = { step: "wall", sel: null };

  function wall() { return plan.walls[plan.cur]; }
  function widthOf(w) { return w.segs.reduce(function (s, g) { return s + g.w; }, 0); }
  function segAt(w, x) {
    var a = 0;
    for (var i = 0; i < w.segs.length; i++) {
      if (x < a + w.segs[i].w || i === w.segs.length - 1) return { i: i, from: a, seg: w.segs[i] };
      a += w.segs[i].w;
    }
    return null;
  }
  function heightOf(w, seg) { return seg.full ? w.room : w.ph; }

  // Keep every number inside what can be built, whatever was typed.
  function tidy(w) {
    w.room = clamp(num(w.room, 250), 200, 400);
    w.ph = clamp(num(w.ph, 115), 82, w.room);
    w.depth = clamp(num(w.depth, 20), 12, 40);
    if (!w.segs.length) w.segs.push({ w: 300, full: false });
    w.segs.forEach(function (g) { g.w = clamp(num(g.w, 100), 20, 800); g.full = !!g.full; });
    var W = widthOf(w);
    // Own keys only: a shared link could name "constructor" or "toString".
    w.objs = w.objs.filter(function (o) { return Object.prototype.hasOwnProperty.call(TYPES, o.type); });
    w.objs.forEach(function (o) {
      var T = TYPES[o.type], half = T.fw / 2;
      o.x = clamp(num(o.x, half), half, Math.max(half, W - half));
      o.h = clamp(num(o.h, T.h), T.min, T.max);
    });
  }

  /* ---------------------------------------------- keep and share -- */

  // Short keys, so the plan fits comfortably in a link.
  function pack() {
    return {
      v: 1,
      w: plan.walls.map(function (w) {
        return [w.name, w.sys === "duofix" ? 1 : 0, w.base === "light" ? 1 : 0, w.room, w.ph, w.depth,
          (w.fixL ? 1 : 0) + (w.fixR ? 2 : 0),
          w.segs.map(function (g) { return [g.w, g.full ? 1 : 0]; }),
          w.objs.map(function (o) { return [o.type, o.x, o.h]; })];
      })
    };
  }
  function unpack(data) {
    if (!data || data.v !== 1 || !Array.isArray(data.w) || !data.w.length) return null;
    var walls = data.w.slice(0, MAX_WALLS).map(function (a) {
      var w = newWall();
      w.name = String(a[0] || "").slice(0, 40);
      w.sys = a[1] ? "duofix" : "gis";
      w.base = a[2] ? "light" : "solid";
      w.room = a[3]; w.ph = a[4]; w.depth = a[5];
      w.fixL = !!(a[6] & 1); w.fixR = !!(a[6] & 2);
      w.segs = (a[7] || []).slice(0, 12).map(function (g) { return { w: g[0], full: !!g[1] }; });
      w.objs = (a[8] || []).slice(0, 30).map(function (o) { return { id: uid(), type: String(o[0]), x: o[1], h: o[2] }; });
      tidy(w);
      return w;
    });
    return { walls: walls, cur: 0 };
  }
  function encode() {
    var s = JSON.stringify(pack());
    return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function decode(str) {
    try {
      var b = str.replace(/-/g, "+").replace(/_/g, "/");
      while (b.length % 4) b += "=";
      return unpack(JSON.parse(decodeURIComponent(escape(atob(b)))));
    } catch (e) { return null; }
  }
  // The planner in the language it is open in: /planer/ or /fr/planer/.
  function shareLink() { return location.origin + location.pathname + "#p=" + encode(); }

  function save() {
    try { localStorage.setItem(STORE, encode()); } catch (e) { /* private mode: the link still works */ }
  }
  function load() {
    var m = /[#&]p=([A-Za-z0-9_-]+)/.exec(location.hash || "");
    if (m) { var p = decode(m[1]); if (p) return p; }
    try { var s = localStorage.getItem(STORE); if (s) { var q = decode(s); if (q) return q; } } catch (e) {}
    return null;
  }

  /* -------------------------------------------------- the checks -- */

  function problems(w) {
    var out = [], W = widthOf(w);
    var objs = w.objs.slice().sort(function (a, b) { return a.x - b.x; });
    objs.forEach(function (o, i) {
      var T = TYPES[o.type];
      var g = segAt(w, o.x);
      if (g && heightOf(w, g.seg) < T.need) out.push({ id: o.id, msg: t("warn_height", { obj: t("t_" + o.type), cm: T.need }) });
      if (o.x - T.fw / 2 < 0 || o.x + T.fw / 2 > W) out.push({ id: o.id, msg: t("warn_outside", { obj: t("t_" + o.type) }) });
      var n = objs[i + 1];
      if (n && n.x - TYPES[n.type].fw / 2 < o.x + T.fw / 2) {
        out.push({ id: n.id, msg: t("warn_overlap", { a: t("t_" + o.type), b: t("t_" + n.type) }) });
      }
    });
    return out;
  }

  /* ------------------------------------------------- the drawing -- */

  function el(name, attrs, parent) {
    var e = doc.createElementNS(SVGNS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function txt(parent, x, y, s, cls, extra) {
    var e = el("text", Object.assign({ x: x, y: y, class: cls || "pl-dimt" }, extra || {}), parent);
    e.textContent = s;
    return e;
  }

  // A measured line with ticks and its value in the middle. Horizontal when
  // y1 === y2, vertical when x1 === x2.
  function dim(g, x1, y1, x2, y2, label) {
    el("path", { d: "M" + x1 + " " + y1 + "L" + x2 + " " + y2, class: "pl-dim" }, g);
    var tk = 3;
    if (y1 === y2) {
      el("path", { d: "M" + (x1 - tk) + " " + (y1 + tk) + "L" + (x1 + tk) + " " + (y1 - tk) + "M" + (x2 - tk) + " " + (y2 + tk) + "L" + (x2 + tk) + " " + (y2 - tk), class: "pl-tick" }, g);
      if (x2 - x1 >= 8) txt(g, (x1 + x2) / 2, y1 - 2.5, String(label), "pl-dimt", { "text-anchor": "middle" });
    } else {
      el("path", { d: "M" + (x1 - tk) + " " + (y1 + tk) + "L" + (x1 + tk) + " " + (y1 - tk) + "M" + (x2 - tk) + " " + (y2 + tk) + "L" + (x2 + tk) + " " + (y2 - tk), class: "pl-tick" }, g);
      if (Math.abs(y2 - y1) >= 8) {
        var cy = (y1 + y2) / 2;
        txt(g, x1 - 2.5, cy, String(label), "pl-dimt", { "text-anchor": "middle", transform: "rotate(-90 " + (x1 - 2.5) + " " + cy + ")" });
      }
    }
  }

  // Each appliance as a plain front view, standing on y = 0 (the finished
  // floor) at x = 0 (its axis); h is its installation height.
  function symbol(g, type, h, segH) {
    var s = "pl-fix";
    switch (type) {
      case "wc":
        el("path", { d: "M-18 " + (-h) + "h36v6q0 18-12 24h-12q-12-6-12-24z", class: s }, g);
        el("rect", { x: -12, y: -100, width: 24, height: 14, rx: 2, class: "pl-plate" }, g);
        break;
      case "bidet":
        el("path", { d: "M-17 " + (-h) + "h34v8q0 16-11 21h-12q-11-5-11-21z", class: s }, g);
        el("circle", { cx: 0, cy: -h - 6, r: 2.5, class: s }, g);
        break;
      case "basin":
        el("path", { d: "M-28 " + (-h) + "h56v4q-4 14-20 14h-16q-16 0-20-14z", class: s }, g);
        el("path", { d: "M0 " + (-h) + "v-10h7", class: s + " pl-ln" }, g);
        break;
      case "double":
        [-32, 32].forEach(function (dx) {
          el("path", { d: "M" + (dx - 26) + " " + (-h) + "h52v4q-4 13-19 13h-14q-15 0-19-13z", class: s }, g);
          el("path", { d: "M" + dx + " " + (-h) + "v-10h6", class: s + " pl-ln" }, g);
        });
        el("path", { d: "M-62 " + (-h) + "h124", class: s + " pl-ln" }, g);
        break;
      case "shower":
        el("rect", { x: -7, y: -h - 6, width: 14, height: 12, rx: 2, class: s }, g);
        el("path", { d: "M0 " + (-h - 6) + "V-200h12", class: s + " pl-ln" }, g);
        el("path", { d: "M6 -203h14v5h-14z", class: s }, g);
        el("path", { d: "M-40 -2h80", class: s + " pl-ln" }, g);
        break;
      case "bathtub":
        el("path", { d: "M-75 " + (-h) + "h150v6q-4 " + (h - 10) + "-20 " + (h - 6) + "h-110q-16 0-20-" + (h - 6) + "z", class: s }, g);
        el("rect", { x: -9, y: -h - 22, width: 18, height: 10, rx: 2, class: s }, g);
        break;
      case "urinal":
        el("path", { d: "M-15 " + (-h - 30) + "h30v22q0 16-15 16t-15-16z", class: s }, g);
        break;
      case "washer":
        el("rect", { x: -30, y: -85, width: 60, height: 85, rx: 2, class: s }, g);
        el("circle", { cx: 0, cy: -48, r: 17, class: s }, g);
        el("rect", { x: -5, y: -h - 4, width: 10, height: 8, rx: 2, class: s }, g);
        break;
      case "sink":
        el("path", { d: "M-30 " + (-h) + "h60M-24 " + (-h) + "v16h48v-16", class: s + " pl-ln" }, g);
        el("path", { d: "M0 " + (-h) + "v-14h8", class: s + " pl-ln" }, g);
        break;
      case "slop":
        el("path", { d: "M-22 " + (-h) + "h44l-5 22h-34z", class: s }, g);
        el("path", { d: "M0 " + (-h - 30) + "v10", class: s + " pl-ln" }, g);
        break;
      case "grab":
        el("rect", { x: -22, y: -h - 4, width: 44, height: 8, rx: 4, class: s }, g);
        break;
      case "mirror":
        el("rect", { x: -28, y: -h - 70, width: 56, height: 70, rx: 2, class: s }, g);
        el("path", { d: "M0 " + (-h - 70) + "v70", class: s + " pl-ln" }, g);
        break;
    }
  }

  var view = { scale: 1, x0: 0, y0: 0 };

  function draw() {
    var w = wall(), svg = $("plSvg");
    var W = widthOf(w), R = w.room;
    var padL = 46, padR = 22, padT = 18, padB = 54;
    svg.setAttribute("viewBox", (-padL) + " " + (-R - padT) + " " + (W + padL + padR) + " " + (R + padT + padB));
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    var title = el("title", {}, svg);
    title.textContent = t("drawing_title", { name: w.name || t("wall_n", { n: plan.cur + 1 }) });

    // Room: ceiling, floor, the side walls the frame is fixed to.
    var room = el("g", { class: "pl-room" }, svg);
    el("path", { d: "M-12 " + (-R) + "H" + (W + 12), class: "pl-ceil" }, room);
    el("path", { d: "M-20 0H" + (W + 20), class: "pl-floor" }, room);
    for (var hx = -16; hx < W + 16; hx += 10) el("path", { d: "M" + hx + " 0l-4 5", class: "pl-hatch" }, room);
    if (w.fixL) el("rect", { x: -8, y: -R, width: 8, height: R, class: "pl-side" }, room);
    if (w.fixR) el("rect", { x: W, y: -R, width: 8, height: R, class: "pl-side" }, room);

    // Frame: one bay per segment, uprights at the bay edges and on both
    // sides of every appliance frame, rails at top and bottom.
    var fr = el("g", { class: "pl-frame" }, svg);
    var a = 0;
    w.segs.forEach(function (g) {
      var H = heightOf(w, g);
      el("rect", { x: a, y: -H, width: g.w, height: H, class: "pl-bay" }, fr);
      el("rect", { x: a, y: -H, width: g.w, height: 4, class: "pl-prof" }, fr);
      el("rect", { x: a, y: -4, width: g.w, height: 4, class: "pl-prof" }, fr);
      a += g.w;
    });
    var ups = [0, W];
    a = 0; w.segs.forEach(function (g) { a += g.w; ups.push(a); });
    w.objs.forEach(function (o) { var f = TYPES[o.type].fw / 2; ups.push(o.x - f, o.x + f); });
    ups.forEach(function (ux) {
      var g = segAt(w, clamp(ux - 0.01, 0, W - 0.01)), g2 = segAt(w, clamp(ux + 0.01, 0, W - 0.01));
      var H = Math.max(heightOf(w, g.seg), heightOf(w, g2.seg));
      if (ux > 0 && ux < W && g.i === g2.i) H = heightOf(w, g.seg);
      var x = clamp(ux - 2, 0, W - 4);
      el("rect", { x: x, y: -H, width: 4, height: H, class: "pl-prof" }, fr);
    });

    // Appliances.
    var probs = problems(w), bad = {};
    probs.forEach(function (p) { bad[p.id] = true; });
    var og = el("g", { class: "pl-objs" }, svg);
    w.objs.forEach(function (o) {
      var T = TYPES[o.type], g = segAt(w, o.x), H = heightOf(w, g.seg);
      var grp = el("g", {
        class: "pl-obj" + (ui.sel === o.id ? " is-sel" : "") + (bad[o.id] ? " is-bad" : ""),
        transform: "translate(" + o.x + " 0)", "data-id": o.id, tabindex: "0", role: "button",
        "aria-label": t("t_" + o.type) + ", " + o.x + " cm, " + o.h + " cm"
      }, og);
      el("rect", { x: -T.fw / 2 + 2, y: -Math.min(H, 112) + 2, width: T.fw - 4, height: Math.min(H, 112) - 6, class: "pl-elem" }, grp);
      symbol(grp, o.type, o.h, H);
      el("path", { d: "M0 0V" + (-o.h), class: "pl-axis" }, grp);
      txt(grp, 3, -o.h / 2, String(o.h), "pl-ht");
      el("rect", { x: -T.fw / 2, y: -Math.max(H, 120), width: T.fw, height: Math.max(H, 120), class: "pl-hit" }, grp);
    });

    // Measurements: axes from the left, bays, total; heights on the left.
    var dg = el("g", { class: "pl-dims" }, svg);
    var stops = [0].concat(w.objs.map(function (o) { return o.x; }).sort(function (p, q) { return p - q; })).concat([W]);
    for (var i = 0; i < stops.length - 1; i++) if (stops[i + 1] > stops[i]) dim(dg, stops[i], 14, stops[i + 1], 14, stops[i + 1] - stops[i]);
    if (w.segs.length > 1) {
      a = 0;
      w.segs.forEach(function (g) { dim(dg, a, 28, a + g.w, 28, g.w); a += g.w; });
    }
    dim(dg, 0, w.segs.length > 1 ? 42 : 30, W, w.segs.length > 1 ? 42 : 30, W);
    dim(dg, -30, -R, -30, 0, R);
    var hs = {};
    w.segs.forEach(function (g) { hs[heightOf(w, g)] = 1; });
    Object.keys(hs).forEach(function (h) { if (+h !== R) dim(dg, -16, -h, -16, 0, h); });
  }

  /* -------------------------------------------------- the panels -- */

  function fill(sel, map) {
    Object.keys(map).forEach(function (k) {
      var e = $(k);
      if (!e) return;
      if (e.type === "checkbox") e.checked = !!map[k];
      else if (e.type === "radio") e.checked = !!map[k];
      else if (doc.activeElement !== e) e.value = map[k];
    });
  }

  function renderTabs() {
    var box = $("plWalls");
    box.textContent = "";
    plan.walls.forEach(function (w, i) {
      var b = doc.createElement("button");
      b.type = "button";
      b.className = "pl-wtab" + (i === plan.cur ? " is-on" : "");
      b.setAttribute("aria-pressed", i === plan.cur ? "true" : "false");
      b.textContent = w.name || t("wall_n", { n: i + 1 });
      b.addEventListener("click", function () { plan.cur = i; ui.sel = null; render(); });
      box.appendChild(b);
    });
    $("plAddWall").disabled = plan.walls.length >= MAX_WALLS;
    $("plDupWall").disabled = plan.walls.length >= MAX_WALLS;
    $("plDelWall").disabled = plan.walls.length <= 1;
  }

  function renderWallForm() {
    var w = wall();
    fill(null, {
      plName: w.name, plRoom: w.room, plPh: w.ph, plDepth: w.depth,
      plSysGis: w.sys === "gis", plSysDuo: w.sys === "duofix",
      plBaseSolid: w.base === "solid", plBaseLight: w.base === "light",
      plFixL: w.fixL, plFixR: w.fixR
    });
    $("plName").placeholder = t("wall_n", { n: plan.cur + 1 });
    $("plWidth").textContent = widthOf(w) + " cm";
    var list = $("plSegs");
    list.textContent = "";
    w.segs.forEach(function (g, i) {
      var row = doc.createElement("div");
      row.className = "pl-seg";
      var lab = doc.createElement("span");
      lab.className = "pl-seg__n";
      lab.textContent = String(i + 1);
      var inp = doc.createElement("input");
      inp.type = "number"; inp.inputMode = "numeric"; inp.min = "20"; inp.max = "800"; inp.step = "1";
      inp.value = g.w;
      inp.setAttribute("aria-label", t("seg_width", { n: i + 1 }));
      inp.addEventListener("change", function () { g.w = inp.value; changed(); });
      var unit = doc.createElement("span"); unit.className = "pl-unit"; unit.textContent = "cm";
      var sel = doc.createElement("select");
      sel.setAttribute("aria-label", t("seg_height", { n: i + 1 }));
      [["0", t("seg_partial")], ["1", t("seg_full")]].forEach(function (o) {
        var op = doc.createElement("option"); op.value = o[0]; op.textContent = o[1]; sel.appendChild(op);
      });
      sel.value = g.full ? "1" : "0";
      sel.addEventListener("change", function () { g.full = sel.value === "1"; changed(); });
      var del = doc.createElement("button");
      del.type = "button"; del.className = "pl-x"; del.textContent = "✕";
      del.setAttribute("aria-label", t("remove"));
      del.disabled = w.segs.length <= 1;
      del.addEventListener("click", function () { w.segs.splice(i, 1); changed(); });
      row.appendChild(lab); row.appendChild(inp); row.appendChild(unit); row.appendChild(sel); row.appendChild(del);
      list.appendChild(row);
    });
    $("plAddSeg").disabled = w.segs.length >= 12;
  }

  function renderObjects() {
    var w = wall();
    var pal = $("plPalette");
    if (!pal.childNodes.length || pal.getAttribute("data-lang") !== doc.documentElement.lang) {
      pal.textContent = "";
      pal.setAttribute("data-lang", doc.documentElement.lang);
      ORDER.forEach(function (k) {
        var b = doc.createElement("button");
        b.type = "button"; b.className = "pl-add"; b.setAttribute("data-type", k);
        var ic = doc.createElementNS(SVGNS, "svg");
        ic.setAttribute("viewBox", "-80 -215 160 220"); ic.setAttribute("aria-hidden", "true");
        var gg = el("g", {}, ic); symbol(gg, k, TYPES[k].h, 200);
        var sp = doc.createElement("span"); sp.textContent = t("t_" + k);
        b.appendChild(ic); b.appendChild(sp);
        b.addEventListener("click", function () { addObject(k); });
        pal.appendChild(b);
      });
    }
    var o = w.objs.filter(function (q) { return q.id === ui.sel; })[0];
    var ed = $("plEdit");
    ed.hidden = !o;
    $("plNoSel").hidden = !!o;
    if (o) {
      var T = TYPES[o.type];
      $("plSelName").textContent = t("t_" + o.type);
      $("plX").min = T.fw / 2; $("plX").max = widthOf(w) - T.fw / 2;
      $("plH").min = T.min; $("plH").max = T.max;
      fill(null, { plX: o.x, plH: o.h });
      $("plHint").textContent = t("recommended", { cm: T.h }) + " · " + t("range", { min: T.min, max: T.max });
    }
    var probs = problems(w);
    var pb = $("plProblems");
    pb.textContent = "";
    if (!probs.length) {
      var ok = doc.createElement("li"); ok.className = "is-ok"; ok.textContent = w.objs.length ? t("ok_all") : t("objects_hint");
      pb.appendChild(ok);
    } else probs.forEach(function (p) {
      var li = doc.createElement("li"); li.textContent = p.msg; pb.appendChild(li);
    });
  }

  function summaryLines() {
    var lines = [];
    plan.walls.forEach(function (w, i) {
      var W = widthOf(w);
      lines.push("— " + (w.name || t("wall_n", { n: i + 1 })) + " —");
      lines.push(t("sum_system") + ": " + (w.sys === "duofix" ? "Geberit Duofix" : "Geberit GIS") + " · " + (w.base === "light" ? t("base_light") : t("base_solid")));
      lines.push(t("sum_size", { w: W, room: w.room, ph: w.ph, d: w.depth }));
      lines.push(t("sum_fix") + ": " + ([w.fixL ? t("fix_left") : "", w.fixR ? t("fix_right") : ""].filter(Boolean).join(", ") || t("fix_none")));
      lines.push(t("sum_segments") + ": " + w.segs.map(function (g) { return g.w + " cm " + (g.full ? t("seg_full") : t("seg_partial")); }).join(" | "));
      var objs = w.objs.slice().sort(function (a, b) { return a.x - b.x; });
      if (objs.length) {
        lines.push(t("sum_objects") + ":");
        objs.forEach(function (o) { lines.push("  · " + t("sum_obj", { obj: t("t_" + o.type), x: o.x, h: o.h })); });
      }
      problems(w).forEach(function (p) { lines.push("  ! " + p.msg); });
      lines.push("");
    });
    return lines;
  }

  function renderFinish() {
    var box = $("plSummary");
    box.textContent = "";
    summaryLines().forEach(function (l) {
      var p = doc.createElement("p");
      p.textContent = l || " ";
      if (/^— /.test(l)) p.className = "pl-sum__h";
      box.appendChild(p);
    });
    var body = t("mail_intro") + "\n\n" + summaryLines().join("\n") + "\n" + t("mail_link") + "\n" + shareLink() + "\n\n" + t("mail_sign");
    var subj = t("mail_subject");
    var q = "?subject=" + encodeURIComponent(subj) + "&body=" + encodeURIComponent(body);
    $("plMail").href = "mailto:" + MAIL + q;
    $("plGmail").href = "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(MAIL) + "&su=" + encodeURIComponent(subj) + "&body=" + encodeURIComponent(body);
    $("plOutlook").href = "https://outlook.live.com/mail/0/deeplink/compose?to=" + encodeURIComponent(MAIL) + "&subject=" + encodeURIComponent(subj) + "&body=" + encodeURIComponent(body);
    ui.body = body;
  }

  function renderSteps() {
    ["wall", "objects", "finish"].forEach(function (s) {
      var tab = $("plStep_" + s), pane = $("plPane_" + s);
      var on = ui.step === s;
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
      pane.hidden = !on;
    });
  }

  function render() {
    tidy(wall());
    renderTabs();
    renderSteps();
    renderWallForm();
    renderObjects();
    renderFinish();
    draw();
    save();
  }
  function changed() { render(); }

  /* ------------------------------------------------- the actions -- */

  function addObject(type) {
    var w = wall(), T = TYPES[type], W = widthOf(w);
    // First free place from the left, else the middle.
    var taken = w.objs.map(function (o) { return [o.x - TYPES[o.type].fw / 2, o.x + TYPES[o.type].fw / 2]; });
    var x = null;
    for (var c = T.fw / 2; c <= W - T.fw / 2; c += 5) {
      var free = taken.every(function (r) { return c + T.fw / 2 <= r[0] || c - T.fw / 2 >= r[1]; });
      if (free) { x = c; break; }
    }
    var o = { id: uid(), type: type, x: x === null ? Math.round(W / 2) : x, h: T.h };
    w.objs.push(o);
    ui.sel = o.id;
    render();
  }

  function wire() {
    $("plStep_wall").addEventListener("click", function () { ui.step = "wall"; render(); });
    $("plStep_objects").addEventListener("click", function () { ui.step = "objects"; render(); });
    $("plStep_finish").addEventListener("click", function () { ui.step = "finish"; render(); });
    $("plNext1").addEventListener("click", function () { ui.step = "objects"; render(); });
    $("plNext2").addEventListener("click", function () { ui.step = "finish"; render(); });
    var tabs = ["wall", "objects", "finish"];
    $("plSteps").addEventListener("keydown", function (e) {
      var i = tabs.indexOf(ui.step);
      var back = doc.documentElement.dir === "rtl" ? "ArrowRight" : "ArrowLeft";
      if (e.key === back) i = Math.max(0, i - 1);
      else if (e.key === (back === "ArrowLeft" ? "ArrowRight" : "ArrowLeft")) i = Math.min(2, i + 1);
      else return;
      e.preventDefault(); ui.step = tabs[i]; render(); $("plStep_" + ui.step).focus();
    });

    function bind(id, fn) { $(id).addEventListener("change", function (e) { fn(e.target); changed(); }); }
    bind("plName", function (e) { wall().name = e.value.trim().slice(0, 40); });
    bind("plRoom", function (e) { wall().room = e.value; });
    bind("plPh", function (e) { wall().ph = e.value; });
    bind("plDepth", function (e) { wall().depth = e.value; });
    bind("plSysGis", function () { wall().sys = "gis"; });
    bind("plSysDuo", function () { wall().sys = "duofix"; });
    bind("plBaseSolid", function () { wall().base = "solid"; });
    bind("plBaseLight", function () { wall().base = "light"; });
    bind("plFixL", function (e) { wall().fixL = e.checked; });
    bind("plFixR", function (e) { wall().fixR = e.checked; });
    $("plAddSeg").addEventListener("click", function () { wall().segs.push({ w: 100, full: true }); changed(); });

    $("plAddWall").addEventListener("click", function () {
      plan.walls.push(newWall(plan.walls.length + 1, wall().sys)); plan.cur = plan.walls.length - 1; ui.sel = null; ui.step = "wall"; render();
    });
    $("plDupWall").addEventListener("click", function () {
      var c = unpack({ v: 1, w: [pack().w[plan.cur]] }).walls[0];
      c.name = c.name ? (c.name + " (2)").slice(0, 40) : "";
      plan.walls.splice(plan.cur + 1, 0, c); plan.cur += 1; ui.sel = null; render();
    });
    $("plDelWall").addEventListener("click", function () {
      if (plan.walls.length <= 1) return;
      if (!window.confirm(t("confirm_delete"))) return;
      plan.walls.splice(plan.cur, 1); plan.cur = Math.max(0, plan.cur - 1); ui.sel = null; render();
    });
    $("plReset").addEventListener("click", function () {
      if (!window.confirm(t("confirm_reset"))) return;
      plan = { walls: [newWall(1)], cur: 0 }; ui.sel = null; ui.step = "wall";
      if (location.hash) history.replaceState(null, "", location.pathname + location.search);
      render();
    });

    function sel() { return wall().objs.filter(function (q) { return q.id === ui.sel; })[0]; }
    $("plX").addEventListener("change", function (e) { var o = sel(); if (o) { o.x = e.target.value; changed(); } });
    $("plH").addEventListener("change", function (e) { var o = sel(); if (o) { o.h = e.target.value; changed(); } });
    $("plDelObj").addEventListener("click", function () {
      var w = wall(); w.objs = w.objs.filter(function (q) { return q.id !== ui.sel; }); ui.sel = null; changed();
    });
    $("plRecH").addEventListener("click", function () { var o = sel(); if (o) { o.h = TYPES[o.type].h; changed(); } });

    // Drag an appliance along the wall; arrows move it 1 cm, Shift 10 cm.
    var svg = $("plSvg"), drag = null;
    function cmX(ev) {
      var pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
      return pt.matrixTransform(svg.getScreenCTM().inverse()).x;
    }
    svg.addEventListener("pointerdown", function (ev) {
      var g = ev.target.closest && ev.target.closest(".pl-obj");
      if (!g) { if (ui.sel) { ui.sel = null; render(); } return; }
      var o = wall().objs.filter(function (q) { return q.id === g.getAttribute("data-id"); })[0];
      if (!o) return;
      ui.sel = o.id;
      if (ui.step !== "objects") ui.step = "objects";
      drag = { o: o, dx: cmX(ev) - o.x, moved: false };
      svg.setPointerCapture(ev.pointerId);
      render();
      ev.preventDefault();
    });
    svg.addEventListener("pointermove", function (ev) {
      if (!drag) return;
      var T = TYPES[drag.o.type], W = widthOf(wall());
      var nx = clamp(Math.round(cmX(ev) - drag.dx), T.fw / 2, W - T.fw / 2);
      if (nx !== drag.o.x) { drag.o.x = nx; drag.moved = true; draw(); fill(null, { plX: nx }); }
    });
    function end() { if (drag) { drag = null; render(); } }
    svg.addEventListener("pointerup", end);
    svg.addEventListener("pointercancel", end);
    svg.addEventListener("keydown", function (ev) {
      var o = sel();
      var g = ev.target.closest && ev.target.closest(".pl-obj");
      if (g && (ev.key === "Enter" || ev.key === " ")) { ui.sel = g.getAttribute("data-id"); ui.step = "objects"; render(); ev.preventDefault(); return; }
      if (!o) return;
      var step = ev.shiftKey ? 10 : 1, rtl = false;
      if (ev.key === "ArrowLeft") o.x -= step;
      else if (ev.key === "ArrowRight") o.x += step;
      else if (ev.key === "ArrowUp") o.h += step;
      else if (ev.key === "ArrowDown") o.h -= step;
      else if (ev.key === "Delete" || ev.key === "Backspace") { var w = wall(); w.objs = w.objs.filter(function (q) { return q !== o; }); ui.sel = null; }
      else return;
      ev.preventDefault();
      render();
      var again = svg.querySelector('.pl-obj[data-id="' + ui.sel + '"]');
      if (again) again.focus();
    });

    // Outputs.
    $("plSvgDl").addEventListener("click", function () {
      var src = $("plSvg").cloneNode(true);
      src.setAttribute("xmlns", SVGNS);
      var style = doc.createElementNS(SVGNS, "style");
      style.textContent = SVG_STYLE;
      src.insertBefore(style, src.firstChild);
      var vb = src.getAttribute("viewBox").split(" ");
      var bg = doc.createElementNS(SVGNS, "rect");
      bg.setAttribute("x", vb[0]); bg.setAttribute("y", vb[1]); bg.setAttribute("width", vb[2]); bg.setAttribute("height", vb[3]);
      bg.setAttribute("fill", "#0c2b30");
      src.insertBefore(bg, style.nextSibling);
      src.setAttribute("width", Math.round(vb[2] * 4)); src.setAttribute("height", Math.round(vb[3] * 4));
      var blob = new Blob([new XMLSerializer().serializeToString(src)], { type: "image/svg+xml" });
      var a = doc.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "tanlas-" + (wall().name || t("wall_n", { n: plan.cur + 1 })).replace(/[^\w\-]+/g, "-").toLowerCase() + ".svg";
      doc.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    });
    $("plPrint").addEventListener("click", function () { window.print(); });
    function flash(msg) { var s = $("plStatus"); s.textContent = msg; setTimeout(function () { if (s.textContent === msg) s.textContent = ""; }, 4000); }
    function copy(text, msg) {
      var done = function () { flash(msg); };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, function () { old(text); done(); });
      else { old(text); done(); }
    }
    function old(text) {
      var ta = doc.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.opacity = "0"; doc.body.appendChild(ta); ta.select();
      try { doc.execCommand("copy"); } catch (e) {}
      ta.remove();
    }
    $("plCopyLink").addEventListener("click", function () { copy(shareLink(), t("link_copied")); });
    $("plCopyText").addEventListener("click", function () { copy(ui.body || "", t("text_copied")); });
  }

  // The drawing's own colours, written into a downloaded SVG so it looks the
  // same outside the page.
  var SVG_STYLE = [
    ".pl-ceil{stroke:rgba(255,255,255,.35);stroke-dasharray:4 4;fill:none;stroke-width:.6}",
    ".pl-floor{stroke:rgba(255,255,255,.6);stroke-width:.8;fill:none}.pl-hatch{stroke:rgba(255,255,255,.25);stroke-width:.4}",
    ".pl-side{fill:rgba(255,255,255,.08);stroke:rgba(255,255,255,.35);stroke-width:.5}",
    ".pl-bay{fill:rgba(1,190,184,.08);stroke:none}.pl-prof{fill:#1d4d55;stroke:#d3dee1;stroke-width:.45}",
    ".pl-elem{fill:none;stroke:#01beb8;stroke-width:.7}.pl-fix{fill:rgba(255,255,255,.1);stroke:#eef5f6;stroke-width:.7}",
    ".pl-plate{fill:rgba(255,255,255,.15);stroke:#01beb8;stroke-width:.7}.pl-axis{stroke:#ffb454;stroke-width:.4;stroke-dasharray:2 2}",
    ".pl-hit{fill:transparent;stroke:none}.pl-ht{fill:#ffb454;font:600 5px sans-serif}",
    ".pl-dim,.pl-tick{stroke:rgba(255,255,255,.55);stroke-width:.4;fill:none}.pl-dimt{fill:rgba(255,255,255,.85);font:600 5px sans-serif}",
    ".is-bad .pl-elem{stroke:#ff7a6b}.pl-ln{fill:none}"
  ].join("");

  /* ---------------------------------------------------- start -- */

  function start() {
    if (!$("plSvg")) return;
    var loaded = load();
    if (loaded) plan = loaded;
    else {
      var sys = /[?&]sys=duofix/.test(location.search) ? "duofix" : "gis";
      plan = { walls: [newWall(1, sys)], cur: 0 };
    }
    wire();
    render();
  }

  // Everything the planner writes itself is in the visitor's language, so it
  // is written again whenever the language changes.
  doc.addEventListener("tanlas:translated", function () { if ($("plSvg") && plan.walls.length) { $("plPalette").textContent = ""; render(); } });
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start);
  else start();
})();
