/*
 * The dictionaries and the language menu.
 *
 * This is the mechanism rotabo.app uses, carried over as it is: one JSON
 * file per language under /locales, elements that name their string with
 * data-i18n, a menu with a search box that becomes a bottom sheet on a
 * phone, and Arabic and Urdu turning the whole document right-to-left.
 *
 * German is written into the markup -- it is the language every visit opens
 * in -- so the page reads correctly before any dictionary has arrived, still
 * reads correctly if one never does, and a link preview (which runs no
 * script) shows German. scripts/apply-german.py writes it in from de.json.
 */
(function () {
  // flag: the two-letter country whose picture stands for the language in
  // the menu, under /flags.
  var LANGS = [
    { code: "de", name: "Deutsch",     flag: "de" }, { code: "en", name: "English",     flag: "gb" },
    { code: "fr", name: "Français",    flag: "fr" }, { code: "it", name: "Italiano",    flag: "it" },
    { code: "es", name: "Español",     flag: "es" }, { code: "pt", name: "Português",   flag: "pt" },
    { code: "nl", name: "Nederlands",  flag: "nl" }, { code: "ro", name: "Română",      flag: "ro" },
    { code: "pl", name: "Polski",      flag: "pl" }, { code: "cs", name: "Čeština",     flag: "cz" },
    { code: "sk", name: "Slovenčina",  flag: "sk" }, { code: "hu", name: "Magyar",      flag: "hu" },
    { code: "bg", name: "Български",   flag: "bg" }, { code: "el", name: "Ελληνικά",    flag: "gr" },
    { code: "hr", name: "Hrvatski",    flag: "hr" }, { code: "sl", name: "Slovenščina", flag: "si" },
    { code: "da", name: "Dansk",       flag: "dk" }, { code: "sv", name: "Svenska",     flag: "se" },
    { code: "fi", name: "Suomi",       flag: "fi" }, { code: "et", name: "Eesti",       flag: "ee" },
    { code: "lv", name: "Latviešu",    flag: "lv" }, { code: "lt", name: "Lietuvių",    flag: "lt" },
    { code: "mt", name: "Malti",       flag: "mt" }, { code: "ga", name: "Gaeilge",     flag: "ie" },
    { code: "zh", name: "中文",         flag: "cn" }, { code: "ar", name: "العربية",     flag: "sa" },
    { code: "ja", name: "日本語",       flag: "jp" }, { code: "ko", name: "한국어",       flag: "kr" },
    { code: "ru", name: "Русский",     flag: "ru" }, { code: "tr", name: "Türkçe",      flag: "tr" },
    { code: "hi", name: "हिन्दी",        flag: "in" }, { code: "bn", name: "বাংলা",        flag: "bd" },
    { code: "ur", name: "اردو",        flag: "pk" }, { code: "id", name: "Bahasa Indonesia", flag: "id" },
    { code: "ms", name: "Bahasa Melayu", flag: "my" }, { code: "vi", name: "Tiếng Việt", flag: "vn" },
    { code: "th", name: "ไทย",          flag: "th" }, { code: "sw", name: "Kiswahili",   flag: "ke" }
  ];
  var RTL_LANGS = ["ar", "ur"];
  var DEFAULT = (window.TanlasLang && window.TanlasLang.DEFAULT) || "de";
  var VERSION = "23";
  var cache = {};

  function getPath(obj, path) {
    return path.split(".").reduce(function (o, k) {
      return (o && o[k] !== undefined) ? o[k] : undefined;
    }, obj);
  }

  function flagImg(lang, alt) {
    return '<img class="flagimg" src="/flags/' + lang.flag + '.png" alt="' + (alt || "") + '" decoding="async">';
  }

  // Lookup for anything built in JavaScript rather than markup (the wall
  // explorer writes its own text). Per-key English fallback: a dictionary
  // with a gap shows the English string, never the raw key path.
  window.tanlasT = function (path) {
    var code = document.documentElement.getAttribute("lang") || "en";
    var dict = cache[code] || cache.en;
    var val = dict ? getPath(dict, path) : undefined;
    if (val === undefined && cache.en) val = getPath(cache.en, path);
    return val === undefined ? null : val;
  };

  function applyTranslations(dict) {
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var val = getPath(dict, el.getAttribute("data-i18n"));
      if (val !== undefined) el.textContent = val;
    });
    // Text only, never markup: there is deliberately no data-i18n-html here,
    // so nothing in a dictionary can ever become HTML on the page.
    document.querySelectorAll("[data-i18n-placeholder]").forEach(function (el) {
      var val = getPath(dict, el.getAttribute("data-i18n-placeholder"));
      if (val !== undefined) el.setAttribute("placeholder", val);
    });
    document.querySelectorAll("[data-i18n-label]").forEach(function (el) {
      var val = getPath(dict, el.getAttribute("data-i18n-label"));
      if (val !== undefined) el.setAttribute("aria-label", val);
    });
    // The tab title and the description a search engine shows belong to the
    // language as much as the headline does.
    var page = document.documentElement.getAttribute("data-page") || "home";
    var group = page === "planner" ? "planner.meta_" : "meta.";
    var title = getPath(dict, page === "notfound" ? "notfound.title" : group + "title");
    if (title) document.title = page === "notfound" ? title + " — Tanlas Modul" : title;
    var desc = getPath(dict, group + "description");
    var meta = document.querySelector('meta[name="description"]');
    if (desc && meta && page !== "notfound") meta.setAttribute("content", desc);

    document.dispatchEvent(new CustomEvent("tanlas:translated", { detail: { dict: dict } }));
  }

  function setLangUI(code) {
    var lang = LANGS.find(function (l) { return l.code === code; }) || LANGS[0];
    var flag = document.getElementById("langBtnFlag");
    if (flag) flag.innerHTML = flagImg(lang, "");
    var label = document.getElementById("langBtnLabel");
    if (label) label.textContent = lang.name;
    var codeEl = document.getElementById("langBtnCode");
    if (codeEl) codeEl.textContent = lang.code.toUpperCase();
    document.querySelectorAll(".lang-option").forEach(function (btn) {
      var on = btn.getAttribute("data-code") === code;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-current", on ? "true" : "false");
    });
    document.documentElement.setAttribute("lang", code);
    if (document.documentElement.getAttribute("data-page") !== "notfound") relink(code);
    document.documentElement.setAttribute("dir", RTL_LANGS.indexOf(code) !== -1 ? "rtl" : "ltr");
  }

  // Guards against two rapid clicks whose fetches resolve out of order:
  // only the latest selection may repaint the page.
  var loadSeq = 0;
  var enWarm = null;
  function warmEnglish() {
    if (cache.en || enWarm) return;
    enWarm = fetch("/locales/en.json?v=" + VERSION)
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (dict) { if (dict && !cache.en) cache.en = dict; })
      .catch(function () { enWarm = null; });
  }

  function loadLang(code) {
    var seq = ++loadSeq;
    if (code !== "en") warmEnglish();
    if (cache[code]) {
      // Language and direction go on the document first, so anything that
      // listens for the repaint reads the language the visitor has arrived
      // in rather than the one they have just left.
      setLangUI(code);
      applyTranslations(cache[code]);
      return Promise.resolve();
    }
    return fetch("/locales/" + code + ".json?v=" + VERSION)
      .then(function (res) {
        if (!res.ok) throw new Error("Failed to load " + code);
        return res.json();
      })
      .then(function (dict) {
        cache[code] = dict;
        if (seq !== loadSeq) return;
        setLangUI(code);
        applyTranslations(dict);
      })
      .catch(function (err) {
        console.error("i18n:", err);
        // The markup is already German, so a dictionary that fails to arrive
        // leaves the page in German rather than half in another language.
        if (seq === loadSeq && code !== DEFAULT) return loadLang(DEFAULT);
      });
  }

  // A pick from the menu applies to the page being read and is not stored:
  // the next visit opens in German again, as every visit does.
  // The page switches in place, so nothing typed or drawn is lost, and the
  // address becomes that language's own (/fr/, /fr/planer/), so a reload, a
  // bookmark or a shared link stays in it.
  function selectLang(code) {
    loadLang(code);
    closePanel();
    var path = window.TanlasLang && window.TanlasLang.path ? window.TanlasLang.path(code) : null;
    if (!path) return;
    try {
      var search = location.search.replace(/([?&])lang=[^&]*&?/, "$1").replace(/[?&]$/, "");
      history.replaceState(history.state, "", path + search + location.hash);
    } catch (e) { /* the page is still in the new language */ }
  }

  // Links between the site's own pages follow the language being read.
  function relink(code) {
    var p = code === DEFAULT ? "/" : "/" + code + "/";
    document.querySelectorAll("a[href^='/']").forEach(function (a) {
      var m = /^\/(?:[a-z]{2}\/)?(planer\/.*|#.*|)$/.exec(a.getAttribute("href"));
      if (m) a.setAttribute("href", p + m[1]);
      // The Impressum and the privacy policy are in German and English only.
      var legal = /^\/(?:en\/)?(impressum|datenschutz)\/$/.exec(a.getAttribute("href"));
      if (legal) a.setAttribute("href", (code === DEFAULT ? "/" : "/en/") + legal[1] + "/");
    });
  }

  function openPanel() {
    document.getElementById("langPanel").classList.add("open");
    document.getElementById("langBtn").setAttribute("aria-expanded", "true");
    document.getElementById("langSearch").value = "";
    filterList("");
    // On a phone the panel is a bottom sheet meant to be scrolled, not typed
    // into: focusing the search field there only raises the keyboard over
    // the list.
    if (window.innerWidth > 640) document.getElementById("langSearch").focus();
  }
  function closePanel() {
    var panel = document.getElementById("langPanel");
    if (!panel) return;
    panel.classList.remove("open");
    document.getElementById("langBtn").setAttribute("aria-expanded", "false");
  }
  function togglePanel() {
    document.getElementById("langPanel").classList.contains("open") ? closePanel() : openPanel();
  }

  function filterList(query) {
    var q = query.trim().toLowerCase();
    var any = false;
    document.querySelectorAll(".lang-option").forEach(function (btn) {
      var match = btn.getAttribute("data-search").indexOf(q) !== -1;
      btn.style.display = match ? "flex" : "none";
      if (match) any = true;
    });
    document.getElementById("langEmpty").style.display = any ? "none" : "block";
  }

  function buildList() {
    var list = document.getElementById("langList");
    LANGS.forEach(function (lang) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lang-option";
      btn.setAttribute("data-code", lang.code);
      btn.setAttribute("lang", lang.code);
      btn.setAttribute("data-search", (lang.name + " " + lang.code).toLowerCase());
      btn.innerHTML = '<span class="lo-name">' + flagImg(lang, "") + "<span>" + lang.name + "</span></span>"
        + '<span class="lo-code">' + lang.code.toUpperCase() + "</span>";
      btn.addEventListener("click", function () { selectLang(lang.code); });
      list.appendChild(btn);
    });
    var empty = document.createElement("div");
    empty.id = "langEmpty";
    empty.className = "lang-empty";
    empty.setAttribute("data-i18n", "lang_selector.no_matches");
    empty.textContent = "No matches";
    empty.style.display = "none";
    list.appendChild(empty);
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (!document.getElementById("langList")) return;
    buildList();
    document.getElementById("langBtn").addEventListener("click", togglePanel);
    document.getElementById("langPanelClose").addEventListener("click", closePanel);
    document.getElementById("langSearch").addEventListener("input", function (e) { filterList(e.target.value); });
    document.addEventListener("click", function (e) {
      var switcher = document.querySelector(".lang-switcher");
      if (switcher && !switcher.contains(e.target)) closePanel();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closePanel();
    });

    // lang.js holds the order of authority; LANGS is passed in because this
    // file owns the menu and decides what is in it.
    var codes = LANGS.map(function (l) { return l.code; });
    var initial = window.TanlasLang ? window.TanlasLang.preferred(codes) : "en";
    loadLang(initial);
  });
})();
