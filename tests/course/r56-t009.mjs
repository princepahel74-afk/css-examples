// R56-T009: motion and focus preferences for multicol/styling/column-gap.html
//
// The page is a static multicol demo (column-count: 3; column-gap: 40px) with
// a CSS textarea, an HTML textarea and a Reset button. It has no animation or
// transition, so this check documents that no motion is present and adds a
// focused regression for the static layout and keyboard focus.
//
// Every combination of width (360x800, 1280x800) and motion preference
// (reduce, no-preference) runs in a fresh browser context. Each run checks:
//   - motion   : no running animations, no animation/transition in any rule,
//                every element has animation-name none and 0s transitions;
//                the emulated preference really applies
//   - content  : the same text in both motion modes
//   - layout   : 3 columns with a 40px gap, measured from the rendered lines
//   - focus    : Tab reaches CSS textarea -> HTML textarea -> Reset, each with
//                a visible focus indicator (computed outline + pixel change)
//   - controls : editing the CSS changes the gap; Enter on Reset restores it
//
// Run from the repository root:
//   npm ci
//   npx playwright install chromium
//   node tests/course/r56-t009.mjs
//
// Exit code is 0 when every check passes and 1 when any check fails or the
// page throws an unexpected error.
//
// Self-checks (applied inside the test only):
//   R56_T009_MUTATION=hide-focus  removes the focus outline -> focus checks fail
//   R56_T009_MUTATION=add-motion  adds a transition/animation -> motion checks fail

import http from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const PAGE_PATH = "/multicol/styling/column-gap.html";
const WIDTHS = [360, 1280];
const MOTIONS = ["reduce", "no-preference"];
const EVIDENCE_DIR = path.join(ROOT, "work", "R56-T009");
const MUTATION = process.env.R56_T009_MUTATION || "";
const PREFIX = MUTATION ? `mutation-${MUTATION}-` : "";
const COLUMNS = 3;
const GAP = 40;
const CONTROLS = ["textarea.playable-css", "textarea.playable-html", "#reset"];

const MUTATION_CSS = {
  "hide-focus": "*:focus, *:focus-visible { outline: none !important; box-shadow: none !important; }",
  "add-motion":
    ".container { transition: column-gap 0.5s; } @keyframes r56-pulse { to { opacity: 0.5; } } section { animation: r56-pulse 1s infinite alternate; }",
};

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

// ---------- tiny static server for the repository ----------

function startServer() {
  const server = http.createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname);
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

// ---------- page measurements ----------

const motionState = (page) =>
  page.evaluate(() => {
    const ruleText = [];
    for (const sheet of document.styleSheets) {
      for (const rule of sheet.cssRules) ruleText.push(rule.cssText);
    }
    const all = [...document.querySelectorAll("*")];
    return {
      prefersReduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
      runningAnimations: document.getAnimations().length,
      rulesWithMotion: ruleText.filter((t) => /(^|[\s{;])(animation|transition)[\w-]*\s*:/.test(t) || /@keyframes/.test(t)).length,
      animatedElements: all.filter((el) => getComputedStyle(el).animationName !== "none").length,
      transitioningElements: all.filter((el) =>
        getComputedStyle(el).transitionDuration.split(",").some((d) => parseFloat(d) > 0),
      ).length,
    };
  });

const layout = (page) =>
  page.evaluate(() => {
    const c = document.querySelector("section .container");
    const cs = getComputedStyle(c);
    const box = c.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(c);
    const lefts = [...range.getClientRects()]
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r) => Math.round(r.left - box.left - parseFloat(cs.paddingLeft)));
    return {
      columnCount: cs.columnCount,
      columnGap: cs.columnGap,
      width: box.width,
      columnStarts: [...new Set(lefts)].sort((a, b) => a - b),
      text: document.querySelector("section").innerText.trim(),
    };
  });

const activeControl = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (el.classList.contains("playable-css")) return "textarea.playable-css";
    if (el.classList.contains("playable-html")) return "textarea.playable-html"; // also has id="code"
    if (el.id) return `#${el.id}`;
    return el.tagName.toLowerCase();
  });

const focusStyle = (page) =>
  page.evaluate(() => {
    const cs = getComputedStyle(document.activeElement);
    return {
      focusVisible: document.activeElement.matches(":focus-visible"),
      outline: `${cs.outlineStyle} ${cs.outlineWidth}`,
      visible: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0,
    };
  });

async function clipAround(page, selector) {
  await page.locator(selector).scrollIntoViewIfNeeded(); // at 360px Reset is below the fold
  const b = await page.locator(selector).boundingBox();
  const pad = 6;
  return { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad), width: b.width + pad * 2, height: b.height + pad * 2 };
}

