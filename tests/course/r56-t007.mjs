// R56-T007: executable walkthrough for tools/box-shadow-generator
//
// tools/box-shadow-generator/README.md documents the entry point, the setup
// command and a 4-step walkthrough (add a shadow layer, move it, delete it).
// This check READS that README - its selector table, its expected CSS blocks
// and its expected preview values - and performs every step in a real browser,
// so the documentation cannot drift away from the page without this failing.
//
// A new shadow gets a random colour (script.js: random hue, saturation 0-74 %,
// value 50-99 %). The README writes it as #RRGGBB; the check requires the
// colour to be the same in the generated CSS and the preview, to stay the
// same after the shadow is moved, and to fall in that documented range.
//
// Run from the repository root:
//   npm ci
//   npx playwright install chromium
//   node tests/course/r56-t007.mjs
//
// Exit code is 0 when every check passes and 1 when any check fails or the
// page throws an unexpected error.
//
// Self-check: R56_T007_MUTATION=stale-doc runs against a copy of the README in
// which the documented Position x result says 20px instead of 25px (a stale
// walkthrough). The check must then fail (exit 1). The real README is never
// modified.

import http from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const TOOL_DIR = "/tools/box-shadow-generator/";
const ENTRY = TOOL_DIR + "index.html";
const README = path.join(ROOT, "tools", "box-shadow-generator", "README.md");
const VIEWPORT = { width: 1280, height: 900 };
const EVIDENCE_DIR = path.join(ROOT, "work", "R56-T007");
const MUTATION = process.env.R56_T007_MUTATION || "";
const PREFIX = MUTATION ? "mutation-" : "";
const POS_X = "25"; // the value typed in step 3, as documented

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
};

// ---------- tiny static server for the repository ----------

