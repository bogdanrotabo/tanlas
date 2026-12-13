# tanlas.ch

The site of Tanlas Modul, Schaffhausen: made-to-measure prefabricated sanitary
walls. One page, no build step, no dependencies, no third-party requests.
Served by GitHub Pages from `main`, behind Cloudflare.

## What is where

| File | What it is |
| --- | --- |
| `index.html` | The page. German is written into the markup (see below). |
| `styles.css` | All styling. Logical properties throughout, so Arabic mirrors the layout. |
| `lang.js` | Which language the page opens in: always German, unless the address carries `?lang=xx`. A pick from the menu lasts for that visit only. |
| `i18n.js` | Loads `locales/<code>.json`, fills every `data-i18n` element, runs the language menu. |
| `app.js` | The drawings, the wall explorer, the menu, the reveal on scroll. |
| `locales/` | 38 dictionaries, the same set as rotabo.app: the 24 EU languages, Chinese, Arabic, Japanese, Korean, Russian, Turkish, Hindi, Bengali, Urdu, Indonesian, Malay, Vietnamese, Thai and Swahili. |
| `flags/` | One flag per language, for the menu. |
| `404.html` | Served by GitHub Pages for any address that does not exist. |

The wall is drawn once, inside `<svg id="xSvg">` in `index.html`, and copied by
`app.js` into the hero and the first three module tiles. Change the drawing there and
all five pictures change.

## Changing a text

1. Edit the key in `locales/de.json`, `locales/en.json` and the other 36 files
   under `locales/`. The dictionaries are the source; never edit a text in
   `index.html` by hand.
2. Write the German into the pages, so the page opens in it:

   ```
   python scripts/apply-german.py
   ```

3. Run the check:

   ```
   node scripts/check-locales.mjs
   ```

   It fails if a language is missing a key, if a product name (Geberit, Mepla,
   FlowFit, …) was translated, or if the page asks for a key no dictionary has.

German and Italian follow the company's own presentations; the other languages
were translated from those. A native reader should go over a language before
it is used for anything contractual.

## Adding a language

Add `locales/<code>.json`, a flag under `flags/`, and the code to the lists in
`lang.js` (`CODES`) and `i18n.js` (`LANGS`). The check confirms the three agree.

## Pictures

`og-image.png` and the icons are generated, not drawn by hand:

```
SHARP_FROM=C:/dev/topten/package.json node scripts/make-images.mjs
```

## Looking at it locally

```
python -m http.server 4173
```

then open `http://localhost:4173/?lang=de`.
