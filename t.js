/* Visit statistics for the Tanlas admin panel.
 *
 * Privacy: no cookie, nothing stored on the device, no IP kept on the server.
 * The server groups requests into a visit with a hash that changes every day,
 * and only keeps the country (from Cloudflare), the pages, the sections seen,
 * the clicks listed below and the time the page was in front of the visitor.
 * Nothing typed into a field is sent. Browsers that send "Do Not Track" or
 * "Global Privacy Control" are not counted at all.
 */
(function () {
  "use strict";
  var nav = navigator, doc = document, loc = location;
  if (nav.doNotTrack === "1" || window.doNotTrack === "1" || nav.globalPrivacyControl) return;
  if (loc.pathname.indexOf("/admin") === 0) return;
  if (nav.webdriver) return;

  var URL_ = "/api/t";
  var path = loc.pathname;

  function send(body, beacon) {
    var data = JSON.stringify(body);
    try {
      if (beacon && nav.sendBeacon) {
        nav.sendBeacon(URL_, new Blob([data], { type: "text/plain" }));
        return;
      }
      fetch(URL_, { method: "POST", body: data, keepalive: true, credentials: "same-origin",
        headers: { "Content-Type": "text/plain" } }).catch(function () {});
    } catch (e) { /* statistics never break the page */ }
  }

  /* -- page view -- */
  var ref = "";
  try { if (doc.referrer) { var r = new URL(doc.referrer); if (r.host !== loc.host) ref = r.host; } } catch (e) {}
  var q = new URLSearchParams(loc.search);
  send({
    t: "pv", p: path, r: ref,
    l: doc.documentElement.lang || "",
    w: window.innerWidth || 0,
    us: (q.get("utm_source") || "").slice(0, 60),
    uc: (q.get("utm_campaign") || "").slice(0, 60)
  });

  /* -- engaged time: only while the tab is visible -- */
  var shown = doc.visibilityState === "visible" ? Date.now() : 0, acc = 0;
  function take() {
    if (shown) { acc += Date.now() - shown; shown = doc.visibilityState === "visible" ? Date.now() : 0; }
    var e = acc; acc = 0; return e;
  }
  function flush() { var e = take(); if (e > 500) send({ t: "end", p: path, e: e }, true); }
  doc.addEventListener("visibilitychange", function () {
    if (doc.visibilityState === "hidden") flush();
    else shown = Date.now();
  });
  window.addEventListener("pagehide", flush);
  setInterval(function () { if (doc.visibilityState === "visible") { var e = take(); if (e > 500) send({ t: "end", p: path, e: e }); } }, 30000);

  /* -- actions -- */
  var sent = {};
  function act(name, detail, once) {
    var k = name + "|" + (detail || "");
    if (once && sent[k]) return;
    sent[k] = 1;
    send({ t: "ev", p: path, n: name, d: detail ? String(detail).slice(0, 160) : "" });
  }

  // Planner and page controls, by element id.
  var IDS = {
    plAddWall: "Perete nou", plDupWall: "Perete duplicat", plDelWall: "Perete șters",
    plAddSeg: "Segment adăugat", plDelObj: "Aparat șters", plRecH: "Înălțime recomandată",
    plNext1: "Pas: aparate", plNext2: "Pas: finalizare",
    plStep_wall: "Pas: perete", plStep_objects: "Pas: aparate", plStep_finish: "Pas: finalizare",
    plSvgDl: "Desen descărcat", plPrint: "Tipărire / PDF", plCopyLink: "Link plan copiat",
    plCopyText: "Text cerere copiat", plReset: "Plan resetat",
    plMail: "Cerere trimisă: email", plGmail: "Cerere trimisă: Gmail", plOutlook: "Cerere trimisă: Outlook",
    mailBtn: "Deschis: cerere ofertă", sendMailApp: "Contact: email", sendGmail: "Contact: Gmail",
    sendOutlook: "Contact: Outlook", sendCopy: "Contact: adresă copiată",
    langBtn: "Meniu limbă deschis"
  };
  var CHANGE = { plSysGis: ["Sistem", "Geberit GIS"], plSysDuo: ["Sistem", "Geberit Duofix"],
    plBaseSolid: ["Perete suport", "masiv"], plBaseLight: ["Perete suport", "ușor"],
    plRoom: ["Înălțime cameră"], plPh: ["Înălțime perete"], plDepth: ["Adâncime"],
    plFixL: ["Fixare stânga"], plFixR: ["Fixare dreapta"] };

  doc.addEventListener("click", function (e) {
    var el = e.target && e.target.closest ? e.target.closest("a,button") : null;
    if (!el) return;
    if (el.id && IDS[el.id]) {
      var d = "";
      if (/^pl(Mail|Gmail|Outlook|CopyText|CopyLink|Print|SvgDl)$/.test(el.id)) d = planSummary();
      return act(IDS[el.id], d);
    }
    // The share bar: counted as a share, not as a contact (its Email is a mailto: too).
    if (el.closest(".sharebar")) {
      var net = el.getAttribute("data-share-net") || (el.hasAttribute("data-share-copy") ? "copy" :
        el.hasAttribute("data-share-tiktok") ? "tiktok" : el.hasAttribute("data-share-sheet") ? "sheet" : "");
      return act("Distribuire site", net);
    }
    if (el.classList.contains("pl-add")) return act("Aparat adăugat", el.getAttribute("data-type") || el.textContent.trim());
    if (el.classList.contains("x-item")) return act("Explorare perete", el.textContent.replace(/^\d+/, "").trim(), true);
    if (el.hasAttribute("data-line")) return act("Linie produs", el.getAttribute("data-line"));
    var href = el.getAttribute("href") || "";
    if (href.indexOf("tel:") === 0) return act("Telefon apăsat");
    if (href.indexOf("mailto:") === 0) return act("Email apăsat");
    if (/^\/([a-z]{2}\/)?planer/.test(href)) return act("Deschis planificatorul", el.textContent.trim().slice(0, 40));
    if (href === "#contact") return act("Buton ofertă / contact");
  }, true);

  doc.addEventListener("change", function (e) {
    var el = e.target; if (!el || !el.id || !CHANGE[el.id]) return;
    var c = CHANGE[el.id];
    var v = c[1] || (el.type === "checkbox" ? (el.checked ? "da" : "nu") : String(el.value).slice(0, 8) + " cm");
    act(c[0], v);
  }, true);

  // Language picked from the menu (the first translation is the page opening).
  var firstLang = true;
  doc.addEventListener("tanlas:translated", function () {
    if (firstLang) { firstLang = false; return; }
    act("Limbă schimbată", doc.documentElement.lang, true);
  });

  // Plan summary at the moment a plan is sent: counts only, no names or text.
  function planSummary() {
    try {
      var raw = localStorage.getItem("tanlas-planner-v1");
      if (!raw) return "";
      var b = raw.replace(/-/g, "+").replace(/_/g, "/");
      while (b.length % 4) b += "=";
      var p = JSON.parse(decodeURIComponent(escape(atob(b))));
      var types = {}, walls = p.w || [];
      walls.forEach(function (w) {
        (w[8] || []).forEach(function (o) { types[o[0]] = (types[o[0]] || 0) + 1; });
      });
      var parts = Object.keys(types).map(function (k) { return types[k] + "× " + k; });
      var sys = walls.map(function (w) { return w[1] ? "Duofix" : "GIS"; }).join("/");
      return walls.length + (walls.length === 1 ? " perete " : " pereți ") + sys + (parts.length ? ": " + parts.join(", ") : "");
    } catch (e) { return ""; }
  }

  /* -- sections actually seen (half on screen for a second) -- */
  if ("IntersectionObserver" in window) {
    var timers = {};
    var io = new IntersectionObserver(function (list) {
      list.forEach(function (en) {
        var id = en.target.id;
        if (en.isIntersecting) {
          timers[id] = setTimeout(function () { act("Secțiune văzută", id, true); io.unobserve(en.target); }, 1000);
        } else { clearTimeout(timers[id]); }
      });
    }, { threshold: 0.35 });
    doc.querySelectorAll("main section[id], section.sec[id]").forEach(function (s) { io.observe(s); });
  }
})();
