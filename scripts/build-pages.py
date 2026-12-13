#!/usr/bin/env python3
"""
Writes every language into pages of its own.

    python scripts/build-pages.py

The dictionaries under /locales are the source. From them this writes:

    /index.html, /planer/index.html, /404.html   German, the language every
                                                 visit opens in
    /<code>/index.html, /<code>/planer/index.html
                                                 one copy per other language,
                                                 37 of them

A search engine indexes what is in the markup, at an address of its own. The
dictionaries used to be applied only in the browser, at /?lang=fr, under a
canonical that pointed back to the German page, so Google saw one German page
and none of the 37 translations. Each language now has its own address, its
own canonical, and every page lists all 38 as alternates (hreflang), with the
German page as x-default.

It replaces the text of every element marked data-i18n="key", the aria-label
and placeholder of elements marked data-i18n-label / data-i18n-placeholder,
the title, description, language and direction of the document, and the
addresses of the links between the site's own pages. It fails if any marked
element is left untranslated.

Run it after changing any file under /locales, or index.html,
planer/index.html or 404.html. The German pages are the template; never edit
a copy under /<code>/ by hand.
"""
import html
import io
import json
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SITE = "https://tanlas.ch"
DEFAULT = "de"
RTL = ("ar", "ur")

# Menu name and flag, in the order of the menu in i18n.js.
LANGS = [
    ("de", "Deutsch", "de"), ("en", "English", "gb"), ("fr", "Français", "fr"),
    ("it", "Italiano", "it"), ("es", "Español", "es"), ("pt", "Português", "pt"),
    ("nl", "Nederlands", "nl"), ("ro", "Română", "ro"), ("pl", "Polski", "pl"),
    ("cs", "Čeština", "cz"), ("sk", "Slovenčina", "sk"), ("hu", "Magyar", "hu"),
    ("bg", "Български", "bg"), ("el", "Ελληνικά", "gr"), ("hr", "Hrvatski", "hr"),
    ("sl", "Slovenščina", "si"), ("da", "Dansk", "dk"), ("sv", "Svenska", "se"),
    ("fi", "Suomi", "fi"), ("et", "Eesti", "ee"), ("lv", "Latviešu", "lv"),
    ("lt", "Lietuvių", "lt"), ("mt", "Malti", "mt"), ("ga", "Gaeilge", "ie"),
    ("zh", "中文", "cn"), ("ar", "العربية", "sa"), ("ja", "日本語", "jp"),
    ("ko", "한국어", "kr"), ("ru", "Русский", "ru"), ("tr", "Türkçe", "tr"),
    ("hi", "हिन्दी", "in"), ("bn", "বাংলা", "bd"), ("ur", "اردو", "pk"),
    ("id", "Bahasa Indonesia", "id"), ("ms", "Bahasa Melayu", "my"),
    ("vi", "Tiếng Việt", "vn"), ("th", "ไทย", "th"), ("sw", "Kiswahili", "ke"),
]

# og:locale wants language_TERRITORY.
OG_LOCALE = {
    "de": "de_CH", "en": "en_GB", "fr": "fr_FR", "it": "it_IT", "es": "es_ES",
    "pt": "pt_PT", "nl": "nl_NL", "ro": "ro_RO", "pl": "pl_PL", "cs": "cs_CZ",
    "sk": "sk_SK", "hu": "hu_HU", "bg": "bg_BG", "el": "el_GR", "hr": "hr_HR",
    "sl": "sl_SI", "da": "da_DK", "sv": "sv_SE", "fi": "fi_FI", "et": "et_EE",
    "lv": "lv_LV", "lt": "lt_LT", "mt": "mt_MT", "ga": "ga_IE", "zh": "zh_CN",
    "ar": "ar_AR", "ja": "ja_JP", "ko": "ko_KR", "ru": "ru_RU", "tr": "tr_TR",
    "hi": "hi_IN", "bn": "bn_BD", "ur": "ur_PK", "id": "id_ID", "ms": "ms_MY",
    "vi": "vi_VN", "th": "th_TH", "sw": "sw_KE",
}

# The pages that exist in every language: (template, path under the language).
PAGES = [("index.html", ""), ("planer/index.html", "planer/")]


