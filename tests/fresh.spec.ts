import { test, expect } from "@playwright/test";

// Authored separately after scoring and threshold work ended. No edits to the catalog from this fixture.
const fixture = [
  ["q7m", "Name as printed in your records", "Full name", "Asha Rao"],
  ["r43", "Given name", "First name", "Asha"],
  ["ab8", "Birth date", "Date of birth", "2003-04-09", "date"],
  [
    "fl9",
    "Personal e-mail address",
    "Email address",
    "asha@example.org",
    "email",
  ],
  ["j11", "Telephone", "Mobile number", "+919000000000", "tel"],
  ["k27", "Family name", "Last name", "Rao"],
  ["t90", "Preferred shift", "", ""],
  ["c14", "अभिभावक नाम", "Guardian · Name", "Leela Rao"],
];
for (const mode of ["rules", "embeddings"])
  test("fresh upload " + mode, async ({ page, baseURL }) => {
    const blocked: string[] = [];
    await page.route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (u.origin !== baseURL) {
        blocked.push(u.host);
        return r.abort();
      }
      if (mode === "rules" && u.pathname === "/models/ready.json")
        return r.abort();
      return r.continue();
    });
    await page.goto("/");
    await expect(page.locator(".ai")).toHaveText(
      mode === "rules" ? "Rules only" : "Local AI ready",
      { timeout: 140000 },
    );
    await page.getByText("Try fictional profile").click();
    await page.getByText("Import HTML", { exact: true }).click();
    const html =
      "<h2>Candidate</h2>" +
      fixture
        .map(
          ([id, label, , , type]) =>
            '<label for="' +
            id +
            '">' +
            label +
            '</label><input id="' +
            id +
            '" type="' +
            (type || "text") +
            '">',
        )
        .join("");
    await page
      .locator("dialog input[type=file]")
      .setInputFiles({
        name: "fresh.html",
        mimeType: "text/html",
        buffer: Buffer.from(html),
      });
    await expect(page.locator(".practice input")).toHaveCount(fixture.length);
    const start = Date.now();
    await page.getByText("Scan form", { exact: true }).click();
    const rows = page.locator(".reviewrow");
    await expect(rows).toHaveCount(fixture.length, { timeout: 60000 });
    const latency = Date.now() - start;
    const candidates = await rows.evaluateAll((rs) =>
      rs.map((r) => [
        r.querySelector(".target")!.lastChild!.textContent,
        r.querySelector(".previewline span")?.textContent || "",
        r.querySelector(".indicator")?.textContent,
      ]),
    );
    let correct = 0,
      wrong = 0;
    for (const [text, name] of candidates) {
      const expected = fixture.find((t) => t[1] === text)!;
      expect(expected).toBeTruthy();
      if (name && name === expected[2]) correct++;
      else if (name) wrong++;
    }
    const review = await page.locator(".reviewrow:not(.good)").count();
    await page.getByLabel("High confidence").check();
    await page.getByRole("button", { name: /Fill approved/ }).click();
    await expect(page.getByText("Undo last batch")).toBeVisible();
    const outputs = await page
      .locator(".practice input")
      .evaluateAll((ns) =>
        ns.map((n) => [
          n.getAttribute("data-original"),
          (n as HTMLInputElement).value,
        ]),
      );
    const fills = outputs.filter(([, v]) => !!v);
    const wrongFills = fills.filter(
      ([id, v]) => fixture.find((x) => x[0] === id)?.[3] !== v,
    ).length;
    console.log(
      JSON.stringify({
        mode,
        latency,
        correct,
        wrong,
        review,
        fills: fills.length,
        wrongFills,
        candidates,
      }),
    );
    expect(blocked).toEqual([]);
    expect(wrongFills).toBe(0);
    expect(fills.length).toBeGreaterThan(3);
  });
