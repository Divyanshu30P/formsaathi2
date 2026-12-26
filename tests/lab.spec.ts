import { test, expect, type Page } from "@playwright/test";
const click = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).click();
const scan = async (p: Page) => {
  await click(p, "Scan form");
  await expect(p.locator(".working")).toHaveCount(0, { timeout: 80000 });
  await expect(p.locator(".reviewrow").first()).toBeVisible();
};
const plain = async (p: Page) => {
  await p.route("**/models/ready.json", (r) => r.abort());
  await p.goto("/");
  await expect(p.getByText("Rules only", { exact: true })).toBeVisible();
};
const snippet = async (p: Page, html: string) => {
  await click(p, "Import HTML");
  await p.locator("dialog textarea").fill(html);
  await click(p, "Preview form");
  await expect(p.locator("dialog")).toHaveCount(0);
};
for (const ai of [false, true])
  test(
    "held-out HTML " + (ai ? "local embeddings" : "rules only"),
    async ({ page: p }) => {
      const external: string[] = [],
        requests: string[] = [];
      p.on("request", (r) => {
        if (
          r.url().startsWith("http") &&
          !r.url().startsWith("http://127.0.0.1:4173/")
        )
          external.push(r.url());
        requests.push(r.url());
      });
      p.on("pageerror", (e) => console.log("Page error", e.message));
      p.on("console", (m) => {
        if (m.type() === "error") console.log(m.text().slice(0, 200));
      });
      if (ai) {
        await p.goto("/");
        await expect(p.locator(".ai")).toHaveText("Local AI ready", {
          timeout: 140000,
        });
        await p.screenshot({ path: "test-results/desktop.png" });
        await p.setViewportSize({ width: 390, height: 850 });
        await p.screenshot({ path: "test-results/mobile.png" });
        expect(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await p.setViewportSize({ width: 1440, height: 960 });
      } else await plain(p);
      await click(p, "Try fictional profile");
      await click(p, "Import HTML");
      await click(p, "Try unseen sample");
      await expect(p.locator("dialog")).toHaveCount(0);
      const start = Date.now();
      await scan(p);
      const ms = Date.now() - start;
      const ids = [
        "f98q",
        "q9y",
        "zx5",
        "k14",
        "x1t",
        "vm1",
        "67s",
        "x2",
        "n10",
        "n2",
        "aster",
      ];
      const order = await p
        .locator(".practice input:not([type=checkbox])")
        .evaluateAll((ns) => ns.map((n) => n.getAttribute("data-original")));
      expect(order.slice().sort()).toEqual(ids.slice().sort());
      const inFormOrder = (expected: string[]) =>
        order.map((id) => expected[ids.indexOf(id!)]);
      const expected = inFormOrder([
        "Full name",
        "Date of birth",
        "Email address",
        "Last name",
        "Mobile number",
        "Guardian · Name",
        "Current · City",
        "Permanent · PIN code",
        "Class XII · Institution",
        "Undergraduate · Institution",
        "",
      ]);
      const mapped = await p
        .locator(".reviewrow")
        .evaluateAll((rows) =>
          rows.map(
            (r) => r.querySelector(".previewline span")?.textContent || "",
          ),
        );
      console.log({
        ai,
        ms,
        mapped,
        correct: mapped.filter((x, i) => x && x === expected[i]).length,
        wrong: mapped.filter((x, i) => x && x !== expected[i]).length,
        needsReview: await p.locator(".reviewrow:not(.good)").count(),
        inference: await p.locator(".reviewrow .indicator").allTextContents(),
      });
      expect(mapped).toHaveLength(11);
      expect(mapped.filter((x, i) => x && x !== expected[i])).toEqual([]);
      if (ai) {
        await p
          .locator(".reviewrow")
          .first()
          .getByRole("button", { name: /Review/ })
          .click();
        await expect(p.locator(".reviewrow").first()).toContainText("Cosine");
        console.log(await p.locator(".reviewrow").first().innerText());
        await p
          .locator(".reviewrow")
          .nth(2)
          .getByRole("button", { name: /Review/ })
          .click();
        console.log(await p.locator(".reviewrow").nth(2).innerText());
      }
      await p.getByLabel("High confidence").check();
      await p.getByRole("button", { name: /Fill approved/ }).click();
      await expect(p.getByText("Undo last batch")).toBeVisible();
      const values = await p
        .locator(".practice input:not([type=checkbox])")
        .evaluateAll((ns) => ns.map((n) => (n as HTMLInputElement).value));
      const truth = inFormOrder([
        "Asha Rao",
        "2003-04-09",
        "asha@example.org",
        "Rao",
        "+919000000000",
        "Leela Rao",
        "Pune",
        "570001",
        "Example School",
        "Example Institute",
        "",
      ]);
      console.log({
        verified: values.filter(Boolean).length,
        wrongFills: values.filter((x, i) => x && x !== truth[i]).length,
      });
      expect(values.filter((x, i) => x && x !== truth[i])).toEqual([]);
      expect(values[order.indexOf("aster")]).toBe("");
      expect(values.filter(Boolean).length).toBeGreaterThanOrEqual(7);
      expect(external).toEqual([]);
      if (ai)
        expect(requests.some((s) => s.includes("model_quantized.onnx"))).toBe(
          true,
        );
    },
  );
test("real file conversion, approval, verification, undo, changes and edits", async ({
  page: p,
}) => {
  await plain(p);
  await click(p, "Try fictional profile");
  await scan(p);
  const photo = p.locator(".reviewrow").filter({ hasText: "Passport photo" });
  await expect(photo.locator("img")).toBeVisible();
  await p.getByLabel("Approve Passport photo").check();
  await p.getByLabel("Approve Resume").check();
  await p.getByLabel("High confidence").check();
  await p.getByRole("button", { name: /Fill approved/ }).click();
  await expect(p.locator(".metrics")).toContainText("2 files");
  const details = await p
    .locator(".practice input[type=file]")
    .first()
    .evaluate(async (el) => {
      const f = (el as HTMLInputElement).files![0],
        im = await createImageBitmap(f);
      return [f.type, im.width, im.height, f.size];
    });
  expect(details.slice(0, 3)).toEqual(["image/jpeg", 200, 230]);
  expect(+details[3]).toBeLessThanOrEqual(50000);
  console.log("prepared photo", details);
  await expect(p.locator(".practice input[type=checkbox]")).not.toBeChecked();
  await p.locator(".practice input[type=email]").fill("kept@example.org");
  await click(p, "Show conditional fields");
  await expect(p.locator(".reviewlist")).toContainText("Mother");
  await click(p, "Undo last batch");
  await expect(p.locator(".practice input[type=email]")).toHaveValue(
    "kept@example.org",
  );
  await expect(p.getByPlaceholder("Enter your full name")).toHaveValue("");
  await click(p, "Shuffle fields");
  await click(p, "Change labels");
  await expect(p.locator(".reviewlist")).toContainText("जन्म तिथि");
  await expect(p.locator(".practice input[type=email]")).toHaveValue(
    "kept@example.org",
  );
  await click(p, "Next issue");
  expect(
    await p.evaluate(
      () => document.activeElement?.closest(".practice") !== null,
    ),
  ).toBe(true);
});
test("inert HTML ignores traps, defaults, scripts and protected fields", async ({
  page: p,
}) => {
  const traffic: string[] = [];
  await p.addInitScript(() => {
    const w = window as any;
    w.count = 0;
    w.sent = [];
    document.addEventListener("submit", (e) => {
      e.preventDefault();
      w.count++;
    });
    const orig = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (data) {
      if (data?.labels) w.sent.push(JSON.stringify(data));
      orig.call(this, data, {});
    };
  });
  await p.goto("/");
  await expect(p.locator(".ai")).toHaveText("Local AI ready", {
    timeout: 140000,
  });
  await click(p, "Try fictional profile");
  p.on("request", (r) => traffic.push(r.url()));
  await snippet(
    p,
    '<form action="https://invalid.test"><script>window.count++</script><img src="https://invalid.test" onerror="window.count++"><label hidden>Trap<input></label><input style="display:none"><input type="password"><input type="hidden"><label>First name<input value="privateSentinel77" oninput="window.count++"></label><label>Other word<input></label><label>Unfamiliar reference<input></label><label>OTP<input></label><label><input type=checkbox>I agree</label><button>Submit</button></form>',
  );
  await expect(p.locator(".practice input")).toHaveCount(5);
  await expect(p.locator(".practice input").first()).toHaveValue("");
  await p.locator(".practice input").nth(1).fill("privateSentinel77");
  await scan(p);
  await p.getByLabel("High confidence").check();
  await p.getByRole("button", { name: /Fill approved/ }).click();
  await expect(p.locator(".practice input").first()).toHaveValue("Asha");
  await expect(p.locator(".practice input").nth(1)).toHaveValue(
    "privateSentinel77",
  );
  await expect(p.locator(".practice input").nth(2)).toHaveValue("");
  await expect(p.locator(".practice input").last()).not.toBeChecked();
  expect(
    traffic.filter(
      (s) => s.includes("privateSentinel77") || s.includes("invalid.test"),
    ),
  ).toEqual([]);
  expect(await p.evaluate(() => (window as any).count)).toBe(0);
  expect(await p.evaluate(() => (window as any).sent.length)).toBeGreaterThan(
    0,
  );
  expect(await p.evaluate(() => (window as any).sent.join(""))).not.toMatch(
    /privateSentinel77|Asha|9000000000/,
  );
});
test("encrypted reload, passphrase failure, learning, isolation, backup and deletion", async ({
  page: p,
}) => {
  await plain(p);
  await click(p, "Create private profile");
  const pass = "fictional-key-1922";
  await p.locator("input[name=pass]").fill(pass);
  await p.locator("input[name=confirm]").fill(pass);
  await p.locator("dialog .primary").click();
  await p.locator('input[name="person.fullName"]').fill("Test Sentinel556");
  await p.getByText("Custom facts", { exact: false }).click();
  await click(p, "Add custom");
  await p.getByLabel("Fact label").fill("Night sky");
  await p.getByRole("textbox", { name: "Value", exact: true }).fill("Orion");
  await click(p, "Save profile");
  await expect(p.locator("dialog")).toHaveCount(0);
  const label = "<h2>Music</h2><label>Emblem<input></label>";
  await snippet(p, label);
  await scan(p);
  await click(p, "Review Emblem");
  await p
    .getByLabel("Choose another fact")
    .selectOption({ label: "Night sky" });
  await click(p, "Review Emblem");
  await p.getByLabel("Remember here").check();
  await p.getByLabel("Approve Emblem").check();
  await p.getByRole("button", { name: /Fill approved/ }).click();
  await expect(p.locator(".practice input")).toHaveValue("Orion");
  await expect(p.locator(".complete")).toBeVisible();
  await click(p, "Settings");
  await p.evaluate(() => {
    const create = URL.createObjectURL;
    URL.createObjectURL = (blob) => {
      if (blob instanceof Blob && blob.type === "application/json")
        (window as any).testExport = blob;
      return create(blob);
    };
  });
  const downloading = p.waitForEvent("download");
  await click(p, "Export encrypted backup");
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("formsaathi-encrypted.json");
  const raw: string = await p.evaluate(() => (window as any).testExport.text());
  expect(raw).not.toMatch(/Test Sentinel556|Night sky|Orion|Emblem/);
  await p.reload();
  await click(p, "Try fictional profile");
  await click(p, "Exit demo");
  await click(p, "Unlock vault");
  await p.locator("input[name=pass]").fill("wrong passphrase");
  await p.locator("dialog .primary").click();
  await expect(p.locator("dialog .error")).toBeVisible();
  await p.locator("input[name=pass]").fill(pass);
  await p.locator("dialog .primary").click();
  await expect(p.getByText("Test Sentinel556")).toBeVisible();
  await snippet(p, label + "<h2>Another</h2><label>Emblem<input></label>");
  await scan(p);
  await expect(p.getByText("Remembered mapping", { exact: true })).toHaveCount(
    1,
  );
  await click(p, "Mappings");
  await click(p, "Forget mapping 1");
  await expect(p.getByText("No saved mappings yet")).toBeVisible();
  await click(p, "Close");
  await click(p, "Settings");
  await click(p, "Delete vault");
  await click(p, "Permanently delete vault");
  await expect(p.getByText("Create private profile")).toBeVisible();
  await click(p, "Settings");
  await click(p, "Restore encrypted backup");
  await p.locator("dialog input[type=file]").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(raw),
  });
  await p.locator("input[name=pass]").fill(pass);
  await p.locator("dialog .primary").click();
  await expect(p.getByText("Test Sentinel556")).toBeVisible();
});

