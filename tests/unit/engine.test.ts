import { describe, it, expect } from "vitest";
import { catalog } from "../../src/matching/catalog";
import { empty, row } from "../../src/vault/profile";
import { rank } from "../../src/matching";
import { spec, block, type Target } from "../../src/scanner/types";
import { convert } from "../../src/transforms";
import { constraints, prepare } from "../../src/documents";
function field(label: string, over: Partial<Target> = {}): Target {
  const d = spec.parse({ label, section: "Applicant", type: "text", ...over });
  return { ...d, blocked: block(d), id: crypto.randomUUID(), occupied: false };
}
const p = empty();
p.person = {
  fullName: "Asha Rao",
  dob: "2000-02-29",
  phone: "+919000000000",
  email: "sentinel283@example.org",
};
p.rows.push(row("Education", "Class XII"));
const cs = catalog(p);
const answer = (key: string, d: Partial<Target> = {}, profile = p) =>
  convert(field(key, d), cs.find((c) => c.key === key)!, profile);
describe("matching boundaries", () => {
  it("scopes Hindi, family, addresses and school rows after reorder", async () => {
    const cases = [
      ["जन्म तिथि", "Applicant", "dob", ""],
      ["Name", "Guardian", "name", "guardian"],
      ["Name", "Applicant", "fullName", ""],
      ["City", "Permanent address", "city", "permanent"],
      ["City", "Current address", "city", "current"],
      ["Institution", "Class XII", "institution", "class xii"],
      ["Institution", "Undergraduate", "institution", "undergraduate"],
    ].reverse();
    const matches = await rank(
      cases.map(([l, s]) => field(l, { section: s })),
      cs,
      [],
    );
    expect(matches.map((m) => [m.choice?.key, m.choice?.role])).toEqual(
      cases.map((c) => c.slice(2)),
    );
  });
  it("honours confirmed scope, missing paths and conflicts", async () => {
    const d = field("Favourite constellation"),
      e = field(d.label, { section: "Other" });
    const one = (await rank([d], cs, []))[0];
    expect(one.choice).toBeUndefined();
    const rules = [{ key: one.key, path: "person.firstName" }];
    expect((await rank([d, e], cs, rules)).map((m) => m.choice?.key)).toEqual([
      "firstName",
      undefined,
    ]);
    expect(
      (
        await rank(
          [d],
          cs.filter((c) => c.key !== "firstName"),
          rules,
        )
      )[0].choice,
    ).toBeUndefined();
    expect(
      (
        await rank(
          [field("First name", { autocomplete: "family-name" })],
          cs,
          [],
        )
      )[0].conflict,
    ).toBe(true);
  });
  it("does not expose profile values or known labels to embeddings", async () => {
    let sent = "";
    await rank(
      [field("DOB"), field("How may we contact you?")],
      cs,
      [],
      async (...args) => {
        sent = JSON.stringify(args);
        return [];
      },
    );
    expect(sent).toContain("How may");
    expect(sent).not.toContain("sentinel283");
    expect(sent).not.toContain("DOB ·");
  });
  it("blocks sensitive inputs and ambiguous identity files", async () => {
    for (const l of [
      "OTP",
      "Verification code",
      "I agree",
      "Consent",
      "Signature",
      "Password",
      "Security answer",
      "Credit card",
      "Gender",
      "Captcha",
      "Bank account",
    ])
      expect(field(l).blocked).toBeTruthy();
    const docs = catalog({
      ...p,
      documents: [
        {
          kind: "ID card",
          name: "a.png",
          id: crypto.randomUUID(),
          mime: "image/png",
        },
      ],
    });
    expect(
      (await rank([field("File", { type: "file" })], docs, []))[0].allowed,
    ).toHaveLength(0);
  });
});
describe("transforms", () => {
  it("parses real leap dates with masks and components", () => {
    expect(answer("dob", { placeholder: "DD/MM/YYYY" }).value).toBe(
      "29/02/2000",
    );
    expect(answer("month").value).toBe("02");
    expect(answer("dob", { type: "date" }).value).toBe("2000-02-29");
    expect(
      answer("dob", { type: "date" }, { ...p, person: { dob: "2001-02-29" } })
        .warning,
    ).toBeTruthy();
    expect(answer("dob").warning).toBeTruthy();
  });
  it("does not invent surnames or silently truncate", () => {
    expect(answer("lastName").value).toBe("Rao");
    expect(
      answer("lastName", {}, { ...p, person: { fullName: "Asha" } }).warning,
    ).toBeTruthy();
    expect(
      answer("lastName", {}, { ...p, person: { fullName: "Asha Devi Rao" } })
        .warning,
    ).toBeTruthy();
    expect(answer("fullName", { maxlength: "2" }).warning).toBeTruthy();
  });
  it("respects phone prefixes and lengths", () => {
    expect(answer("phone", { maxlength: "10" }).value).toBe("9000000000");
    expect(answer("phone", { maxlength: "12" }).value).toBe("919000000000");
    expect(answer("phone").value).toBe("+919000000000");
  });
  it("requires approved conversion and inverse, retains zero", () => {
    const copy = structuredClone(p),
      v = copy.rows.find((r) => r.group === "Education")!.values;
    v.cgpa = "8.2";
    expect(answer("percentage", {}, copy).warning).toBeTruthy();
    Object.assign(v, { a: "9.5", b: "1.05", approved: "yes" });
    expect(answer("percentage", {}, copy).value).toBe("78.95");
    v.percentage = "78.95";
    v.cgpa = "";
    expect(answer("cgpa", {}, copy).warning).toBeTruthy();
    v.inverse = "yes";
    expect(answer("cgpa", {}, copy).value).toBe("8.2");
    v.percentage = "0";
    expect(answer("percentage", {}, copy).value).toBe("0");
  });
});
describe("files", () => {
  it("distinguishes inclusive caps, ranges and binary units", () => {
    expect(
      constraints(field("JPG only, max 50 KB · 200 × 230 px")),
    ).toMatchObject({ max: 50000, w: 200, h: 230, allowed: ["image/jpeg"] });
    expect(constraints(field("20–50 KiB"))).toMatchObject({
      min: 20480,
      max: 51200,
    });
    expect(() =>
      constraints(field("JPG only", { accept: "application/pdf" })),
    ).toThrow();
  });
  it("checks bytes at strict PDF boundary", async () => {
    const pdf = (n: number) =>
      new File(["%PDF-", new Uint8Array(n - 10), "%%EOF"], "test.pdf", {
        type: "application/pdf",
      });
    const d = field("PDF under 2 MB", { type: "file" });
    const good = pdf(1999999);
    expect(await prepare(good, d)).toBe(good);
    for (const n of [2000000, 2000001])
      await expect(prepare(pdf(n), d)).rejects.toThrow();
  });
});