function startServer() {
  const server = http.createServer(async (req, res) => {
    try {
      let urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (urlPath.endsWith("/")) urlPath += "index.html";
      const filePath = path.normalize(path.join(ROOT, urlPath));
      if (!filePath.startsWith(ROOT)) {
        res.writeHead(403).end("Forbidden");
        return;
      }
      const body = await readFile(filePath);
      res.writeHead(200, {
        "Content-Type": MIME[path.extname(filePath)] || "application/octet-stream",
      });
      res.end(body);
    } catch {
      res.writeHead(404).end("Not found");
    }
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

async function waitForServer(url, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Server did not become ready at ${url}`);
}

// ---------- check bookkeeping ----------

const checks = [];
function check(name, expected, actual, pass = Object.is(expected, actual)) {
  checks.push({ name, expected, actual, pass });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}`);
  if (!pass) {
    console.log(`      expected: ${JSON.stringify(expected)}`);
    console.log(`      actual:   ${JSON.stringify(actual)}`);
  }
}

// ---------- reading the walkthrough from the README ----------

function parseWalkthrough(md) {
  const css = {};
  for (const m of md.matchAll(/<!-- walkthrough:css:([\w-]+) -->\s*```css\n([\s\S]*?)```/g)) {
    css[m[1]] = m[2];
  }
  const preview = {};
  for (const m of md.matchAll(/<!-- walkthrough:preview:([\w-]+) -->`([^`]+)`/g)) {
    preview[m[1]] = m[2];
  }
  const selectors = [];
  const table = md.split("<!-- walkthrough:selectors -->")[1] || "";
  for (const line of table.split("\n").slice(1)) {
    if (!line.trim().startsWith("|")) break;
    const cell = line.split("|")[2] || "";
    const sel = cell.match(/`([^`]+)`/);
    if (sel) selectors.push(sel[1]);
  }
  return { css, preview, selectors };
}

// Generated CSS and documented CSS compare without whitespace (the page puts
// each value on its own line).
const squash = (s) => s.replace(/\s+/g, "");

// "rgb(143, 164, 239) 25px -5px 5px 1.66e-09px" -> { lengths: "25px -5px 5px 0px", rgb: [143, 164, 239] }
function splitShadow(computed) {
  if (!computed || computed === "none") return { lengths: "none", rgb: null };
  const color = computed.match(/rgba?\(([^)]*)\)/);
  const lengths = computed
    .replace(color ? color[0] : "", "")
    .trim()
    .split(/\s+/)
    .map((v) => `${Math.round(parseFloat(v))}px`)
    .join(" ");
  return { lengths, rgb: color ? color[1].split(",").slice(0, 3).map((n) => Number(n)) : null };
}

// Compares generated CSS with a README block in which #RRGGBB stands for the
// random colour. Returns { match, hex }.
function matchCss(documented, actual) {
  const pattern = squash(documented)
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace("#RRGGBB", "(#[0-9A-F]{6})");
  const m = squash(actual).match(new RegExp(`^${pattern}$`));
  return { match: !!m, hex: m && m[1] ? m[1] : null };
}

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

// HSV saturation and value (0-100) of an [r, g, b] colour.
function hsv([r, g, b]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return { s: max === 0 ? 0 : Math.round(((max - min) / max) * 100), v: Math.round((max / 255) * 100) };
}

// ---------- main test ----------

async function run() {
  let server;
  let browser;
  const startedAt = new Date().toISOString();
  let browserVersion = "unknown";
  const observed = {};

  try {
    let md = await readFile(README, "utf8");
    if (MUTATION === "stale-doc") {
      md = md.replace("box-shadow: 25px -5px 5px 0px #RRGGBB;", "box-shadow: 20px -5px 5px 0px #RRGGBB;");
      console.log("NOTE  mutation 'stale-doc': README copy says 20px instead of 25px (test is expected to FAIL)");
    }
    const doc = parseWalkthrough(md);
    check("README documents 9 selectors", 9, doc.selectors.length);
    check("README documents 3 expected CSS blocks", "added,initial,moved", Object.keys(doc.css).sort().join(","));
    check("README documents 2 expected preview values", "added,moved", Object.keys(doc.preview).sort().join(","));

    server = await startServer();
    const base = `http://127.0.0.1:${server.address().port}`;
    await waitForServer(base + ENTRY);

    browser = await chromium.launch();
    browserVersion = browser.version();
    const context = await browser.newContext({ viewport: VIEWPORT }); // fresh context
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
    });
    page.on("requestfailed", (req) =>
      errors.push(`requestfailed: ${req.url()} ${req.failure()?.errorText}`),
    );
    page.on("response", (res) => {
      if (res.status() >= 400) errors.push(`HTTP ${res.status()}: ${res.url()}`);
    });

    const output = () => page.locator('#output .output[data-topic="element"]').innerText();
    const shadow = () =>
      page.evaluate(() => getComputedStyle(document.getElementById("obj-element")).boxShadow);
    // Wait until the preview has settled: the tool flashes a 0.2 s highlight
    // with a CSS transition when a layer becomes active, then removes the
    // transition. Settled = no inline transition left and the same computed
    // box-shadow on several polls in a row.
    const settleOn = async () => {
      await page.evaluate(() => { window.__r56t007 = { last: null, same: 0 }; });
      await page.waitForFunction(
        () => {
          const el = document.getElementById("obj-element");
          const v = getComputedStyle(el).boxShadow;
          const st = window.__r56t007;
          st.same = v === st.last ? st.same + 1 : 0;
          st.last = v;
          return el.style.transition === "" && st.same >= 3;
        },
        null,
        { polling: 50, timeout: 5000 },
      );
      await page.evaluate(() => { delete window.__r56t007; });
    };

    // Setup: the documented entry URL (directory) serves the tool.
    await page.goto(base + TOOL_DIR, { waitUntil: "load" });
    check("[setup] documented URL opens the tool", "Box-shadow generator", await page.title());

    // Every documented selector exists on the page (the layer ones after step 2).
    const later = doc.selectors.filter((s) => s.includes('data-shid="0"'));
    for (const sel of doc.selectors.filter((s) => !later.includes(s))) {
      check(`[selectors] ${sel} matches the page`, true, (await page.locator(sel).count()) > 0);
    }

    // Step 1: starting state.
    const stacks = await page.locator("#stack_container > .container .title").allInnerTexts();
    check("[step 1] three stacks: element, :before, :after", "element|:before|:after", stacks.join("|"));
    check("[step 1] no shadow layers yet", 0, await page.locator("#stack_container .node").count());
    observed.initialShadow = await shadow();
    check("[step 1] preview has no shadow", "none", observed.initialShadow);
    observed.initialCss = await output();
    check("[step 1] generated CSS matches the README", squash(doc.css.initial), squash(observed.initialCss));
    await page.screenshot({ path: path.join(EVIDENCE_DIR, `${PREFIX}step-1-start.png`) });

    // Step 2: add a shadow layer.
    await page.click('#layer_manager [data-type="add"]');
    await settleOn();
    for (const sel of later) {
      check(`[selectors] ${sel} matches the page`, true, (await page.locator(sel).count()) > 0);
    }
    check("[step 2] layer 'shadow 0' appears", "shadow 0",
      (await page.locator('#stack_container .node[data-shid="0"]').innerText()).trim());
    check("[step 2] new layer is active", "layer",
      await page.locator('#stack_container .node[data-shid="0"]').getAttribute("data-active"));
    check("[step 2] Shadow properties panel is shown", true, await page.locator("#shadow_properties").isVisible());
    observed.addedShadow = await shadow();
    const added = splitShadow(observed.addedShadow);
    check("[step 2] preview offset, blur and spread match the README", doc.preview.added, added.lengths);
    observed.addedCss = await output();
    const addedCss = matchCss(doc.css.added, observed.addedCss);
    check("[step 2] generated CSS matches the README", squash(doc.css.added), squash(observed.addedCss), addedCss.match);
    observed.colour = addedCss.hex;
    check("[step 2] preview uses the same colour as the CSS", JSON.stringify(addedCss.hex && hexToRgb(addedCss.hex)), JSON.stringify(added.rgb));
    const tone = added.rgb ? hsv(added.rgb) : { s: -1, v: -1 };
    check("[step 2] random colour is in the documented range (saturation 0-74 %, value 50-99 %)",
      "s <= 75, 49 <= v <= 100", `s=${tone.s}, v=${tone.v}`, tone.s >= 0 && tone.s <= 75 && tone.v >= 49 && tone.v <= 100);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, `${PREFIX}step-2-layer-added.png`) });

    // Step 3: Position x = 25.
    const posX = page.locator('.ui-slider-input[data-topic="posX"] input');
    await posX.fill(POS_X);
    await posX.press("Enter");
    await settleOn();
    check("[step 3] Position x box shows 25", POS_X, await posX.inputValue());
    observed.movedShadow = await shadow();
    const moved = splitShadow(observed.movedShadow);
    check("[step 3] preview offset, blur and spread match the README", doc.preview.moved, moved.lengths);
    observed.movedCss = await output();
    const movedCss = matchCss(doc.css.moved, observed.movedCss);
    check("[step 3] generated CSS matches the README", squash(doc.css.moved), squash(observed.movedCss), movedCss.match);
    check("[step 3] colour is unchanged after moving", observed.colour, movedCss.hex);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, `${PREFIX}step-3-moved.png`) });

    // Step 4: delete the layer.
    await page.hover('#stack_container .node[data-shid="0"]'); // the delete button only shows on hover
    await page.click('#stack_container .node[data-shid="0"] .delete');
    await settleOn();
    check("[step 4] layer is gone", 0, await page.locator("#stack_container .node").count());
    observed.deletedShadow = await shadow();
    check("[step 4] preview has no shadow again", "none", observed.deletedShadow);
    check("[step 4] generated CSS is back to the starting state", squash(doc.css.initial), squash(await output()));
    await page.screenshot({ path: path.join(EVIDENCE_DIR, `${PREFIX}step-4-deleted.png`) });

    check("[page] no unexpected page errors", "[]", JSON.stringify(errors));
    await context.close();
  } catch (err) {
    check("test ran without crashing", "no exception", String((err && err.stack) || err), false);
  } finally {
    if (browser) await browser.close();
    if (server) {
      server.closeAllConnections?.();
      await new Promise((r) => server.close(r));
    }
  }

  const failed = checks.filter((c) => !c.pass).length;
  const results = {
    task: "R56-T007",
    entryPoint: ENTRY,
    walkthroughSource: "tools/box-shadow-generator/README.md",
    mutation: MUTATION || null,
    startedAt,
    inputs: { viewport: VIEWPORT, steps: ["start", "click +", `Position x = ${POS_X} + Enter`, "delete layer"] },
    tools: {
      node: process.version,
      playwright: require("playwright/package.json").version,
      chromium: browserVersion,
      platform: `${process.platform} ${process.arch}`,
    },
    observed,
    summary: { total: checks.length, passed: checks.length - failed, failed },
    checks,
  };
  await writeFile(path.join(EVIDENCE_DIR, `${PREFIX}results.json`), JSON.stringify(results, null, 2) + "\n");

  console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
  return failed === 0;
}

await mkdir(EVIDENCE_DIR, { recursive: true });
const ok = await run().catch((err) => {
  console.error(err);
  return false;
});
process.exitCode = ok ? 0 : 1;
