/*
 * Which language the site opens in.
 *
 * The address decides. German lives at / and /planer/; every other language
 * has its own copy of each page at /xx/ and /xx/planer/, written out in that
 * language by scripts/build-languages.py so a search engine can find and
 * index it (with hreflang between them). The menu moves to that address.
 *
 * An old link with ?lang=xx is sent to the language's own address, once.
 *
 * Neither the browser's language nor an earlier pick from the menu decides
 * anything: Tanlas Modul is a Swiss company in German-speaking Schaffhausen,
 * and a visit to / is a visit in German.
 */
(function (global) {
  var DEFAULT = "de";

  // Every locale that exists under /locales: the 24 official languages of
  // the European Union, Chinese and Arabic, and twelve more, the same
  // thirty-eight rotabo.app and selfies.lol carry. Kept in step with that
  // directory by scripts/check-locales.mjs, which fails if they disagree.
  var CODES = [
    "de","en","fr","it","es","pt","nl","ro","pl","cs","sk","hu","bg","el",
    "hr","sl","da","sv","fi","et","lv","lt","mt","ga","zh","ar",
    "ja","ko","ru","ms","hi","sw","vi","th","id","tr","bn","ur"
  ];

  // The language an address carries in its first segment: /fr/, /fr/planer/.
  function fromPath(supported) {
    try {
      var m = /^\/([a-z]{2})(\/|$)/.exec(global.location.pathname || "");
      return m && m[1] !== DEFAULT && supported.indexOf(m[1]) !== -1 ? m[1] : null;
    } catch (e) { return null; }
  }

  // The same page in another language: / <-> /fr/, /planer/ <-> /fr/planer/.
  function addressFor(code) {
    var loc = global.location;
    var rest = (loc.pathname || "/").replace(/^\/[a-z]{2}(?=\/|$)/, function (seg) {
      return CODES.indexOf(seg.slice(1)) !== -1 ? "" : seg;
    }) || "/";
    var search = (loc.search || "").replace(/([?&])lang=[^&]*&?/, "$1").replace(/[?&]$/, "");
    return (code === DEFAULT ? "" : "/" + code) + rest + search + (loc.hash || "");
  }

  function fromAddress(supported) {
    try {
      var m = /[?&]lang=([a-zA-Z-]{2,10})/.exec(global.location.search || "");
      if (!m) return null;
      var base = m[1].toLowerCase().split("-")[0];
      return supported.indexOf(base) !== -1 ? base : null;
    } catch (e) { return null; }
  }

  // An old ?lang=xx link goes to that language's own page, so there is one
  // address per language. Not on the 404 page, which has no copies.
  (function () {
    var asked = fromAddress(CODES);
    var path = global.location.pathname || "/";
    if (!asked || fromPath(CODES) || !/^\/(planer\/)?$/.test(path)) return;
    try { global.location.replace(addressFor(asked)); } catch (e) {}
  })();

  global.TanlasLang = {
    CODES: CODES,
    DEFAULT: DEFAULT,
    addressFor: addressFor,
    // supported: optional list of codes the calling page actually offers.
    preferred: function (supported) {
      var list = (supported && supported.length) ? supported : CODES;
      return fromPath(list) || fromAddress(list) || DEFAULT;
    }
  };
})(window);
