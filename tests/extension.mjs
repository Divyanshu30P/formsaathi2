import { chromium } from "playwright";
import {
  cp,
  mkdtemp,
  readFile,
  writeFile,
  rm,
  link,
  mkdir,
  readdir,
} from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import assert from "node:assert/strict";
// This disposable copy grants only localhost to emulate a toolbar gesture in headless Chromium.
const dir = await mkdtemp(resolve(tmpdir(), "saathi-"));
const ext = resolve(dir, "unpacked");
await cp("extension-build", ext, { recursive: true });
const manifest = JSON.parse(await readFile(ext + "/manifest.json", "utf8"));
assert.deepEqual(manifest.permissions, ["activeTab", "scripting"]);
assert.equal(manifest.host_permissions, undefined);
manifest.host_permissions = ["http://127.0.0.1/*"];
await writeFile(ext + "/manifest.json", JSON.stringify(manifest));
const target = createServer((_, res) => {
  res.setHeader("content-type", "text/html");
  res.end(
    '<h2>Applicant</h2><form><label>Full name<input></label><label>Email<input type="email"></label><label>I agree<input type="checkbox"></label><input type=password><button>Submit</button></form>',
  );
});
await new Promise((ok) => target.listen(4196, "127.0.0.1", ok));
let ctx;
try {
  ctx = await chromium.launchPersistentContext(dir + "/browser", {
    channel: "chromium",
    headless: true,
    args: ["--disable-extensions-except=" + ext, "--load-extension=" + ext],
  });
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const page = await ctx.newPage();
  await page.goto("http://127.0.0.1:4196/");
  const next = ctx.waitForEvent("page");
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: "http://127.0.0.1/*" });
    await start(tab);
  });
  const review = await next;
  review.setDefaultTimeout(25000);
  await review.getByText("http://127.0.0.1:4196", { exact: true }).waitFor();
  await review.getByText("Try fictional profile").click();
  await review.getByText("Scan active form").click();
  await review.getByLabel("Select high confidence").check();
  const fill = review.getByRole("button", { name: /Fill approved/ });
  assert(await fill.isDisabled());
  await page
    .locator("label")
    .nth(1)
    .evaluate((n) => (n.firstChild.textContent = "Password"));
  await review.getByLabel(/I approve sharing/).check();
  await fill.click();
  await review.getByText(/1 of 2 verified/).waitFor();
  assert.equal(await page.locator("input").first().inputValue(), "Asha Rao");
  assert.equal(await page.locator("input[type=email]").inputValue(), "");
  assert.equal(await page.locator("input[type=checkbox]").isChecked(), false);
  await review.getByText(/Undo unchanged/).click();
  await review.getByText(/1 unchanged/).waitFor();
  assert.equal(await page.locator("input").first().inputValue(), "");
  await page.reload();
  await review.getByText("Scan active form").click();
  await review.getByText(/Cannot verify/).waitFor();
  console.log(
    "PASS: second origin, isolated scan, hostname and explicit approval, stale label refused, consent untouched, retained value, undo and navigation refusal",
  );
} finally {
  await ctx?.close();
  target.close();
  await rm(dir, { recursive: true, force: true });
}
