# R56-T010 evidence: a plausible UI regression on multicol/fragmentation/orphans.html

## What the page is

`multicol/fragmentation/orphans.html` demonstrates `orphans` in multi-column layout:
`.container { column-width: 200px; orphans: 3; }` holds three paragraphs. A CSS textarea, an
HTML textarea (`id="code"`) and a Reset button make it editable; the inline script copies the
textareas into the page on `load` and on `input`.

## Main visible behaviour (recorded at 800×800, Chromium)

| Behaviour | Recorded result |
|---|---|
| orphans | Lines per column: `[4]`, `[7, 3]`, `[4]`. Paragraph 2 skips the bottom of column 1 because only 2 lines would fit there and `orphans` is 3 |
| live-edit | Typing `orphans: 1` into the focused CSS box gives computed `orphans: 1` and `[4]`, `[1, 7, 2]`, `[4]` at once; the box keeps focus |
| reset | Reset restores the CSS text and `[4]`, `[7, 3]`, `[4]` |

The page already does this, so **no page source was changed**. Following the issue, this task
records the behaviour, breaks it on purpose in temporary fixtures, and adds assertions that
separate the broken states from the correct one.

## The deliberate breaks (temporary fixtures)

The test reads `orphans.html`, changes one thing in memory, and serves that copy to the test
browser with `context.route`. The file on disk is never written.

| Fixture | Plausible real-world cause | What the browser shows | Check that fails |
|---|---|---|---|
| `style-rule`: `orphans: 3;` removed | someone trims "unused" CSS | default `orphans: 2`; paragraph 2 leaves 2 lines in column 1: `[2, 6, 2]` | orphans only |
| `event-binding`: CSS box bound to `change` instead of `input` | a refactor swaps the event | typing changes nothing until the box loses focus; computed `orphans` stays 3 | live-edit only |

The test asserts that each fixture fails **exactly** its intended behaviour and nothing else, with
no page errors, so the failure is behavioural and not a crash.

Found while building it: with the `change` binding, the stale edit lands on blur, which moves the
layout under the pointer during a Reset click so the click misses the button. The Reset check
therefore blurs the box before clicking, so it measures Reset alone.

## Results

| Run | Result |
|---|---|
| `node tests/course/r56-t010.mjs` (4 runs) | **10/10, exit 0** every time (`results.json`, `run-output.txt`) |
| `R56_T010_SERVE=style-rule` (broken copy served as the page) | **9/10, exit 1**: "orphans" fails |
| `R56_T010_SERVE=event-binding` | **9/10, exit 1**: "live-edit" fails |

The `[source]` checks pass in every run: `orphans.html` still has `orphans: 3;` twice (style
element and CSS textarea) and still binds the CSS textarea to `input`. The final application
contains no mutation.

## Files

| File | Contents |
|---|---|
| `results.json`, `run-output.txt` | Normal run: recorded layouts, every check, tool versions |
| `page.png` | The page as committed |
| `fixture-style-rule.png`, `fixture-event-binding.png` | Each broken copy, after its run |
| `serve-<fixture>-*` | The two self-check runs with a broken copy served as the page (exit 1) |