// ---------- one combination ----------

async function runCombo(browser, url, width, motion) {
  const tag = `[${width}px ${motion}]`;
  const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: motion });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
  });
  page.on("response", (res) => {
    if (res.status() >= 400) errors.push(`HTTP ${res.status()}: ${res.url()}`);
  });
  await page.goto(url, { waitUntil: "load" });
  if (MUTATION) await page.addStyleTag({ content: MUTATION_CSS[MUTATION] });

  // Motion.
  const m = await motionState(page);
  check(`${tag} emulated preference applies`, motion === "reduce", m.prefersReduced);
  check(`${tag} no running animations`, 0, m.runningAnimations);
  check(`${tag} no animation or transition in any CSS rule`, 0, m.rulesWithMotion);
  check(`${tag} no element is animated or has a transition`, "0|0", `${m.animatedElements}|${m.transitioningElements}`);

  // Static layout.
  const l = await layout(page);
  const colWidth = (l.width - 2 * GAP) / COLUMNS; // container has no horizontal padding
  const expectedStarts = [0, 1, 2].map((i) => Math.round(i * (colWidth + GAP)));
  check(`${tag} container: column-count 3, column-gap 40px`, "3|40px", `${l.columnCount}|${l.columnGap}`);
  check(
    `${tag} text renders in 3 columns 40px apart (starts ${expectedStarts.join(", ")})`,
    true,
    l.columnStarts.length === COLUMNS && l.columnStarts.every((x, i) => Math.abs(x - expectedStarts[i]) <= 1),
  );

  // Keyboard focus.
  const unfocused = {};
  for (const sel of CONTROLS) unfocused[sel] = await page.screenshot({ clip: await clipAround(page, sel) });
  for (const sel of CONTROLS) {
    await page.keyboard.press("Tab");
    check(`${tag} Tab reaches ${sel}`, sel, await activeControl(page));
    const f = await focusStyle(page);
    check(`${tag} ${sel} shows a visible focus outline`, true, f.focusVisible && f.visible);
    const shot = await page.screenshot({ clip: await clipAround(page, sel) });
    check(`${tag} ${sel} looks different when focused`, true, !shot.equals(unfocused[sel]));
  }
  await page.screenshot({ path: path.join(EVIDENCE_DIR, `${PREFIX}${width}-${motion}-reset-focused.png`) });

  // Controls stay usable: change the gap, then Reset with the keyboard.
  const css = page.locator("textarea.playable-css");
  await css.fill((await css.inputValue()).replace("column-gap: 40px", "column-gap: 10px"));
  const changed = await layout(page);
  check(`${tag} editing the CSS changes column-gap to 10px`, "10px", changed.columnGap);
  await page.focus("#reset");
  await page.keyboard.press("Enter");
  const restored = await layout(page);
  check(`${tag} Enter on Reset restores column-gap 40px`, "40px", restored.columnGap);

  const after = await motionState(page);
  check(`${tag} still no running animations after interacting`, 0, after.runningAnimations);
  check(`${tag} no unexpected page errors`, "[]", JSON.stringify(errors));
  await context.close();
  return { motion: m, layout: { ...l, text: undefined, expectedStarts }, text: l.text };
}

// ---------- main test ----------

async function run() {
  let server;
  let browser;
  const startedAt = new Date().toISOString();
  let browserVersion = "unknown";
  const combos = {};

  try {
    server = await startServer();
    const url = `http://127.0.0.1:${server.address().port}${PAGE_PATH}`;
    await waitForServer(url);
    browser = await chromium.launch();
    browserVersion = browser.version();
    if (MUTATION) console.log(`NOTE  mutation '${MUTATION}' applied (test is expected to FAIL)`);

    for (const width of WIDTHS) {
      for (const motion of MOTIONS) combos[`${width}-${motion}`] = await runCombo(browser, url, width, motion);
      check(
        `[${width}px] same content with reduced motion and without`,
        combos[`${width}-no-preference`].text,
        combos[`${width}-reduce`].text,
      );
    }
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
    task: "R56-T009",
    page: PAGE_PATH,
    mutation: MUTATION || null,
    startedAt,
    inputs: { widths: WIDTHS, height: 800, motionPreferences: MOTIONS, tabOrder: CONTROLS },
    tools: {
      node: process.version,
      playwright: require("playwright/package.json").version,
      chromium: browserVersion,
      platform: `${process.platform} ${process.arch}`,
    },
    combos: Object.fromEntries(Object.entries(combos).map(([k, v]) => [k, { motion: v.motion, layout: v.layout }])),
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
