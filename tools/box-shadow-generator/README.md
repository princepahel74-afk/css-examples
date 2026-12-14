# Box-shadow generator

A tool for building CSS `box-shadow` values on an element and its `:before` and `:after`
pseudo-elements, with a live preview and the generated CSS.

- **Entry point:** `tools/box-shadow-generator/index.html` (loads `styles.css` and `script.js`;
  the script starts on the window `load` event)
- **Live version:** <https://mdn.github.io/css-examples/tools/box-shadow-generator/>

## Setup

The tool is static. From the repository root:

```sh
python3 -m http.server 8080
```

Then open <http://localhost:8080/tools/box-shadow-generator/>.

## Walkthrough: add one shadow and move it

This walkthrough is executed step by step by `tests/course/r56-t007.mjs`, which reads the
selectors and expected values below from this file, so they must stay in step with the page.

<!-- walkthrough:selectors -->
| Part of the page | Selector |
| --- | --- |
| Layer manager | `#layer_manager` |
| Add-layer button (+) | `#layer_manager [data-type="add"]` |
| Layer stacks (element, :before, :after) | `#stack_container > .container` |
| First shadow layer | `#stack_container .node[data-shid="0"]` |
| Delete button of that layer | `#stack_container .node[data-shid="0"] .delete` |
| Preview element | `#obj-element` |
| Position x box | `.ui-slider-input[data-topic="posX"] input` |
| Shadow properties panel | `#shadow_properties` |
| Generated CSS for the element | `#output .output[data-topic="element"]` |

### 1. Starting state

The layer manager shows three empty stacks: **element**, **:before** and **:after**. The
preview element is 300 × 100 px with no shadow, and the CSS Code panel shows:

<!-- walkthrough:css:initial -->
```css
element {
  width: 300px;
  height: 100px;
  background-color: #FFFFFF;
  position: relative;
}
```

### 2. Add a shadow layer

Click the **+** button at the top of the layer manager. A layer named **shadow 0** appears
in the element stack and becomes active, and the Shadow properties panel opens. The preview
first flashes a blue highlight for about 0.2 s (the tool's way of showing which layer is
active), then shows the new shadow: offset, blur and spread
<!-- walkthrough:preview:added -->`5px -5px 5px 0px`.

Each new shadow gets a **random colour** (`script.js` picks a random hue, a saturation of
0–74 % and a brightness of 50–99 %), so your colour will differ from run to run. Below it is
written as `#RRGGBB`; the preview uses the same colour as the generated CSS. The CSS Code
panel now reads:

<!-- walkthrough:css:added -->
```css
element {
  width: 300px;
  height: 100px;
  background-color: #FFFFFF;
  position: relative;
  box-shadow: 5px -5px 5px 0px #RRGGBB;
}
```

### 3. Move the shadow to the right

In **Position x**, replace the value with `25` and press Enter. The shadow moves 20 px further
to the right and keeps its colour: offset, blur and spread
<!-- walkthrough:preview:moved -->`25px -5px 5px 0px`,
and the CSS Code panel reads:

<!-- walkthrough:css:moved -->
```css
element {
  width: 300px;
  height: 100px;
  background-color: #FFFFFF;
  position: relative;
  box-shadow: 25px -5px 5px 0px #RRGGBB;
}
```

### 4. Delete the layer

Move the pointer over **shadow 0**: a small delete button appears at its right end (it is
hidden until you hover the layer). Click it. The layer disappears, the preview has no shadow
again, and the CSS Code panel is back to the starting state from step 1.

## Test

```sh
npm ci
npx playwright install chromium
node tests/course/r56-t007.mjs
```

The check starts its own local server, opens the entry point in a fresh Chromium context at
1280×900 and runs steps 1–4. It fails if any selector above matches nothing, if the generated
CSS or the preview's computed `box-shadow` differs from this file (the random colour must be
the same in the CSS and the preview, stay the same in step 3, and fall in the documented
range), or if the page logs an error. It exits with code `0` when everything passes and `1` otherwise.
