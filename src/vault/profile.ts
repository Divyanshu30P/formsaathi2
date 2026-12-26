import { z } from "zod";
import { isMatch } from "date-fns";
import { isValidPhoneNumber } from "libphonenumber-js";
export const types = [
  "text",
  "date",
  "email",
  "tel",
  "url",
  "number",
  "checkbox",
] as const;
const fields = z.record(
  z.string().regex(/^[a-zA-Z]\w*$/),
  z.string().max(2000),
);
const section = z.object({
  id: z.uuid(),
  role: z.string().trim().min(1),
  group: z.enum(["Contact", "Address", "Education", "Link", "Custom"]),
  values: fields,
  type: z.enum(types),
});
const document = z.object({
  id: z.uuid(),
  kind: z.string().trim().min(1),
  name: z.string(),
  mime: z.enum(["image/png", "image/jpeg", "application/pdf"]),
});
export const schema = z
  .object({
    version: z.literal(1),
    person: fields,
    rows: z.array(section),
    documents: z.array(document),
    rules: z.array(z.object({ key: z.string(), path: z.string() })),
  })
  .superRefine((p, c) => {
    const err = (path: (string | number)[], message: string) =>
      c.addIssue({ code: "custom", path, message });
    for (const [k, v] of Object.entries(p.person)) {
      if (!v) continue;
      if (
        k === "dob" &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(v) ||
          !isMatch(v, "yyyy-MM-dd") ||
          v > new Date().toISOString().slice(0, 10))
      )
        err(["person", k], "Enter a valid birth date.");
      if (k === "email" && !z.email().safeParse(v).success)
        err(["person", k], "Check email address.");
      if (k === "phone" && !isValidPhoneNumber(v, "IN"))
        err(["person", k], "Check phone number.");
    }
    p.rows.forEach(({ values: v, group, type }, i) => {
      const bad = (k: string, m: string) => err(["rows", i, "values", k], m);
      if (group === "Education") {
        for (const [k, limit] of [
          ["scale", 100],
          ["percentage", 100],
          ["cgpa", Number(v.scale)],
        ] as const)
          if (
            v[k] &&
            (!/^\d+(\.\d+)?$/.test(v[k]) ||
              !(+v[k] <= limit) ||
              (k === "scale" && !+v[k]))
          )
            bad(k, "Check marks and scale.");
        if (
          v.a &&
          (!Number.isFinite(+v.a) || !+v.a || !Number.isFinite(+(v.b || 0)))
        )
          bad("a", "Use a nonzero multiplier and numeric offset.");
      }
      if (v.email && !z.email().safeParse(v.email).success)
        bad("email", "Check email.");
      if (v.phone && !isValidPhoneNumber(v.phone, "IN"))
        bad("phone", "Check phone.");
      if (v.value && type === "date" && !isMatch(v.value, "yyyy-MM-dd"))
        bad("value", "Invalid date.");
      if (v.value && type === "url" && !/^https?:\/\/\S+$/.test(v.value))
        bad("value", "Use a full web address.");
    });
  });
export type Profile = z.infer<typeof schema>;
export type Row = Profile["rows"][number];
export type Session = {
  profile: Profile;
  files: Map<string, File>;
  secret?: { key: CryptoKey; salt: string };
};
export function row(
  group: Row["group"],
  role: string,
  values: Row["values"] = {},
  type: Row["type"] = group === "Link" ? "url" : "text",
): Row {
  return { id: crypto.randomUUID(), role, group, values, type };
}
export function empty(): Profile {
  return {
    version: 1,
    person: {},
    rows: [
      row("Address", "Current"),
      row("Address", "Permanent"),
      row("Contact", "Father"),
      row("Contact", "Mother"),
      row("Contact", "Guardian"),
      row("Education", "Undergraduate", { scale: "10" }),
      ...["LinkedIn", "GitHub", "Portfolio"].map((x) => row("Link", x)),
    ],
    documents: [],
    rules: [],
  };
}
export async function fictional(): Promise<Session> {
  const p = empty();
  p.person = {
    fullName: "Asha Rao",
    firstName: "Asha",
    lastName: "Rao",
    dob: "2003-04-09",
    email: "asha@example.org",
    phone: "+919000000000",
  };
  const [cur, perm, f, m, g, e] = p.rows;
  cur.values = {
    line1: "12 Demo Road",
    city: "Pune",
    state: "Maharashtra",
    postalCode: "411001",
    country: "India",
  };
  perm.values = {
    line1: "6 Sample Lane",
    city: "Mysuru",
    state: "Karnataka",
    postalCode: "570001",
    country: "India",
  };
  f.values.name = "Vijay Rao";
  m.values.name = "Mira Rao";
  g.values.name = "Leela Rao";
  e.values = {
    institution: "Example Institute",
    degree: "BTech",
    branch: "IT",
    year: "2026",
    cgpa: "8.2",
    scale: "10",
  };
  p.rows.push(
    row("Education", "Class XII", {
      institution: "Example School",
      year: "2022",
      percentage: "87.4",
    }),
  );
  const files = new Map<string, File>();
  for (const [kind, name] of [
    ["Resume", "resume.pdf"],
    ["Passport photo", "portrait.png"],
    ["ID card", "mock-id.png"],
  ]) {
    const res = await fetch("/samples/" + name);
    if (!res.ok) throw Error();
    const blob = await res.blob(),
      id = crypto.randomUUID();
    files.set(id, new File([blob], name, { type: blob.type }));
    p.documents.push({
      kind,
      id,
      name,
      mime: z.enum(["image/png", "application/pdf"]).parse(blob.type),
    });
  }
  return { profile: schema.parse(p), files };
}