def load(code):
    with io.open(os.path.join(ROOT, "locales", code + ".json"), encoding="utf8") as f:
        return json.load(f)


def get(d, path):
    for k in path.split("."):
        d = d[k]
    return d


def text(s):
    return html.escape(s, quote=False)


def attr(s):
    return html.escape(s, quote=True)


def prefix(code):
    return "/" if code == DEFAULT else "/" + code + "/"


def url(code, sub):
    return SITE + prefix(code) + sub


def translate(s, code, d, page):
    marked = len(re.findall(r'\sdata-i18n="', s))
    done = 0

    # Leaf elements: <tag ... data-i18n="key" ...>plain text</tag>
    def leaf(m):
        nonlocal done
        done += 1
        return m.group(1) + text(get(d, m.group(3))) + m.group(5)

    s = re.sub(r'(<([a-zA-Z][\w-]*)\b[^>]*?\sdata-i18n="([^"]+)"[^>]*>)([^<]*)(</\2>)', leaf, s)
    if done != marked:
        sys.exit("%s: %d elements marked data-i18n, %d written -- one of them has markup inside it" % (page, marked, done))

    # Attributes, inside the tag that names them.
    def tag_attr(s, kind, target):
        def fix(m):
            t = m.group(0)
            val = attr(get(d, re.search(r'data-i18n-%s="([^"]+)"' % kind, t).group(1)))
            if re.search(r'\s%s="[^"]*"' % target, t):
                return re.sub(r'(\s%s=")[^"]*(")' % target, lambda a: a.group(1) + val + a.group(2), t)
            return t[:-1] + ' %s="%s">' % (target, val)
        return re.sub(r'<[a-zA-Z][^>]*\sdata-i18n-%s="[^"]+"[^>]*>' % kind, fix, s)

    s = tag_attr(s, "label", "aria-label")
    s = tag_attr(s, "placeholder", "placeholder")

    # The document itself.
    direction = "rtl" if code in RTL else "ltr"
    s = re.sub(r'<html lang="[a-z]+" dir="[a-z]+"', '<html lang="%s" dir="%s"' % (code, direction), s, count=1)
    if 'data-page="notfound"' in s:
        title = get(d, "notfound.title") + " — Tanlas Modul"
    else:
        group = "planner.meta_" if 'data-page="planner"' in s else "meta."
        title = get(d, group + "title")
        desc = get(d, group + "description")
        for pat in (r'(<meta name="description" content=")[^"]*(")',
                    r'(<meta property="og:description" content=")[^"]*(")'):
            s = re.sub(pat, lambda m: m.group(1) + attr(desc) + m.group(2), s, count=1)
        s = re.sub(r'(<meta property="og:title" content=")[^"]*(")', lambda m: m.group(1) + attr(title) + m.group(2), s, count=1)
        s = re.sub(r'("description": ")[^"]*(")', lambda m: m.group(1) + desc.replace('"', '\\"') + m.group(2), s, count=1)
    s = re.sub(r"<title>[^<]*</title>", lambda m: "<title>" + text(title) + "</title>", s, count=1)
    s = re.sub(r'(<meta property="og:locale" content=")[^"]*(")', lambda m: m.group(1) + OG_LOCALE[code] + m.group(2), s, count=1)

    # The language button shows the language the page is in.
    name, flag = next((n, f) for c, n, f in LANGS if c == code)
    s = re.sub(r'(<span id="langBtnFlag"><img class="flagimg" src="/flags/)[a-z]+(\.png")', r"\g<1>%s\2" % flag, s, count=1)
    s = re.sub(r'(<span class="lang-btn__label" id="langBtnLabel">)[^<]*(</span>)', lambda m: m.group(1) + name + m.group(2), s, count=1)
    s = re.sub(r'(<span class="code" id="langBtnCode">)[^<]*(</span>)', lambda m: m.group(1) + code.upper() + m.group(2), s, count=1)
    return s


