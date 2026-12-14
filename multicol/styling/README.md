# multicol/styling

Examples for styling columns in multi-column layout (`column-gap`, `column-rule`). Each page
is a live demo: the preview at the top uses the CSS in the first textarea and the HTML in the
second textarea, and **Reset** puts both back.

## Run

The pages are static. Serve the repository root with any local HTTP server, for example:

```sh
python3 -m http.server 8080
# then open http://localhost:8080/multicol/styling/column-gap.html
```

## Motion and focus (`column-gap.html`)

- **No motion.** The page has no CSS animation, transition or `@keyframes`, and its script
  only copies the textareas into the page, so `prefers-reduced-motion: reduce` changes nothing:
  all text and controls are the same and usable with either setting.
- **Keyboard focus.** Tab moves through the CSS textarea, the HTML textarea and the Reset
  button, in that order. Each shows the browser's focus outline (the page never removes it),
  at phone (360px) and desktop (1280px) widths. Enter or Space on Reset restores the demo.
- **Layout.** The demo container uses `column-count: 3` and `column-gap: 40px`, so the text
  always renders in 3 columns separated by 40px.

## Test

A motion and focus check (task R56-T009). From the repository root:

```sh
npm ci
npx playwright install chromium
node tests/course/r56-t009.mjs
```

It opens the page at 360×800 and 1280×800, each with `reducedMotion` set to `reduce` and to
`no-preference` (four fresh Chromium contexts), and checks:

- no running animations, no `animation`/`transition`/`@keyframes` in any CSS rule, and no
  element with an animation or a transition; the emulated preference really applies;
- the same text with and without reduced motion;
- `column-count: 3` and `column-gap: 40px`, and the rendered lines start where 3 columns
  40px apart should start (for example 0, 247 and 493px at 1280px);
- Tab reaches the three controls in order, each with a visible focus outline that changes
  the pixels around it;
- editing the CSS changes the gap to 10px and Enter on Reset brings back 40px;
- no page errors.

It exits with code `0` when everything passes and `1` when any check fails. The self-checks
`R56_T009_MUTATION=hide-focus` (removes the focus outline) and `R56_T009_MUTATION=add-motion`
(adds a transition and an animation) both make it fail.
