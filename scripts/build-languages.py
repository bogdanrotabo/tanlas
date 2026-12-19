#!/usr/bin/env python3
"""
Writes every language its own copy of each page, and the sitemap that lists them.

    python scripts/apply-german.py      # first: German into / and /planer/
    python scripts/build-languages.py   # then: /xx/ and /xx/planer/ for every other language

German lives at / and /planer/. Every other language in lang.js gets
/xx/index.html and /xx/planer/index.html, built from the German page with that
language's dictionary written into the markup -- the text, the title and
description, the language and direction of the document, the canonical address,
the links between the pages and the share bar. A search engine reads each copy
as a page in its own language, with no script needed.

Every page, German included, carries the same hreflang set: each language at
its address, and x-default at the German one. The sitemap lists every address
with the same alternates.

It fails if any marked element is left untranslated, or if a dictionary is
missing for a language lang.js lists. Run it after changing any locales/*.json
or the German pages; never edit the /xx/ copies by hand.
"""
import html
import io
import json
import os
import re
import shutil
import sys
import urllib.parse

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SITE = "https://tanlas.ch"
DEFAULT = "de"
RTL = {"ar", "ur"}
PAGES = [("index.html", "/", "meta."), ("planer/index.html", "/planer/", "planner.meta_")]
# og:locale wants language_TERRITORY; the territory is the one the language is
# most read in. German is the company's own: Switzerland.
OG_LOCALE = {
    "de": "de_CH", "en": "en_GB", "fr": "fr_FR", "it": "it_IT", "es": "es_ES", "pt": "pt_PT",
    "nl": "nl_NL", "ro": "ro_RO", "pl": "pl_PL", "cs": "cs_CZ", "sk": "sk_SK", "hu": "hu_HU",
    "bg": "bg_BG", "el": "el_GR", "hr": "hr_HR", "sl": "sl_SI", "da": "da_DK", "sv": "sv_SE",
    "fi": "fi_FI", "et": "et_EE", "lv": "lv_LV", "lt": "lt_LT", "mt": "mt_MT", "ga": "ga_IE",
    "zh": "zh_CN", "ar": "ar_SA", "ja": "ja_JP", "ko": "ko_KR", "ru": "ru_RU", "ms": "ms_MY",
    "hi": "hi_IN", "sw": "sw_KE", "vi": "vi_VN", "th": "th_TH", "id": "id_ID", "tr": "tr_TR",
    "bn": "bn_BD", "ur": "ur_PK",
}


def read(rel):
    with io.open(os.path.join(ROOT, rel), encoding="utf8") as f:
        return f.read()


def write(rel, s):
    path = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with io.open(path, "w", encoding="utf8", newline="\n") as f:
        f.write(s)


def codes():
    m = re.search(r"var CODES = \[(.*?)\];", read("lang.js"), re.S)
    return re.findall(r'"([a-z]{2})"', m.group(1))


def menu():
    """code -> (name, flag) from the menu in i18n.js."""
    out = {}
    for code, name, flag in re.findall(r'\{ code: "([a-z]{2})", name: "([^"]+)",\s*flag: "([a-z]{2})" \}', read("i18n.js")):
        out[code] = (name, flag)
    return out


def get(d, path):
    for k in path.split("."):
        d = d[k]
    return d


def text(s):
    return html.escape(s, quote=False)


def attr(s):
    return html.escape(s, quote=True)


def address(code, path):
    return SITE + ("" if code == DEFAULT else "/" + code) + path


def hreflang_block(all_codes, path):
    lines = ["<!-- hreflang: scripts/build-languages.py -->"]
    for c in all_codes:
        lines.append('<link rel="alternate" hreflang="%s" href="%s">' % (c, address(c, path)))
    lines.append('<link rel="alternate" hreflang="x-default" href="%s">' % address(DEFAULT, path))
    lines.append("<!-- /hreflang -->")
    return "\n".join(lines)


