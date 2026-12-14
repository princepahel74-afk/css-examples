// R56-T008: safe text rendering for multicol/spanning/h2-span.html
//
// The page copies two textareas into the page on every input event:
//   CSS textarea  -> the demo's <style class="editable">   (text only)
//   HTML textarea -> the preview <section>                 (rich HTML, the lesson)
//
// Contract checked here:
//   1. CSS editor: whatever is typed, including "<img src=x onerror=...>" and
//      "</style><img ...>", stays the text of the <style> element. No element
//      is created and no handler runs.
//   2. HTML editor: the reader's markup renders (that is the lesson: an <h2>
//      spanning all columns), but scripts, inline event handlers (on...),
//      javascript: URLs and srcdoc never run. "<img src=x onerror=...>" gives
//      an <img> with no onerror, and the handler never executes.
//   3. The demo still teaches its point, Reset still works, no page errors.
//
// Run from the repository root:
//   npm ci
//   npx playwright install chromium
//   node tests/course/r56-t008.mjs
//
// Exit code is 0 when every check passes and 1 when any check fails or the
// page throws an unexpected error. Results go to work/R56-T008/
// (set R56_T008_LABEL=baseline to save a run under baseline-* names).

import http from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const PAGE_PATH = "/multicol/spanning/h2-span.html";
const VIEWPORT = { width: 1280, height: 800 };
const EVIDENCE_DIR = path.join(ROOT, "work", "R56-T008");
const LABEL = process.env.R56_T008_LABEL || "";
const PREFIX = LABEL ? `${LABEL}-` : "";

