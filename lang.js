/*
 * Which language the site opens in.
 *
 * The same order of authority as rotabo.app, with one step in front of it:
 *
 *   0. ?lang=xx in the address. Somebody was sent a link in a language on
 *      purpose; that link has to open in it. It is not saved -- following a
 *      link is not the same as choosing.
 *   1. A saved choice. The visitor picked from the menu; nothing overrides
 *      that.
 *   2. navigator.languages, in the visitor's own order of preference.
 *   3. English.
 *
 * A detected language is deliberately NOT saved. Only picking from the menu
 * writes to storage, so a visitor who changes their browser language is
 * followed rather than pinned to whatever they were served the first time.
 */
(function (global) {
  var STORAGE_KEY = "tanlas_lang";

  // Every locale that exists under /locales: the 24 official languages of
  // the European Union, plus Chinese and Arabic. Kept in step with that
  // directory by scripts/check-locales.mjs, which fails if they disagree.
  var CODES = [
    "de","en","fr","it","es","pt","nl","ro","pl","cs","sk","hu","bg","el",
    "hr","sl","da","sv","fi","et","lv","lt","mt","ga","zh","ar"
  ];

  function saved() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }

  function fromAddress(supported) {
    try {
      var m = /[?&]lang=([a-zA-Z-]{2,10})/.exec(global.location.search || "");
      if (!m) return null;
      var base = m[1].toLowerCase().split("-")[0];
      return supported.indexOf(base) !== -1 ? base : null;
    } catch (e) { return null; }
  }

  // Region subtags are dropped before matching: the site carries one Chinese
  // and one Portuguese, so pt-BR has to find "pt" and zh-TW has to find "zh"
  // or they find nothing at all.
  function fromBrowser(supported) {
    var tags = [];
    try {
      if (global.navigator && navigator.languages) tags = tags.concat(navigator.languages);
      if (global.navigator && navigator.language) tags.push(navigator.language);
    } catch (e) { /* no navigator: fall through to English */ }
    for (var i = 0; i < tags.length; i++) {
      var base = String(tags[i] || "").toLowerCase().split("-")[0];
      if (supported.indexOf(base) !== -1) return base;
    }
    return null;
  }

  global.TanlasLang = {
    CODES: CODES,
    STORAGE_KEY: STORAGE_KEY,
    // supported: optional list of codes the calling page actually offers.
    preferred: function (supported) {
      var list = (supported && supported.length) ? supported : CODES;
      var linked = fromAddress(list);
      if (linked) return linked;
      var pick = saved();
      if (pick && list.indexOf(pick) !== -1) return pick;
      return fromBrowser(list) || "en";
    }
  };
})(window);
