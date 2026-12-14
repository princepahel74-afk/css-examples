# multicol/spanning

Examples for spanning elements in multi-column layout (`column-span`). Each page is a live
demo: the preview at the top uses the CSS in the first textarea and the HTML in the second
textarea, and **Reset** puts both back.

## Run

The pages are static. Serve the repository root with any local HTTP server, for example:

```sh
python3 -m http.server 8080
# then open http://localhost:8080/multicol/spanning/h2-span.html
```

## What the editors do with your text (`h2-span.html`)

| Editor | Where the text goes | Contract |
| --- | --- | --- |
| CSS textarea | text content of the demo's `<style class="editable">` | Always text. Anything typed, including `<img src=x onerror=...>` or `</style>`, stays CSS text; no element is created and nothing runs. |
| HTML textarea | the preview `<section>` | Renders your markup, because that is the lesson (for example an `<h2>` spanning all columns). It never runs code: `<script>` elements, inline event handlers (`on...` attributes), `srcdoc` and `javascript:` URLs are removed before the markup is inserted. `<img src=x onerror=...>` becomes `<img src="x">`. |

The HTML is parsed in an inert `<template>` first, so nothing loads or runs while it is
cleaned. This keeps the demo safe to paste code into; it is not a general-purpose sanitizer.

## Test

A safe-text-rendering check (task R56-T008). From the repository root:

```sh
npm ci
npx playwright install chromium
node tests/course/r56-t008.mjs
```

Each payload runs in a fresh Chromium context. The check verifies that:

- the demo works: the `<h2>` has `column-span: all` and is as wide as the multicol container;
- in the CSS editor, an `<img onerror>` string and a `</style>` break-out attempt stay the exact
  text of the `<style>`, create no element and run nothing;
- in the HTML editor, `<img onerror>`, `<script>`, `<svg onload>`, a `javascript:` link (clicked)
  and `<iframe srcdoc>` never run code, while their harmless markup still renders;
- new lesson markup (`<h2 class="extra">`) renders and spans all columns, and Reset restores
  the demo;
- no page errors occur (the only allowed error is the 404 for `<img src=x>`).

It exits with code `0` when everything passes and `1` when any check fails.
