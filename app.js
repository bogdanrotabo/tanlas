/*
 * The page's behaviour: the drawings, the wall explorer, the menu.
 *
 * The wall is drawn once, in the explorer's <svg id="xSvg">, and copied from
 * there into the hero and the three module tiles. One geometry, so the five
 * pictures cannot drift apart; each copy is then styled by its own data-line.
 */
(function () {
  "use strict";

  var doc = document;
  var $ = function (sel, root) { return (root || doc).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); };
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------------------------- the drawings -- */

  var art = doc.getElementById("wallArt");

  function copyWall() {
    if (!art) return;
    $$("svg[data-wall]").forEach(function (svg) {
      var slot = $(".wall__slot", svg);
      if (!slot || slot.childNodes.length) return;
      var copy = art.cloneNode(true);
      copy.removeAttribute("id");
      slot.appendChild(copy);
    });
  }

  // The hero's wall draws itself line by line, then water runs through the
  // supply pipes. Every stroked shape is given pathLength=1 so one pair of
  // dash values animates them all, whatever their real length.
  function animateHero() {
    var hero = $(".wall--hero");
    if (!hero) return;
    var shapes = $$(".wall__slot rect, .wall__slot path, .wall__slot line, .wall__slot circle", hero)
      .filter(function (el) { return !el.closest(".w-ins"); });

    if (reduced) return;

    shapes.forEach(function (el, i) {
      el.setAttribute("pathLength", "1");
      // A class, not the attribute, is what the stylesheet selects on: Chrome
      // does not restyle descendants matched by [pathLength] when a class on
      // the <svg> changes, and the wall then stays undrawn.
      el.classList.add("d");
      el.style.setProperty("--i", i);
    });
    hero.classList.add("is-arming");

    // A second, thin copy of the water pipes carries the moving highlight.
    var water = $(".wall__slot .w-water", hero);
    if (water) {
      var flow = water.cloneNode(true);
      flow.setAttribute("class", "w-flow");
      $$("[class]", flow).forEach(function (el) { el.removeAttribute("class"); });
      $$("path", flow).forEach(function (p) {
        p.setAttribute("pathLength", "1");
        p.removeAttribute("style");
      });
      water.parentNode.appendChild(flow);
    }

    var started = false;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (started) return;
        started = true;
        hero.classList.remove("is-arming");
        hero.classList.add("is-live");
        var total = shapes.length * 34 + 1300;
        setTimeout(function () { hero.classList.add("is-flowing"); }, total);
      });
    });
    // No frame within a second and a half means nothing is being painted --
    // a tab opened in the background, a preview that renders once. The wall
    // is then simply shown finished, rather than left as an empty outline
    // waiting for an animation nobody will see.
    setTimeout(function () {
      if (started) return;
      started = true;
      hero.classList.remove("is-arming");
    }, 1500);
  }

  /* ------------------------------------------------ the explorer -- */

  // What each numbered part is in each line. A string starting with "@" is a
  // dictionary key; anything else is a product name and is never translated.
  var LINES = ["basic", "complete", "premium"];
  var SPOTS = {
    1: { on: [1, 1, 1], value: ["Geberit GIS / Duofix", "Geberit GIS / Duofix", "Geberit GIS / Duofix"],
         note: ["@planning.c1_text", "@planning.c1_text", "@planning.c1_text"] },
    2: { on: [1, 1, 1], value: ["@compare.appliances_basic", "@compare.appliances_full", "@compare.appliances_full"],
         note: ["@modules.basic_text", "@modules.complete_text", "@modules.premium_text"] },
    3: { on: [1, 1, 1], value: ["@compare.water_basic", "@compare.water_complete", "FlowFit"],
         note: ["@planning.c2_text", "@planning.c2_text", "@planning.c2_text"] },
    4: { on: [1, 1, 1], value: ["PE-HD", "PE-HD", "Geberit Silent-db20"], note: ["", "", ""] },
    5: { on: [0, 1, 1], value: ["@compare.sound_basic", "@compare.sound_complete", "@compare.sound_premium"], note: ["", "", ""] },
    6: { on: [0, 0, 1], value: ["@compare.heating_none", "@compare.heating_none", "@compare.heating_premium"],
         note: ["", "", "@planning.c3_heating"] },
    7: { on: [0, 0, 1], value: ["@compare.aquaclean_request", "@compare.aquaclean_request", "@compare.aquaclean_included"],
         note: ["@planning.c3_shower", "@planning.c3_shower", "@planning.c3_shower"] }
  };

  // German, for the moment before a dictionary has arrived: read from the
  // markup itself, which carries every one of these strings somewhere.
  function fromMarkup(path) {
    var el = $('[data-i18n="' + path + '"]');
    return el ? el.textContent : "";
  }
  function say(token) {
    if (!token) return "";
    if (token.charAt(0) !== "@") return token;
    var path = token.slice(1);
    var val = window.tanlasT ? window.tanlasT(path) : null;
    return val || fromMarkup(path);
  }

  var state = { line: "complete", spot: 1 };
  var xSvg = doc.getElementById("xSvg");

  function paint() {
    var li = LINES.indexOf(state.line);
    doc.body.setAttribute("data-line", state.line);
    if (xSvg) {
      xSvg.setAttribute("data-line", state.line);
      xSvg.setAttribute("data-spot", state.spot);
    }
    // A radio group is one stop for the Tab key: only the chosen line is in
    // the tab order, and the arrow keys move between the three.
    $$(".seg button").forEach(function (b) {
      var on = b.getAttribute("data-line") === state.line;
      b.setAttribute("aria-checked", on ? "true" : "false");
      b.setAttribute("tabindex", on ? "0" : "-1");
    });
    $$(".x-item").forEach(function (btn) {
      var n = +btn.getAttribute("data-spot");
      var spec = SPOTS[n];
      var open = n === state.spot;
      btn.classList.toggle("is-off", !spec.on[li]);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      $("[data-v]", btn).textContent = say(spec.value[li]);
      btn.nextElementSibling.textContent = say(spec.note[li]);
    });
    $$(".hs").forEach(function (g) {
      var n = +g.getAttribute("data-spot");
      g.classList.toggle("is-off", !SPOTS[n].on[li]);
      g.classList.toggle("is-on", n === state.spot);
    });
  }

  function setLine(line) {
    if (LINES.indexOf(line) === -1) return;
    state.line = line;
    paint();
  }
  function setSpot(n) {
    if (!SPOTS[n]) return;
    state.spot = n;
    paint();
  }

  function wireExplorer() {
    // Anything on the page that names a line selects it: the three buttons,
    // the table's column headings, the tiles' links, the footer's.
    doc.addEventListener("click", function (e) {
      var lineEl = e.target.closest("[data-line]");
      if (lineEl && lineEl.tagName !== "BODY" && lineEl.tagName !== "svg" && !lineEl.closest("svg")) {
        setLine(lineEl.getAttribute("data-line"));
      }
      var item = e.target.closest(".x-item");
      if (item) setSpot(+item.getAttribute("data-spot"));
      var hs = e.target.closest(".hs");
      if (hs) setSpot(+hs.getAttribute("data-spot"));
    });

    // Arrow keys move between the three lines, as a radio group should.
    var seg = $(".seg");
    if (seg) {
      seg.addEventListener("keydown", function (e) {
        var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!step) return;
        if (doc.documentElement.dir === "rtl" && (e.key === "ArrowRight" || e.key === "ArrowLeft")) step = -step;
        e.preventDefault();
        var next = LINES[(LINES.indexOf(state.line) + step + LINES.length) % LINES.length];
        setLine(next);
        var btn = $('.seg button[data-line="' + next + '"]');
        if (btn) btn.focus();
      });
    }
    paint();
  }

  /* --------------------------------------------- header and menu -- */

  function wireHeader() {
    var hdr = $(".hdr");
    var toggle = doc.getElementById("navToggle");
    var toTop = doc.getElementById("toTop");
    if (!hdr) return;

    function closeMenu() {
      hdr.classList.remove("is-open");
      if (toggle) toggle.setAttribute("aria-expanded", "false");
    }
    if (toggle) {
      toggle.addEventListener("click", function () {
        var open = !hdr.classList.contains("is-open");
        hdr.classList.toggle("is-open", open);
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
      });
    }
    $$(".hdr__nav a").forEach(function (a) { a.addEventListener("click", closeMenu); });
    doc.addEventListener("keydown", function (e) { if (e.key === "Escape") closeMenu(); });

    var ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        var y = window.scrollY || 0;
        hdr.classList.toggle("is-stuck", y > 8);
        if (toTop) toTop.classList.toggle("is-on", y > 700);
        ticking = false;
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    // The section being read is marked in the main navigation.
    var links = $$('.hdr__nav a[href^="#"]:not(.m-only)');
    var byId = {};
    links.forEach(function (a) { byId[a.getAttribute("href").slice(1)] = a; });
    if ("IntersectionObserver" in window) {
      var spy = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          links.forEach(function (a) { a.classList.remove("is-here"); });
          var a = byId[en.target.id];
          if (a) a.classList.add("is-here");
        });
      }, { rootMargin: "-45% 0px -50% 0px" });
      $$("main section[id]").forEach(function (s) { spy.observe(s); });
    }
  }

  /* ------------------------------------------------------ reveal -- */

  function wireReveal() {
    var els = $$("[data-reveal]");
    function showAll() { els.forEach(function (el) { el.classList.add("is-in"); }); }
    if (reduced || !("IntersectionObserver" in window)) { showAll(); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add("is-in");
        io.unobserve(en.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    els.forEach(function (el) { io.observe(el); });
    // Nothing on this page may stay invisible because an observer never
    // fired -- a hidden tab, a print preview, a browser doing something new.
    setTimeout(showAll, 6000);
  }

  /* ------------------------------------------- sending documents -- */

  var MAIL = "info@tanlas.ch";

  // Subject and body in the language being read. The body is the four
  // details the quote needs, each followed by a colon to write after.
  function letter() {
    var subject = say("@quote.mail_subject") || "Quote request";
    var body = ["d1", "d2", "d3", "d4"].map(function (k) { return say("@quote." + k) + ": "; }).join("\n") + "\n\n";
    return { subject: subject, body: body };
  }

  function refreshMail() {
    var l = letter();
    var s = encodeURIComponent(l.subject), b = encodeURIComponent(l.body), to = encodeURIComponent(MAIL);
    var mailto = "mailto:" + MAIL + "?subject=" + s + "&body=" + b;
    var set = function (id, href) { var el = doc.getElementById(id); if (el) el.setAttribute("href", href); };
    set("mailBtn", mailto);
    set("sendMailApp", mailto);
    set("sendGmail", "https://mail.google.com/mail/?view=cm&fs=1&to=" + to + "&su=" + s + "&body=" + b);
    set("sendOutlook", "https://outlook.live.com/mail/0/deeplink/compose?to=" + to + "&subject=" + s + "&body=" + b);
  }

  // The clipboard API first; if the browser has none, or refuses it (some
  // do, inside a modal or without a permission), the older copy command.
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return copyOld(text); });
    }
    return copyOld(text);
  }

  // A selected, off-screen field and the copy command. It is placed inside
  // the open dialog: a modal dialog makes the rest of the page inert, and a
  // field outside it cannot be selected.
  function copyOld(text) {
    return new Promise(function (resolve, reject) {
      var t = doc.createElement("textarea");
      t.value = text;
      t.setAttribute("readonly", "");
      t.className = "offscreen";
      var host = doc.getElementById("sendDlg") || doc.body;
      host.appendChild(t);
      t.select();
      var ok = false;
      try { ok = doc.execCommand("copy"); } catch (e) { ok = false; }
      host.removeChild(t);
      ok ? resolve() : reject(new Error("copy failed"));
    });
  }

  function wireSend() {
    var btn = doc.getElementById("mailBtn");
    var dlg = doc.getElementById("sendDlg");
    // Without <dialog> support the button simply stays a mailto: link.
    if (!btn || !dlg || typeof dlg.showModal !== "function") return;

    var done = doc.getElementById("sendCopied");
    // Every mail link on the page opens the choice -- the quote button and
    // the address in the contact card and the footer alike -- except the
    // one inside the choice, which is the mail program itself.
    $$('a[href^="mailto:"]').forEach(function (a) {
      if (dlg.contains(a)) return;
      a.setAttribute("aria-haspopup", "dialog");
      a.addEventListener("click", function (e) {
        e.preventDefault();
        refreshMail();
        if (done) done.textContent = "";
        dlg.showModal();
      });
    });
    doc.getElementById("sendClose").addEventListener("click", function () { dlg.close(); });
    // A click on the dimmed backdrop lands on the dialog element itself.
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
    // Choosing a way to write is the end of the choice.
    $$(".send__opt[href]", dlg).forEach(function (a) {
      a.addEventListener("click", function () { setTimeout(function () { dlg.close(); }, 50); });
    });
    doc.getElementById("sendCopy").addEventListener("click", function () {
      copyText(MAIL).then(function () {
        if (done) done.textContent = say("@send.copied") || "Copied";
      }, function () {
        if (done) done.textContent = MAIL;
      });
    });
  }

  /* ------------------------------------------------- hero tagline -- */

  // PLANUNG · MONTAGE · SERVICE: a dot stands only between two words on the
  // same line. Where the line breaks, the dot at its end is taken out and the
  // break is kept as it was, so the next word does not climb back up.
  // The text comes from the dictionary as one string, and comes again
  // whole on every change of language; it is split into words here.
  var tagline = $(".hero-tagline");

  function buildTagline() {
    if (!tagline) return;
    var words = tagline.textContent.split("·")
      .map(function (w) { return w.trim(); }).filter(Boolean);
    tagline.textContent = "";
    words.forEach(function (w, i) {
      if (i) {
        var dot = doc.createElement("span");
        dot.className = "hero-tagline__dot";
        dot.setAttribute("aria-hidden", "true");
        dot.textContent = " ·";
        tagline.appendChild(dot);
        tagline.appendChild(doc.createTextNode(" "));
      }
      var word = doc.createElement("span");
      word.className = "hero-tagline__w";
      word.textContent = w;
      tagline.appendChild(word);
    });
    fitTagline();
  }

  function fitTagline() {
    if (!tagline) return;
    var words = $$(".hero-tagline__w", tagline);
    var dots = $$(".hero-tagline__dot", tagline);
    dots.forEach(function (d) { d.classList.remove("is-end"); });
    // In order: taking one dot out can move the lines after it.
    dots.forEach(function (d, i) {
      var before = words[i].getBoundingClientRect();
      var after = words[i + 1].getBoundingClientRect();
      if (after.top > before.top + before.height / 2) d.classList.add("is-end");
    });
  }

  var taglineFrame = 0;
  window.addEventListener("resize", function () {
    cancelAnimationFrame(taglineFrame);
    taglineFrame = requestAnimationFrame(fitTagline);
  });

  /* -------------------------------------------------------- start -- */

  function start() {
    buildTagline();
    copyWall();
    animateHero();
    wireExplorer();
    wireHeader();
    wireReveal();
    refreshMail();
    wireSend();
  }

  // A new language repaints the explorer's text, which is written here
  // rather than in the markup, and the subject line of the mail link.
  doc.addEventListener("tanlas:translated", function () {
    buildTagline();
    paint();
    refreshMail();
  });

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start);
  else start();
})();
