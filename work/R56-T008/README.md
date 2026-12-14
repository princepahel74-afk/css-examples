# R56-T008 evidence: safe text rendering in multicol/spanning/h2-span.html

## What the page is

`multicol/spanning/h2-span.html` demonstrates `column-span: all`: an `<h2>` inside a
multicol container (`column-width: 200px`) spans every column. Its inline script copies the two
textareas into the page on `load` and on every `input` event:

```js
editable.innerHTML = textareaCSS.value;   // CSS textarea  -> <style class="editable">
section.innerHTML  = textareaHTML.value;  // HTML textarea -> preview <section>
```

These are the only places where user-typed text enters the page (no URL, storage or network input).

## Baseline (before the change)

Recorded with `R56_T008_LABEL=baseline` (each payload in a fresh Chromium context; a payload
increments `window.__r56t008` if any of its code runs):

| Payload | Editor | Result |
| --- | --- | --- |
| `<img src=x onerror=...>` | CSS | Stays text in `<style>` (RAWTEXT), no element, nothing runs |
| `</style><img src=x onerror=...>` | CSS | Same: stays text, nothing runs |
| `<img src=x onerror=...>` | HTML | `<img>` inserted with `onerror`; **the handler ran** |
| `<script>...</script><p>after</p>` | HTML | `<script>` inserted (scripts set via `innerHTML` do not run) |
| `<svg onload=...>` | HTML | `onload` attribute kept (did not fire here) |
| `<a href="javascript:...">`, clicked | HTML | **the code ran** |
| `<iframe srcdoc="<script>parent...">` | HTML | **the code ran** in the frame and reached the page |

Result: **31/39 checks pass, exit code 1** (`baseline-results.json`, `baseline-run-output.txt`).
The CSS editor was already safe; the HTML editor ran code from three of the payloads.

## Change

Only the inline script of `multicol/spanning/h2-span.html`:

- CSS editor: `editable.textContent = textareaCSS.value` (it was already text in practice; now
  the code says so);
- HTML editor: `section.replaceChildren(renderMarkup(textareaHTML.value))`. `renderMarkup` parses
  the markup in an inert `<template>`, removes `<script>` elements, removes every `on...` attribute
  and `srcdoc`, and removes `href`/`src`/`xlink:href`/`action`/`formaction`/`data` values that
  start with `javascript:`. All other markup (elements, classes, text) is kept, so the lesson
  works exactly as before.

## Changed behaviour (after the change)

- `<img src=x onerror=...>` → `<img src="x">`, handler never runs; `<script>` → removed and
  `<p>after</p>` still renders; `<svg onload>` → `<svg></svg>`; the `javascript:` link →
  `<a id="r56-link">link</a>`, clicking does nothing; `<iframe srcdoc>` → empty `<iframe>`.
- The demo: `<h2>` has `column-span: all` and is 700px wide, the same as the container; a new
  `<h2 class="extra">` typed into the HTML editor renders with its class and spans all columns;
  Reset restores the demo.
- Result: **39/39 checks pass, exit code 0** (`results.json`, `run-output.txt`, `demo.png`,
  `html-img-payload.png`).

The baseline run itself is the proof that the check fails when code can run (exit 1).

## Files

| File | Contents |
|---|---|
| `baseline-results.json`, `baseline-run-output.txt`, `baseline-*.png` | The check on the unchanged page (exit 1) |
| `results.json`, `run-output.txt` | The check after the change (exit 0): payloads, observed `<section>` HTML, every check |
| `demo.png` | The demo after the change (heading spanning all columns) |
| `html-img-payload.png` | The page after typing the `<img onerror>` payload into the HTML editor |

No hardware or permission-gated browser features are used by this page, so nothing needed stubbing.
