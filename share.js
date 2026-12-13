/* The share bar above the footer: the home page, sent to a network, copied,
 * or handed to the phone's own share sheet.
 *
 * The links are written into the markup in German, so they work before (and
 * without) this script. Once a language is applied, the text is the page
 * title of that language (meta.title) and the links are rebuilt with it.
 * Nothing is loaded from another site: every network is a plain link.
 */
(function () {
  "use strict";
  var bar = document.querySelector(".sharebar");
  if (!bar) return;

  var url = bar.getAttribute("data-share-url") || location.origin + "/";
  var text = bar.getAttribute("data-share-text") || document.title;
  var msg = bar.querySelector(".sb-msg");
  var copyBtn = bar.querySelector("[data-share-copy]");
  var sheetBtn = bar.querySelector("[data-share-sheet]");
  var timer = 0;

  function t(key, fallback) {
    var v = window.tanlasT ? window.tanlasT(key) : null;
    return v || fallback;
  }

  function links() {
    var u = encodeURIComponent(url), x = encodeURIComponent(text);
    return {
      x: "https://x.com/intent/post?text=" + x + "&url=" + u,
      whatsapp: "https://wa.me/?text=" + x + "%20" + u,
      telegram: "https://t.me/share/url?url=" + u + "&text=" + x,
      facebook: "https://www.facebook.com/sharer/sharer.php?u=" + u,
      linkedin: "https://www.linkedin.com/sharing/share-offsite/?url=" + u,
      threads: "https://www.threads.net/intent/post?text=" + x + "%20" + u,
      reddit: "https://www.reddit.com/submit?url=" + u + "&title=" + x,
      email: "mailto:?subject=" + encodeURIComponent("Tanlas Modul") + "&body=" + x + "%0A%0A" + u
    };
  }

  function relink() {
    var l = links();
    bar.querySelectorAll("[data-share-net]").forEach(function (a) {
      var h = l[a.getAttribute("data-share-net")];
      if (h) a.setAttribute("href", h);
    });
  }

  function say(s) {
    if (!msg) return;
    msg.textContent = s;
    clearTimeout(timer);
    timer = setTimeout(function () {
      msg.textContent = "";
      if (copyBtn) copyBtn.textContent = t("share.copy", "Copy link");
    }, 4000);
  }

  function oldCopy(s) {
    var ta = document.createElement("textarea");
    ta.value = s; ta.setAttribute("readonly", "");
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    ta.remove();
  }

  function copy(s, then) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(s).then(then, function () { oldCopy(s); then(); });
    } else { oldCopy(s); then(); }
  }

  if (copyBtn) copyBtn.addEventListener("click", function () {
    copy(url, function () {
      copyBtn.textContent = t("share.copied", "Link copied.");
      clearTimeout(timer);
      timer = setTimeout(function () { copyBtn.textContent = t("share.copy", "Copy link"); }, 2500);
    });
  });

  var tik = bar.querySelector("[data-share-tiktok]");
  if (tik) tik.addEventListener("click", function () {
    // Opened at once, inside the click, so no pop-up blocker objects.
    window.open("https://www.tiktok.com/", "_blank", "noopener");
    copy(url, function () {
      say(t("share.tiktok", "Link copied. Paste it in your TikTok caption or bio."));
    });
  });

  if (sheetBtn && navigator.share) {
    sheetBtn.hidden = false;
    sheetBtn.addEventListener("click", function () {
      navigator.share({ title: "Tanlas Modul", text: text, url: url }).catch(function () {});
    });
  }

  document.addEventListener("tanlas:translated", function (e) {
    var dict = e.detail && e.detail.dict;
    var title = dict && dict.meta && dict.meta.title;
    if (title) { text = title; relink(); }
    if (msg) msg.textContent = "";
  });
})();
