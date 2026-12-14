// R56-T010: catch a plausible UI regression in multicol/fragmentation/orphans.html
//
// The page teaches `orphans` in multi-column layout:
//   .container { column-width: 200px; orphans: 3; }
// so a paragraph that breaks across columns never leaves fewer than 3 lines
// at the bottom of a column. At 800x800 the second paragraph would leave 2
// lines at the bottom of column 1 without this rule; with it, the paragraph
// moves to the top of column 2.
//
// Main visible behaviour, checked on the real page:
//   orphans    - every paragraph that breaks across columns keeps >= 3 lines
//                in its first column
//   live-edit  - typing in the CSS textarea updates the preview at once
//                (changing orphans to 1 lets a single line stay behind)
//   reset      - Reset brings back orphans: 3 and the original layout
//
// Then two TEMPORARY fixtures (the page HTML is changed in memory and served
// to the browser; the file on disk is never touched) each break one thing a
// real edit could plausibly break:
//   style-rule     - `orphans: 3;` removed from the demo CSS
//   event-binding  - the CSS textarea listens for "change" instead of "input"
// For each, the check requires that exactly the matching behaviour fails:
// style-rule -> only "orphans", event-binding -> only "live-edit".
// Finally it confirms the real file still contains both originals.
//
// Run from the repository root:
//   npm ci
//   npx playwright install chromium
//   node tests/course/r56-t010.mjs
//
// Exit code is 0 when every check passes and 1 when any check fails or the
// page throws an unexpected error.
//
// Self-check: R56_T010_SERVE=style-rule (or event-binding) serves that broken
// fixture in place of the real page for the main checks, as if the regression
// had been committed. The check must then exit 1.

import http from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const PAGE_PATH = "/multicol/fragmentation/orphans.html";
const PAGE_FILE = path.join(ROOT, "multicol", "fragmentation", "orphans.html");
const VIEWPORT = { width: 800, height: 800 };
const EVIDENCE_DIR = path.join(ROOT, "work", "R56-T010");
const SERVE = process.env.R56_T010_SERVE || "";
const PREFIX = SERVE ? `serve-${SERVE}-` : "";
const MIN_LINES = 3;

const ORIGINAL_BINDING = 'textareaCSS.addEventListener("input", fillCode);';
const FIXTURES = {
  "style-rule": {
    breaks: "orphans",
    apply: (html) => html.replaceAll(/\n\s*orphans: 3;/g, ""),
  },
  "event-binding": {
    breaks: "live-edit",
    apply: (html) =>
      html.replace(ORIGINAL_BINDING, 'textareaCSS.addEventListener("change", fillCode);'),
  },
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

// ---------- measuring the layout ----------

// For each paragraph: how many lines sit in each column, in column order.
const fragments = (page) =>
  page.evaluate(() => {
    const c = document.querySelector("section .container");
    const box = c.getBoundingClientRect();
    return [...c.querySelectorAll("p")].map((p) => {
      const range = document.createRange();
      range.selectNodeContents(p);
      const lines = new Map();
      for (const r of range.getClientRects()) {
        if (r.width === 0 || r.height === 0) continue;
        lines.set(`${Math.round(r.left - box.left)}:${Math.round(r.top)}`, Math.round(r.left - box.left));
      }
      const perColumn = {};
      for (const col of lines.values()) perColumn[col] = (perColumn[col] || 0) + 1;
      return Object.keys(perColumn)
        .map(Number)
        .sort((a, b) => a - b)
        .map((col) => perColumn[col]);
    });
  });

const orphansValue = (page) =>
  page.evaluate(() => getComputedStyle(document.querySelector("section .container")).orphans);

// Runs the three behaviours on a page and returns { name: {pass, detail} }.
async function behaviours(page) {
  const out = {};

  const frags = await fragments(page);
  const split = frags.filter((f) => f.length > 1);
  out.orphans = {
    pass: split.length > 0 && split.every((f) => f[0] >= MIN_LINES),
    detail: { linesPerColumn: frags, orphans: await orphansValue(page) },
  };

  // Type a change without leaving the textarea: the preview must update now.
  const css = page.locator("textarea.playable-css");
  await css.focus();
  const original = await css.inputValue();
  const edited = original.includes("orphans: 3")
    ? original.replace("orphans: 3", "orphans: 1")
    : original.replace("column-width: 200px;", "column-width: 200px;\n  orphans: 1;");
  await css.fill(edited); // fires "input", not "change"
  const stillFocused = await page.evaluate(() => document.activeElement.classList.contains("playable-css"));
  const afterEdit = await orphansValue(page);
  const editFrags = await fragments(page);
  out["live-edit"] = {
    pass: stillFocused && afterEdit === "1" && editFrags.some((f) => f.length > 1 && f[0] === 1),
    detail: { orphansAfterTyping: afterEdit, linesPerColumn: editFrags, textareaStillFocused: stillFocused },
  };

  // Leave the textarea first so the Reset check does not depend on which
  // event the textarea is bound to (with a "change" binding the stale edit
  // would land on blur and shift the layout under the pointer mid-click).
  await css.evaluate((el) => el.blur());
  await page.click("#reset");
  const afterReset = await fragments(page);
  out.reset = {
    pass:
      (await css.inputValue()) === (await page.evaluate(() => window.cssCode)) &&
      JSON.stringify(afterReset) === JSON.stringify(frags),
    detail: { linesPerColumn: afterReset },
  };
  return out;
}

async function openPage(browser, url, fixtureName) {
  const context = await browser.newContext({ viewport: VIEWPORT }); // fresh context
  if (fixtureName) {
    const html = FIXTURES[fixtureName].apply(await readFile(PAGE_FILE, "utf8"));
    await context.route(url, (route) =>
      route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html }),
    );
  }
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
  return { context, page, errors };
}

