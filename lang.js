/*
 * Which language the site opens in.
 *
 * German at /, and the language of the address under /<code>/ (/fr/,
 * /ja/planer/), where scripts/build-pages.py writes each language into pages
 * of its own. An older link with ?lang=xx is sent on to that address.
 *
 * Neither the browser's language nor an earlier pick from the menu decides
 * anything here: Tanlas Modul is a Swiss company in German-speaking
 * Schaffhausen, and every visit starts in German. The menu still switches the
 * page to any of the other 37 languages for as long as the visitor reads it.
 */
(function (global) {
  var DEFAULT = "de";

  // Every locale that exists under /locales: the 38 languages of
  // rotabo.app -- the 24 official languages of the European Union, plus
  // Chinese, Arabic, Japanese, Korean, Russian, Turkish, Hindi, Bengali,
  // Urdu, Indonesian, Malay, Vietnamese, Thai and Swahili. Kept in step with that
  // directory by scripts/check-locales.mjs, which fails if they disagree.
  var CODES = [
    "de","en","fr","it","es","pt","nl","ro","pl","cs","sk","hu","bg","el",
    "hr","sl","da","sv","fi","et","lv","lt","mt","ga","zh","ar","ja","ko",
    "ru","tr","hi","bn","ur","id","ms","vi","th","sw"
  ];

  // /fr/, /fr/planer/: the page is that language, written into the markup
  // by scripts/build-pages.py.
  function fromPath(supported) {
    var m = /^\/([a-z]{2})\//.exec(global.location.pathname || "");
    return m && supported.indexOf(m[1]) !== -1 ? m[1] : null;
  }

  function fromAddress(supported) {
    try {
      var m = /[?&]lang=([a-zA-Z-]{2,10})/.exec(global.location.search || "");
      if (!m) return null;
      var base = m[1].toLowerCase().split("-")[0];
      return supported.indexOf(base) !== -1 ? base : null;
    } catch (e) { return null; }
  }

  global.TanlasLang = {
    CODES: CODES,
    DEFAULT: DEFAULT,
    // supported: optional list of codes the calling page actually offers.
    preferred: function (supported) {
      var list = (supported && supported.length) ? supported : CODES;
      return fromPath(list) || fromAddress(list) || DEFAULT;
    },
    // The address of the page being read in another language: /planer/ in
    // French is /fr/planer/. Null where the page has no copies per language.
    path: function (code) {
      var page = global.document.documentElement.getAttribute("data-page");
      if (page !== "home" && page !== "planner") return null;
      return (code === DEFAULT ? "/" : "/" + code + "/") + (page === "planner" ? "planer/" : "");
    }
  };

  // An old link, /?lang=fr, opens the French page at its own address.
  var page = global.document.documentElement.getAttribute("data-page");
  var asked = fromAddress(CODES);
  if (asked && !fromPath(CODES) && (page === "home" || page === "planner")) {
    var target = global.TanlasLang.path(asked);
    var rest = (global.location.search || "").replace(/([?&])lang=[^&]*&?/, "$1").replace(/[?&]$/, "");
    if (target) global.location.replace(target + rest + (global.location.hash || ""));
  }
})(window);
