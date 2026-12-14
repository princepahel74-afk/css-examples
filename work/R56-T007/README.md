# R56-T007 evidence: tested walkthrough for tools/box-shadow-generator

## What the page is

`tools/box-shadow-generator/index.html` (with `styles.css` and the 1,651-line `script.js`) is a
tool for building `box-shadow` values on an element and its `:before` / `:after`
pseudo-elements. The script starts on window `load`. The main regions are `#container`,
`#layer_manager` (add / move buttons and `#stack_container` with one stack per subject),
`#preview_zone` (with `#obj-element`) and `#output` (the generated CSS).

## Baseline (before this task)

- The tool had **no README** and no documented setup or walkthrough. The repository README
  only links the live version.
- Behaviour recorded while writing the walkthrough (Chromium 1280×900):
  - start: three empty stacks (element, :before, :after), `#obj-element` 300×100 with no shadow,
    generated CSS without `box-shadow`;
  - clicking **+** adds "shadow 0" (active), opens Shadow properties, and produces
    `box-shadow: 5px -5px 5px 0px <colour>`;
  - the colour is **random on every run** (`script.js` line 469: random hue, saturation 0–74,
    value 50–99). A first draft of the walkthrough that wrote a fixed colour (`#8FA4EF`) failed
    on the next runs with `#DDD8B5` and `#7EB1BA`, so the walkthrough now writes `#RRGGBB`;
  - activating a layer flashes a blue highlight (`rgb(40, 125, 200)`, 10px blur and spread) with
    a 0.2 s `box-shadow` transition (`addGlowEffect`). Reading the preview during it gives values
    like `5.08px` blur, so the check waits until the transition is removed and the value is stable;
  - the layer's delete button is hidden until the layer is hovered (`styles.css`,
    `#layer_manager .node:hover .delete`).
- No page errors, console errors or failed requests.

## What was added

- `tools/box-shadow-generator/README.md`: entry point, live link, setup command
  (`python3 -m http.server 8080`, open `/tools/box-shadow-generator/`), a table of the
  9 selectors used, and a 4-step walkthrough (start, add a shadow, set Position x to 25, delete)
  with the expected generated CSS and preview values for each step.
- `tests/course/r56-t007.mjs`: 32 checks. The test **reads the README** (selector table,
  `walkthrough:css:*` blocks and `walkthrough:preview:*` values) and performs each step in the
  browser, so the documentation cannot drift from the page without the check failing.

No page source was changed: the tool already worked; this task is executable documentation.

## Result

`node tests/course/r56-t007.mjs`: **32/32 checks pass, exit code 0** (`results.json`,
`run-output.txt`). In that run the random colour was `#845471`: preview
`rgb(132, 84, 113) 5px -5px 5px 0px` after step 2, `rgb(132, 84, 113) 25px -5px 5px 0px` after
step 3, `none` after step 4. Five further runs all passed with five different colours
(`#91A07D`, `#F1F9CF`, `#DEE3E5`, `#6B90BC`, `#846C53`).

Screenshots of each step: `step-1-start.png`, `step-2-layer-added.png`, `step-3-moved.png`,
`step-4-deleted.png`. They show the same values as the README.

## Proof that the check can fail

`R56_T007_MUTATION=stale-doc` runs against a copy of the README whose step 3 says `20px`
instead of `25px` (a stale walkthrough; the real README is not touched). The step 3 CSS check
fails, and so does the colour check that depends on it: **30/32, exit code 1**
(`mutation-results.json`, `mutation-run-output.txt`, `mutation-step-*.png`).

## Files

| File | Contents |
|---|---|
| `results.json`, `run-output.txt` | Normal run: inputs, observed CSS and preview values, every check, tool versions |
| `step-1-start.png` … `step-4-deleted.png` | The page after each walkthrough step |
| `mutation-results.json`, `mutation-run-output.txt`, `mutation-step-*.png` | The stale-doc mutation run (exit 1) |

No hardware or permission-gated browser features are used by this tool, so nothing needed stubbing.
