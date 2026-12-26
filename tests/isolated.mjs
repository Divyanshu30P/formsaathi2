import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import assert from "node:assert/strict";
const origin = "http://127.0.0.1:4196";
const server = createServer((_, res) => {
  res.setHeader("content-type", "text/html");
  res.end(
    '<h2>Applicant</h2><form><label>Full name<input></label><label>Email<input type=email></label><label>I agree<input type=checkbox></label><input type=password><button>Submit</button></form><section></section><iframe srcdoc="&lt;input&gt;"></iframe>',
  );
});
await new Promise((ok) => server.listen(4196, "127.0.0.1", ok));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(origin);
  await page.evaluate(() => {
    document.querySelector("section").attachShadow({ mode: "open" }).innerHTML =
      "<label>Last name<input></label>";
  });
  const client = await page.context().newCDPSession(page);
  const tree = await client.send("Page.getFrameTree");
  const { executionContextId: contextId } = await client.send(
    "Page.createIsolatedWorld",
    {
      frameId: tree.frameTree.frame.id,
      worldName: "FormSaathi integration test",
    },
  );
  async function run(expression) {
    const r = await client.send("Runtime.evaluate", {
      contextId,
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) throw Error("Isolated operation refused");
    return r.result.value;
  }
  assert.equal(
    await run(await readFile("extension-build/content.js", "utf8")),
    origin,
  );
  assert.equal(
    await page.evaluate(() => typeof globalThis.saathi),
    "undefined",
  );
  const call = (op, items = [], destination = origin) =>
    run(
      "globalThis.saathi(" +
        JSON.stringify({ origin: destination, op, items }) +
        ")",
    );
  await assert.rejects(call("scan", [], "https://example.org"));
  const { fields } = await call("scan");
  assert.equal(fields.filter((f) => !f.blocked).length, 3);
  assert(fields.some((f) => f.label === "Last name"));
  assert(fields.some((f) => f.blocked && f.type === "widget"));
  await page
    .locator("form label")
    .nth(1)
    .evaluate((n) => (n.firstChild.textContent = "Password"));
  const { written } = await call(
    "apply",
    fields.map((d) => ({ d, value: "Test" })),
  );
  assert.equal(written.length, 2);
  assert.equal(await page.locator("form input").first().inputValue(), "Test");
  assert.equal(await page.locator("input[type=email]").inputValue(), "");
  assert.equal(await page.locator("input[type=checkbox]").isChecked(), false);
  await page
    .locator("form input")
    .first()
    .evaluate((n) => {
      n.value = "Manual";
      n.dispatchEvent(new Event("input", { bubbles: true }));
    });
  assert.equal(await page.locator("form input").first().inputValue(), "Manual");
  assert.equal(await run("document.querySelector('input').value"), "Manual");
  assert.equal((await call("undo")).count, 1);
  assert.equal(await page.locator("form input").first().inputValue(), "Manual");
  await page.evaluate(() => history.pushState({}, "", "/another"));
  await assert.rejects(call("scan"));
  console.log(
    "PASS: isolated adapter at second localhost origin, page separation, open shadow root, blocked iframe, wrong origin, stale field, consent, undo and navigation",
  );
} finally {
  await browser.close();
  server.close();
}