test("fixture selection reveals conditional controls and preserves manual values", async ({
  page: p,
}) => {
  await plain(p);
  await click(p, "Try fictional profile");
  await p.getByPlaceholder("Enter your full name").fill("Manual name");
  await scan(p);
  await p.locator(".practice select").last().selectOption("Delhi");
  await expect(p.locator(".reviewlist")).toContainText("Mother");
  await expect(p.getByPlaceholder("Enter your full name")).toHaveValue(
    "Manual name",
  );
  await p
    .getByLabel("Practice form")
    .selectOption({ label: "Exam registration" });
  await scan(p);
  await expect(
    p.getByRole("button", { name: "Review Preferred exam centre" }),
  ).toHaveCount(1);
  await p
    .getByLabel("Practice form")
    .selectOption({ label: "Internship application" });
  await scan(p);
  await expect(p.getByLabel("Approve First name")).toBeVisible();
});
test("respect zero, invalid pattern, blocked fields, and occupancy during approval", async ({
  page: p,
}) => {
  await plain(p);
  await click(p, "Try fictional profile");
  await snippet(
    p,
    '<label>First name<input pattern="[0-9]+"></label><label>Surname<input></label><label>Full name<input></label><label>Account number<input></label><label>Signature<input type="file"></label><label>Upload a document<input type=file></label>',
  );
  await p.locator(".practice input").nth(1).fill("0");
  await scan(p);
  await expect(p.locator(".reviewlist")).toContainText("Pattern mismatch");
  await expect(p.locator(".reviewrow")).toHaveCount(3);
  await p.getByLabel("High confidence").check();
  await p.locator(".practice input").nth(2).fill("Keep this");
  await expect(p.getByRole("button", { name: /Fill approved/ })).toBeDisabled();
  await expect(p.locator(".practice input").nth(1)).toHaveValue("0");
  await expect(p.locator(".practice input").nth(2)).toHaveValue("Keep this");
  await expect(p.locator(".practice input").first()).toHaveValue("");
});
