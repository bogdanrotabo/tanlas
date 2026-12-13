/*
 * Which language the site opens in.
 *
 * Always German, which is also the language the page is written in. The one
 * exception is ?lang=xx in the address: somebody was sent a link in another
 * language on purpose, and that link has to open in it.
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
      return fromAddress(list) || DEFAULT;
    }
  };
})(window);
