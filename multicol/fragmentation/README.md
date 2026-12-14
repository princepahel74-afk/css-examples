# multicol/fragmentation

Live examples that show how content breaks across columns in a multi-column layout.

| Page | Property it demonstrates |
|---|---|
| `orphans.html` | `orphans`: the fewest lines of a paragraph that may be left at the bottom of a column |
| `break-before.html` | `break-before` |
| `break-inside.html` | `break-inside` |

Each page has an editable CSS box, an editable HTML box and a Reset button. Editing either box
updates the example straight away.

## Run it

Serve the repository root with any static server and open the page, for example:

```sh
npx http-server . -p 8080
# then open http://localhost:8080/multicol/fragmentation/orphans.html
```

## Regression check for `orphans.html` (R56-T010)

`orphans.html` sets `.container { column-width: 200px; orphans: 3; }`. In an 800×800 window the
container gets three columns, and the second paragraph starts near the bottom of column 1. With
`orphans: 3` it cannot leave only 1 or 2 lines there, so it moves to the top of column 2:

| | Lines per column for the 3 paragraphs |
|---|---|
| `orphans: 3` (the page) | `[4]`, `[7, 3]`, `[4]` |
| `orphans` removed (browser default 2) | `[4]`, `[2, 6, 2]`, `[4]` |
| `orphans: 1` typed into the CSS box | `[4]`, `[1, 7, 2]`, `[4]` |

The check records three visible behaviours:

| Behaviour | What must be true |
|---|---|
| orphans | every paragraph that breaks across columns keeps at least 3 lines in its first column |
| live-edit | typing `orphans: 1` in the focused CSS box changes the preview at once (`input` event) |
| reset | Reset puts back the original CSS and the original layout |

It then loads two temporary broken copies of the page (changed in memory and served only to the
test browser; this file is never edited) and requires each one to fail for its own reason only:

| Fixture | What it breaks | Must fail |
|---|---|---|
| `style-rule` | `orphans: 3;` removed from the demo CSS | only "orphans" |
| `event-binding` | the CSS box listens for `change` instead of `input` | only "live-edit" |

Finally it reads `orphans.html` from disk and confirms that `orphans: 3;` and the `input`
binding are still there, so no mutation was left in the page.

```sh
npm ci
npx playwright install chromium
node tests/course/r56-t010.mjs
```

Exit code 0 means all checks passed. To see the check catch a regression, serve a broken copy in
place of the page: `R56_T010_SERVE=style-rule node tests/course/r56-t010.mjs` (or
`event-binding`) exits 1. Evidence is in `work/R56-T010/`.