// ---------- main test ----------

async function run() {
  let server;
  let browser;
  const startedAt = new Date().toISOString();
  let browserVersion = "unknown";
  const record = {};

  try {
    server = await startServer();
    const url = `http://127.0.0.1:${server.address().port}${PAGE_PATH}`;
    await waitForServer(url);
    browser = await chromium.launch();
    browserVersion = browser.version();
    if (SERVE) console.log(`NOTE  serving the '${SERVE}' fixture as the page (test is expected to FAIL)`);

    // 1. The page as committed (or a fixture, for the self-check).
    {
      const { context, page, errors } = await openPage(browser, url, SERVE || null);
      await page.screenshot({ path: path.join(EVIDENCE_DIR, `${PREFIX}page.png`) });
      const b = await behaviours(page);
      record.page = b;
      check("[page] orphans: no split paragraph leaves fewer than 3 lines in a column", true, b.orphans.pass);
      check("[page] live-edit: typing in the CSS textarea updates the preview at once", true, b["live-edit"].pass);
      check("[page] reset: Reset restores the CSS and the original layout", true, b.reset.pass);
      check("[page] no unexpected page errors", "[]", JSON.stringify(errors));
      await context.close();
    }

    // 2. Each temporary fixture fails for exactly its intended reason.
    for (const [name, fx] of Object.entries(FIXTURES)) {
      const { context, page, errors } = await openPage(browser, url, name);
      const b = await behaviours(page);
      record[name] = b;
      const failing = Object.keys(b).filter((k) => !b[k].pass);
      check(`[fixture ${name}] fails only "${fx.breaks}"`, fx.breaks, failing.join(","));
      check(`[fixture ${name}] no page errors (the break is behavioural, not a crash)`, "[]", JSON.stringify(errors));
      await page.screenshot({ path: path.join(EVIDENCE_DIR, `${PREFIX}fixture-${name}.png`) });
      await context.close();
    }

    // 3. The committed page contains no mutation.
    const source = await readFile(PAGE_FILE, "utf8");
    check("[source] orphans.html still declares orphans: 3 (style and textarea)", 2, (source.match(/orphans: 3;/g) || []).length);
    check("[source] orphans.html still binds the CSS textarea to input", true, source.includes(ORIGINAL_BINDING));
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
    task: "R56-T010",
    page: PAGE_PATH,
    servedInPlaceOfPage: SERVE || null,
    startedAt,
    inputs: {
      viewport: VIEWPORT,
      minLinesPerColumn: MIN_LINES,
      fixtures: {
        "style-rule": "remove 'orphans: 3;' from the demo CSS (style element and CSS textarea)",
        "event-binding": `replace ${ORIGINAL_BINDING} with the "change" event`,
      },
      liveEdit: "orphans: 3 -> orphans: 1 typed into the focused CSS textarea",
    },
    tools: {
      node: process.version,
      playwright: require("playwright/package.json").version,
      chromium: browserVersion,
      platform: `${process.platform} ${process.arch}`,
    },
    record,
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
