# R56-T009 evidence: motion and focus preferences on multicol/styling/column-gap.html

## What the page is

`multicol/styling/column-gap.html` demonstrates `column-gap`: a container with
`column-count: 3; column-gap: 40px` holds three paragraphs. A CSS textarea, an HTML textarea
(`id="code"`) and a Reset button make it editable; the inline script copies the textareas into
the page on `load` and `input`.

## Baseline (before this task)

Measured with Chromium at 360×800 and 1280×800, with `reducedMotion: reduce` and
`no-preference`:

| | 360px | 1280px |
|---|---|---|
| Running animations (`document.getAnimations()`) | 0 | 0 |
| CSS rules with `animation`/`transition`/`@keyframes` | 0 | 0 |
| Elements with an animation or a transition | 0 | 0 |
| Container width | 288px | 700px |
| Column starts (measured from rendered lines) | 0, 109, 219px | 0, 247, 493px |
| Tab order | CSS textarea → HTML textarea → Reset | same |
| Focus indicator | browser outline on all three | same |

The page is **non-animated**: there is no motion for `prefers-reduced-motion` to turn off, and the
text is identical with both settings. Focus is visible on every control at both widths. So the
page already met the requirements and **no page source was changed**; following the issue, this
task documents that no motion is present and adds a focused regression for the static layout and
focus.

## What was added

- `tests/course/r56-t009.mjs`: 78 checks over 4 combinations (2 widths × 2 motion preferences),
  each in a fresh context.
- `multicol/styling/README.md`: run/test notes and a "Motion and focus" section.

## Result

`node tests/course/r56-t009.mjs`: **78/78 checks pass, exit code 0** (`results.json`,
`run-output.txt`; `*-reset-focused.png` shows the Reset button focused in each combination).

## Proof that the check can fail

| Mutation (inside the test only) | What it injects | Result |
|---|---|---|
| `R56_T009_MUTATION=hide-focus` | `*:focus, *:focus-visible { outline: none !important; box-shadow: none !important; }` | Focus-outline checks fail for all three controls in all 4 combinations: **56/78, exit 1** |
| `R56_T009_MUTATION=add-motion` | a `column-gap` transition on `.container` and an infinite `@keyframes` animation on `section` | All motion checks fail in all 4 combinations: **62/78, exit 1** |

Files: `mutation-hide-focus-*` and `mutation-add-motion-*` (results, run output, screenshots).

## Files

| File | Contents |
|---|---|
| `results.json`, `run-output.txt` | The normal run: motion readings, measured columns, every check, tool versions |
| `<width>-<motion>-reset-focused.png` | Reset focused by keyboard in each combination |
| `mutation-hide-focus-*`, `mutation-add-motion-*` | The two mutation runs (exit 1) |

No hardware or permission-gated browser features are used by this page, so nothing needed stubbing.