def addresses(s, code, sub):
    """Canonical, og:url, hreflang, and the links between the site's pages."""
    s = re.sub(r'(<link rel="canonical" href=")[^"]*(")', lambda m: m.group(1) + url(code, sub) + m.group(2), s, count=1)
    s = re.sub(r'(<meta property="og:url" content=")[^"]*(")', lambda m: m.group(1) + url(code, sub) + m.group(2), s, count=1)

    alternates = "".join('<link rel="alternate" hreflang="%s" href="%s">\n' % (c, url(c, sub)) for c, _, _ in LANGS)
    alternates += '<link rel="alternate" hreflang="x-default" href="%s">\n' % url(DEFAULT, sub)
    block = "<!-- hreflang: written by scripts/build-pages.py -->\n" + alternates + "<!-- /hreflang -->\n"
    if "<!-- hreflang:" in s:
        s = re.sub(r"<!-- hreflang:.*?<!-- /hreflang -->\n", lambda m: block, s, count=1, flags=re.S)
    else:
        s = re.sub(r'(<link rel="canonical" href="[^"]*">\n)', lambda m: m.group(1) + block, s, count=1)

    # The share bar offers the home page in the language being read.
    s = s.replace('data-share-url="https://tanlas.ch/"', 'data-share-url="%s"' % url(code, ""))
    s = s.replace("https%3A%2F%2Ftanlas.ch%2F", url(code, "").replace(":", "%3A").replace("/", "%2F"))
    # Links to the home page and the planner stay in the language. The
    # template's links are always to the German addresses.
    p = prefix(code)
    s = re.sub(r'href="/(planer/[^"]*|#[^"]*|)"', lambda m: 'href="%s%s"' % (p, m.group(1)), s)
    # The Impressum and the privacy policy exist in German and English only:
    # every language but German links to the English ones.
    s = re.sub(r'href="/(?:en/)?(impressum|datenschutz)/"',
               lambda m: 'href="%s%s/"' % ("/" if code == DEFAULT else "/en/", m.group(1)), s)
    return s


def write(path, s):
    full = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(full) or ROOT, exist_ok=True)
    with io.open(full, "w", encoding="utf8", newline="\n") as f:
        f.write(s)


def main():
    codes = [c for c, _, _ in LANGS]
    on_disk = sorted(f[:-5] for f in os.listdir(os.path.join(ROOT, "locales")) if f.endswith(".json"))
    if sorted(codes) != on_disk:
        sys.exit("build-pages: LANGS here and /locales disagree")

    templates = {}
    for page, _ in PAGES + [("404.html", None)]:
        with io.open(os.path.join(ROOT, page), encoding="utf8") as f:
            templates[page] = f.read()

    de = load(DEFAULT)
    # German first: the template pages themselves.
    for page, sub in PAGES:
        write(page, addresses(translate(templates[page], DEFAULT, de, page), DEFAULT, sub))
    write("404.html", translate(templates["404.html"], DEFAULT, de, "404.html"))

    # Then every other language, from the German pages just written.
    for code in codes:
        if code == DEFAULT:
            continue
        d = load(code)
        for page, sub in PAGES:
            with io.open(os.path.join(ROOT, page), encoding="utf8") as f:
                src = f.read()
            write(code + "/" + page, addresses(translate(src, code, d, page), code, sub))

    # The sitemap lists every address with all its alternates.
    entries = []
    for code in codes:
        for _, sub in PAGES:
            links = "".join('\n    <xhtml:link rel="alternate" hreflang="%s" href="%s"/>' % (c, url(c, sub)) for c in codes)
            links += '\n    <xhtml:link rel="alternate" hreflang="x-default" href="%s"/>' % url(DEFAULT, sub)
            entries.append("  <url>\n    <loc>%s</loc>%s\n  </url>" % (url(code, sub), links))
    # The legal pages, German and English.
    for sub in ("impressum/", "datenschutz/"):
        links = "".join('\n    <xhtml:link rel="alternate" hreflang="%s" href="%s"/>' % (c, url(c, sub)) for c in ("de", "en"))
        links += '\n    <xhtml:link rel="alternate" hreflang="x-default" href="%s"/>' % url(DEFAULT, sub)
        for c in ("de", "en"):
            entries.append("  <url>\n    <loc>%s</loc>%s\n  </url>" % (url(c, sub), links))
    write("sitemap.xml",
          '<?xml version="1.0" encoding="UTF-8"?>\n'
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
          + "\n".join(entries) + "\n</urlset>\n")

    print("build-pages: %d languages, %d pages each, sitemap with %d addresses" % (len(codes), len(PAGES), len(entries)))


if __name__ == "__main__":
    main()