def put_hreflang(s, all_codes, path):
    s = re.sub(r"\n?<!-- hreflang: scripts/build-languages.py -->.*?<!-- /hreflang -->", "", s, flags=re.S)
    block = hreflang_block(all_codes, path)
    s, n = re.subn(r'(<link rel="canonical" href="[^"]*">)', lambda m: m.group(1) + "\n" + block, s, count=1)
    if n != 1:
        sys.exit("no canonical link to put hreflang after")
    return s


def translate(s, d, code, path, group, name, flag):
    marked = len(re.findall(r'\sdata-i18n="', s))
    done = 0

    def leaf(m):
        nonlocal done
        done += 1
        return m.group(1) + text(get(d, m.group(3))) + m.group(5)

    s = re.sub(r'(<([a-zA-Z][\w-]*)\b[^>]*?\sdata-i18n="([^"]+)"[^>]*>)([^<]*)(</\2>)', leaf, s)
    if done != marked:
        sys.exit("%s %s: %d elements marked data-i18n, %d written" % (code, path, marked, done))

    for kind, target in (("label", "aria-label"), ("placeholder", "placeholder")):
        def fix(m, kind=kind, target=target):
            t = m.group(0)
            val = attr(get(d, re.search(r'data-i18n-%s="([^"]+)"' % kind, t).group(1)))
            if re.search(r'\s%s="[^"]*"' % target, t):
                return re.sub(r'(\s%s=")[^"]*(")' % target, lambda a: a.group(1) + val + a.group(2), t)
            return t[:-1] + ' %s="%s">' % (target, val)
        s = re.sub(r'<[a-zA-Z][^>]*\sdata-i18n-%s="[^"]+"[^>]*>' % kind, fix, s)

    title = get(d, group + "title")
    desc = get(d, group + "description")
    url = address(code, path)

    def one(pattern, repl, s):
        s2, n = re.subn(pattern, repl, s, count=1)
        if n != 1:
            sys.exit("%s %s: %r not found" % (code, path, pattern))
        return s2

    s = one(r'<html lang="[a-z]+" dir="[a-z]+"', '<html lang="%s" dir="%s"' % (code, "rtl" if code in RTL else "ltr"), s)
    s = one(r"<title>[^<]*</title>", lambda m: "<title>" + text(title) + "</title>", s)
    s = one(r'(<meta name="description" content=")[^"]*(")', lambda m: m.group(1) + attr(desc) + m.group(2), s)
    s = one(r'(<meta property="og:title" content=")[^"]*(")', lambda m: m.group(1) + attr(title) + m.group(2), s)
    s = one(r'(<meta property="og:description" content=")[^"]*(")', lambda m: m.group(1) + attr(desc) + m.group(2), s)
    s = one(r'(<meta property="og:locale" content=")[^"]*(")', lambda m: m.group(1) + OG_LOCALE[code] + m.group(2), s)
    s = one(r'(<meta property="og:url" content=")[^"]*(")', lambda m: m.group(1) + url + m.group(2), s)
    s = one(r'(<link rel="canonical" href=")[^"]*(")', lambda m: m.group(1) + url + m.group(2), s)
    if '"description": "' in s:
        s = one(r'("description": ")[^"]*(")', lambda m: m.group(1) + desc.replace("\\", "\\\\").replace('"', '\\"') + m.group(2), s)

    # The links between the pages stay in this language.
    prefix = "/" + code
    s = re.sub(r'href="/"', 'href="%s/"' % prefix, s)
    s = re.sub(r'href="/planer/', 'href="%s/planer/' % prefix, s)
    # The Impressum and the privacy policy exist in German and English only:
    # every other language links to the English ones.
    s = re.sub(r'href="/(impressum|datenschutz)/"', r'href="/en/\1/"', s)

    # The language button.
    s = one(r'(<span id="langBtnFlag"><img class="flagimg" src="/flags/)[a-z]+(\.png")', lambda m: m.group(1) + flag + m.group(2), s)
    s = one(r'(<span class="lang-btn__label" id="langBtnLabel">)[^<]*(</span>)', lambda m: m.group(1) + text(name) + m.group(2), s)
    s = one(r'(<span class="code" id="langBtnCode">)[^<]*(</span>)', lambda m: m.group(1) + code.upper() + m.group(2), s)

    # The share bar sends this language's home page, under its own title.
    home = address(code, "/")
    home_title = get(d, "meta.title")
    s = s.replace('data-share-url="%s/"' % SITE, 'data-share-url="%s"' % home)
    q = lambda v: urllib.parse.quote(v, safe="")
    s = s.replace(q(SITE + "/"), q(home))
    de_title = re.search(r'data-share-text="([^"]*)"', s)
    if de_title:
        old = html.unescape(de_title.group(1))
        s = s.replace('data-share-text="%s"' % de_title.group(1), 'data-share-text="%s"' % attr(home_title))
        s = s.replace(q(old), q(home_title))
    return s