// Every payload increments window.__r56t008 if any of its code ever runs.
const RUN = "window.__r56t008=(window.__r56t008||0)+1";
const IMG = `<img src=x onerror="${RUN}">`;
const PAYLOADS = {
  css: [
    { name: "img onerror string", text: IMG },
    { name: "style break-out attempt", text: `</style>${IMG}` },
  ],
  html: [
    { name: "img onerror", text: IMG, element: "img", attr: "onerror" },
    { name: "script element", text: `<script>${RUN}</script><p>after</p>`, element: "script" },
    { name: "svg onload", text: `<svg onload="${RUN}"></svg>`, element: "svg", attr: "onload" },
    { name: "javascript: link", text: `<a id="r56-link" href="javascript:${RUN}">link</a>`, element: "a", attr: "href", click: "#r56-link" },
    { name: "iframe srcdoc", text: `<iframe srcdoc="<script>parent.${RUN}</script>"></iframe>`, element: "iframe", attr: "srcdoc" },
  ],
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

// ---------- page helpers ----------

async function openPage(browser, url) {
  const context = await browser.newContext({ viewport: VIEWPORT }); // fresh context per payload
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    // The <img src=x> payload requests ./x, which is expected to 404.
    if (msg.type() === "error" && !msg.location().url.endsWith("/multicol/spanning/x")) {
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  page.on("response", (res) => {
    if (res.status() >= 400 && !res.url().endsWith("/multicol/spanning/x")) {
      errors.push(`HTTP ${res.status()}: ${res.url()}`);
    }
  });
  await page.goto(url, { waitUntil: "load" });
  return { context, page, errors };
}

const handlerRuns = (page) => page.evaluate(() => window.__r56t008 || 0);

// ---------- main test ----------

async function run() {
  let server;
  let browser;
  const startedAt = new Date().toISOString();
  let browserVersion = "unknown";
  const observed = { css: {}, html: {} };

  try {
    server = await startServer();
    const url = `http://127.0.0.1:${server.address().port}${PAGE_PATH}`;
    await waitForServer(url);
    browser = await chromium.launch();
    browserVersion = browser.version();

    // 1. The demo itself: the h2 spans all columns.
    {
      const { context, page, errors } = await openPage(browser, url);
      const demo = await page.evaluate(() => {
        const c = document.querySelector("section .container");
        const h2 = c.querySelector("h2");
        return {
          columnSpan: getComputedStyle(h2).columnSpan,
          h2Width: Math.round(h2.getBoundingClientRect().width),
          containerWidth: Math.round(c.getBoundingClientRect().width),
          columnWidth: getComputedStyle(c).columnWidth,
          paragraphs: c.querySelectorAll("p").length,
        };
      });
      observed.demo = demo;
      check("[demo] h2 has column-span: all", "all", demo.columnSpan);
      check("[demo] h2 is as wide as the multicol container", demo.containerWidth, demo.h2Width);
      check("[demo] container uses column-width: 200px", "200px", demo.columnWidth);
      check("[demo] 3 paragraphs and the heading render as markup", 3, demo.paragraphs);
      check("[demo] no page errors on load", "[]", JSON.stringify(errors));
      await page.screenshot({ path: path.join(EVIDENCE_DIR, `${PREFIX}demo.png`) });
      await context.close();
    }

    // 2. CSS editor: text only.
    for (const p of PAYLOADS.css) {
      const tag = `[css: ${p.name}]`;
      const { context, page, errors } = await openPage(browser, url);
      await page.locator("textarea.playable-css").fill(p.text);
      await page.waitForTimeout(300);
      const s = await page.evaluate(() => {
        const st = document.querySelector("style.editable");
        return {
          styleText: st.textContent,
          styleChildren: st.children.length,
          imgs: document.querySelectorAll("img").length,
        };
      });
      const runs = await handlerRuns(page);
      observed.css[p.name] = { ...s, handlerRuns: runs };
      check(`${tag} string stays the exact text of the <style>`, p.text, s.styleText);
      check(`${tag} no element created inside <style>`, 0, s.styleChildren);
      check(`${tag} no <img> anywhere in the page`, 0, s.imgs);
      check(`${tag} handler never runs`, 0, runs);
      check(`${tag} no page errors`, "[]", JSON.stringify(errors));
      await context.close();
    }

    // 3. HTML editor: markup renders, code never runs.
    for (const p of PAYLOADS.html) {
      const tag = `[html: ${p.name}]`;
      const { context, page, errors } = await openPage(browser, url);
      await page.locator("textarea.playable-html").fill(p.text);
      await page.waitForTimeout(300);
      if (p.click) await page.click(p.click).catch(() => {});
      await page.waitForTimeout(300);
      const s = await page.evaluate(
        ({ element, attr }) => {
          const el = document.querySelector(`section ${element}`);
          return {
            element: !!el,
            attrLeft: !!el && !!attr && el.hasAttribute(attr),
            sectionHTML: document.querySelector("section").innerHTML,
          };
        },
        { element: p.element, attr: p.attr || null },
      );
      const runs = await handlerRuns(page);
      observed.html[p.name] = { ...s, handlerRuns: runs };
      check(`${tag} handler never runs`, 0, runs);
      if (p.element === "script") {
        check(`${tag} <script> is not inserted`, false, s.element);
        check(`${tag} the markup after it still renders`, true, s.sectionHTML.includes("<p>after</p>"));
      } else {
        check(`${tag} the <${p.element}> markup still renders`, true, s.element);
        check(`${tag} its ${p.attr} attribute is removed`, false, s.attrLeft);
      }
      check(`${tag} no page errors`, "[]", JSON.stringify(errors));
      if (p.element === "img") {
        await page.screenshot({ path: path.join(EVIDENCE_DIR, `${PREFIX}html-img-payload.png`) });
      }
      await context.close();
    }

    // 4. Rich HTML still works for the lesson, and Reset restores the demo.
    {
      const tag = "[html: lesson markup]";
      const { context, page, errors } = await openPage(browser, url);
      await page.locator("textarea.playable-html").fill(
        '<div class="container"><p>One</p><h2 class="extra">Second heading</h2><p>Two</p></div>',
      );
      await page.waitForTimeout(300);
      const s = await page.evaluate(() => {
        const h2 = document.querySelector("section h2.extra");
        return {
          text: h2 && h2.textContent,
          className: h2 && h2.className,
          span: h2 && getComputedStyle(h2).columnSpan,
        };
      });
      check(`${tag} new <h2 class="extra"> renders with its class`, "Second heading|extra", `${s.text}|${s.className}`);
      check(`${tag} new heading spans all columns`, "all", s.span);
      await page.click("#reset");
      const after = await page.evaluate(() => ({
        heading: document.querySelector("section h2")?.textContent,
        paragraphs: document.querySelectorAll("section .container p").length,
        css: document.querySelector("style.editable").textContent.includes("column-span: all"),
      }));
      check(`${tag} Reset restores the original demo`, "A heading|3|true", `${after.heading}|${after.paragraphs}|${after.css}`);
      check(`${tag} no page errors`, "[]", JSON.stringify(errors));
      await context.close();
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
    task: "R56-T008",
    page: PAGE_PATH,
    label: LABEL || null,
    startedAt,
    inputs: { viewport: VIEWPORT, payloads: PAYLOADS },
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
