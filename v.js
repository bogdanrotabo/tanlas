/* Visitors and who is online, beside "Swiss made · Available worldwide".
 *
 * Two numbers from /api/visits on this same site (the Tanlas Worker): no
 * third-party request, no cookie, nothing stored on the device. Hidden until
 * the numbers arrive, so a reader never sees an invented figure.
 */
(function () {
  "use strict";
  var hosts = document.querySelectorAll(".hero-origin, .band-origin");
  if (!hosts.length || !window.fetch) return;
  var WORDS = {
    de: ["Besucher", "online"], en: ["visitors", "online"], fr: ["visiteurs", "en ligne"], it: ["visitatori", "online"],
    ro: ["vizitatori", "online acum"], es: ["visitantes", "en línea"], pt: ["visitantes", "online"], nl: ["bezoekers", "online"],
    pl: ["odwiedzających", "online"], cs: ["návštěvníků", "online"], sk: ["návštevníkov", "online"], sl: ["obiskovalcev", "na spletu"],
    hr: ["posjetitelja", "online"], hu: ["látogató", "online"], bg: ["посетители", "онлайн"], el: ["επισκέπτες", "συνδεδεμένοι"],
    da: ["besøgende", "online"], sv: ["besökare", "online"], fi: ["kävijää", "paikalla"], et: ["külastajat", "võrgus"],
    lv: ["apmeklētāji", "tiešsaistē"], lt: ["lankytojų", "prisijungę"], ga: ["cuairteoirí", "ar líne"], mt: ["viżitaturi", "online"],
    ru: ["посетителей", "онлайн"], tr: ["ziyaretçi", "çevrimiçi"], ar: ["زائر", "متصل الآن"], ur: ["زائرین", "آن لائن"],
    hi: ["आगंतुक", "ऑनलाइन"], bn: ["দর্শক", "অনলাইনে"], zh: ["位访客", "人在线"], ja: ["人の訪問者", "人がオンライン"],
    ko: ["명 방문", "명 접속 중"], th: ["ผู้เยี่ยมชม", "ออนไลน์"], vi: ["khách", "đang trực tuyến"], id: ["pengunjung", "online"],
    ms: ["pelawat", "dalam talian"], sw: ["wageni", "mtandaoni"]
  };
  var pills = [];
  for (var i = 0; i < hosts.length; i++) {
    var s = document.createElement("p");
    s.className = "visits-pill";
    s.hidden = true;
    s.innerHTML = '<span><b dir="ltr"></b> <span></span></span><span class="visits-on"><i aria-hidden="true"></i><b dir="ltr"></b> <span></span></span>';
    hosts[i].appendChild(s);
    pills.push(s);
  }
  var last = null;
  function code() { return (document.documentElement.lang || "de").toLowerCase().split("-")[0]; }
  function fmt(n) { try { return new Intl.NumberFormat(code()).format(n); } catch (e) { return String(n); } }
  function paint() {
    if (!last) return;
    var w = WORDS[code()] || WORDS.de;
    pills.forEach(function (p) {
      var b = p.querySelectorAll("b"), t = p.querySelectorAll("b + span");
      b[0].textContent = fmt(last.total); t[0].textContent = w[0];
      b[1].textContent = fmt(last.online); t[1].textContent = w[1];
      p.hidden = false;
    });
  }
  function load() {
    if (document.visibilityState === "hidden") return;
    fetch("/api/visits", { credentials: "same-origin", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && isFinite(d.total) && isFinite(d.online) && d.total >= 0 && d.online >= 0) { last = d; paint(); }
      }).catch(function () {});
  }
  load();
  setInterval(load, 20000);
})();