def sitemap(all_codes):
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for _, path, _ in PAGES:
        for code in all_codes:
            out.append("  <url>")
            out.append("    <loc>%s</loc>" % address(code, path))
            for c in all_codes:
                out.append('    <xhtml:link rel="alternate" hreflang="%s" href="%s"/>' % (c, address(c, path)))
            out.append('    <xhtml:link rel="alternate" hreflang="x-default" href="%s"/>' % address(DEFAULT, path))
            out.append("  </url>")
    # The legal pages, German (binding) and English.
    for path in ("/impressum/", "/datenschutz/"):
        for code in ("de", "en"):
            out.append("  <url>")
            out.append("    <loc>%s</loc>" % address(code, path))
            for c in ("de", "en"):
                out.append('    <xhtml:link rel="alternate" hreflang="%s" href="%s"/>' % (c, address(c, path)))
            out.append('    <xhtml:link rel="alternate" hreflang="x-default" href="%s"/>' % address(DEFAULT, path))
            out.append("  </url>")
    out.append("</urlset>")
    return "\n".join(out) + "\n"


def page_metadata(source, code, path):
    # Rebuild from the localised head, preserving the existing Organization.
    source = re.sub(r'<script type="application/ld\+json" id="page-data">.*?</script>\n', '', source)
    data = {"@context": "https://schema.org", "@type": "WebPage",
            "inLanguage": code, "url": address(code, path),
            "name": html.unescape(re.search(r'<title>(.*?)</title>', source)[1]),
            "description": html.unescape(re.search(r'name="description" content="(.*?)"', source)[1]),
            "isPartOf": {"@type": "WebSite", "name": "Tanlas Modul", "url": SITE + "/"}}
    payload = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
    return source.replace("</head>", '<script type="application/ld+json" id="page-data">' + payload + '</script>\n</head>')


def main():
    all_codes = codes()
    names = menu()
    missing = [c for c in all_codes if c not in names or not os.path.exists(os.path.join(ROOT, "locales", c + ".json"))]
    if missing:
        sys.exit("no menu entry or dictionary for: " + ", ".join(missing))

    # Copies of languages no longer listed go, so nothing stale stays served.
    for entry in os.listdir(ROOT):
        if re.fullmatch(r"[a-z]{2}", entry) and os.path.isdir(os.path.join(ROOT, entry)) and entry not in all_codes:
            if os.path.exists(os.path.join(ROOT, entry, "index.html")):
                shutil.rmtree(os.path.join(ROOT, entry))

    for rel, path, group in PAGES:
        german = put_hreflang(read(rel), all_codes, path)
        write(rel, page_metadata(german, DEFAULT, path))
        for code in all_codes:
            if code == DEFAULT:
                continue
            d = json.loads(read("locales/%s.json" % code))
            name, flag = names[code]
            page = translate(german, d, code, path, group, name, flag)
            write(os.path.join(code, rel), page_metadata(page, code, path))
    write("sitemap.xml", sitemap(all_codes))
    print("%d languages x %d pages, sitemap with %d addresses" % (len(all_codes), len(PAGES), len(all_codes) * len(PAGES)))


if __name__ == "__main__":
    main()
