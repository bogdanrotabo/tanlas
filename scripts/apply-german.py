#!/usr/bin/env python3
"""
Writes the German dictionary into the pages themselves.

    python scripts/apply-german.py

Every visit opens in German, so German is what the markup carries: a link
preview, a search engine's first look and a browser with scripts off all see
German, and nothing flickers from another language on load. The dictionaries
under /locales stay the source; run this after changing locales/de.json.

It replaces the text of every element marked data-i18n="key", the aria-label
and placeholder of elements marked data-i18n-label / data-i18n-placeholder,
and the title, description and language of the document. It fails if any
marked element is left untranslated.
"""
import html
import io
import json
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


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


def apply(page, de):
    path = os.path.join(ROOT, page)
    with io.open(path, encoding="utf8") as f:
        s = f.read()

    marked = len(re.findall(r'\sdata-i18n="', s))
    done = 0

    # Leaf elements: <tag ... data-i18n="key" ...>plain text</tag>
    def leaf(m):
        nonlocal done
        done += 1
        return m.group(1) + text(get(de, m.group(3))) + m.group(5)

    s = re.sub(r'(<([a-zA-Z][\w-]*)\b[^>]*?\sdata-i18n="([^"]+)"[^>]*>)([^<]*)(</\2>)', leaf, s)
    if done != marked:
        sys.exit("%s: %d elements marked data-i18n, %d written -- one of them has markup inside it" % (page, marked, done))

    # Attributes, inside the tag that names them.
    def tag_attr(kind, target):
        nonlocal s
        def fix(m):
            t = m.group(0)
            val = attr(get(de, re.search(r'data-i18n-%s="([^"]+)"' % kind, t).group(1)))
            if re.search(r'\s%s="[^"]*"' % target, t):
                return re.sub(r'(\s%s=")[^"]*(")' % target, lambda a: a.group(1) + val + a.group(2), t)
            return t[:-1] + ' %s="%s">' % (target, val)
        s = re.sub(r'<[a-zA-Z][^>]*\sdata-i18n-%s="[^"]+"[^>]*>' % kind, fix, s)

    tag_attr("label", "aria-label")
    tag_attr("placeholder", "placeholder")

    # The document itself.
    s = re.sub(r'<html lang="[a-z]+"', '<html lang="de"', s, count=1)
    if 'data-page="notfound"' in s:
        title = get(de, "notfound.title") + " — Tanlas Modul"
    else:
        group = "planner.meta_" if 'data-page="planner"' in s else "meta."
        title = get(de, group + "title")
        desc = get(de, group + "description")
        s = re.sub(r'(<meta name="description" content=")[^"]*(")', lambda m: m.group(1) + attr(desc) + m.group(2), s, count=1)
        s = re.sub(r'(<meta property="og:title" content=")[^"]*(")', lambda m: m.group(1) + attr(title) + m.group(2), s, count=1)
        s = re.sub(r'(<meta property="og:description" content=")[^"]*(")', lambda m: m.group(1) + attr(desc) + m.group(2), s, count=1)
        s = re.sub(r'("description": ")[^"]*(")', lambda m: m.group(1) + desc.replace('"', '\\"') + m.group(2), s, count=1)
    s = re.sub(r"<title>[^<]*</title>", lambda m: "<title>" + text(title) + "</title>", s, count=1)

    # The language button shows the language the page is in.
    s = re.sub(r'(<span id="langBtnFlag">)<img class="flagimg" src="/flags/[a-z]+\.png"',
               r'\1<img class="flagimg" src="/flags/de.png"', s, count=1)
    s = re.sub(r'(<span class="lang-btn__label" id="langBtnLabel">)[^<]*(</span>)', r"\1Deutsch\2", s, count=1)
    s = re.sub(r'(<span class="code" id="langBtnCode">)[^<]*(</span>)', r"\1DE\2", s, count=1)

    with io.open(path, "w", encoding="utf8", newline="\n") as f:
        f.write(s)
    print("%s: %d texts in German" % (page, done))


if __name__ == "__main__":
    de = load("de")
    for page in ("index.html", "404.html", "planer/index.html"):
        apply(page, de)
