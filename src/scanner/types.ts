import { z } from "zod";
export const clean = (s?: string | null) =>
  s
    ?.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240) || "";
export const norm = (s: string) =>
  clean(s.normalize("NFKC").replace(/([a-z])([A-Z])/g, "$1 $2"))
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\d%+]+/gu, " ")
    .trim();
export const attrs = [
  "name",
  "placeholder",
  "autocomplete",
  "pattern",
  "min",
  "max",
  "step",
  "minlength",
  "maxlength",
  "accept",
] as const;
const t = z.string().max(240);
export const spec = z.object({
  label: t,
  section: t,
  type: t,
  hint: t.default(""),
  original: t.default(""),
  name: t.default(""),
  placeholder: t.default(""),
  autocomplete: t.default(""),
  pattern: t.default(""),
  min: t.default(""),
  max: t.default(""),
  step: t.default(""),
  minlength: t.default(""),
  maxlength: t.default(""),
  accept: t.default(""),
  multiple: z.boolean().default(false),
  required: z.boolean().default(false),
  options: z
    .array(z.object({ label: t, value: t }))
    .max(500)
    .default([]),
  aria: t.default(""),
  legend: t.default(""),
  heading: t.default(""),
  repeat: t.default(""),
  unsupported: t.default(""),
});
export type Spec = z.infer<typeof spec>;
export type Target = Spec & { id: string; occupied: boolean; blocked: string };
export const supported = [
  "text",
  "search",
  "email",
  "tel",
  "number",
  "date",
  "url",
  "file",
  "select",
  "textarea",
  "radio",
  "checkbox",
];
export function block(d: Spec) {
  const s = norm(
    [
      d.label,
      d.name,
      d.original,
      d.aria,
      d.section,
      d.hint,
      d.autocomplete,
      d.placeholder,
      d.legend,
      d.heading,
    ]
      .join(" ")
      .slice(0, 2000)
      .replace(/\s+/g, " "),
  );
  const unsafe =
    /password|passcode|authentication|one time|access code|security key|auth code|debit card|routing number|cc csc|cc expiry|creditcard|account number|sign here|signatory|redact|agree|acknowledge|i accept|i understand|i authorize|authorise|terms of|biometric|voter id|passport number|political|ethnicity|blood group|community|sexual orientation|pin number|national id|ओटीपी|बैंक|पासकोड|भुगतान|घोषणा|दिव्यांग|स्वीकृति|one time|captcha|security (question|answer|code|pin)|secret|verification code|otp|credit card|bank|debit|payment|card number|cvv|cc number|cc exp|cc name|consent|declar|signature|accept terms|agree|i certify|i confirm|terms and conditions|authorization|पात्रता|सहमति|पासवर्ड|हस्ताक्षर|धर्म|जाति|लिंग|आधार|caste|religion|gender|disabilit|marital|ethnic|nationality|aadhaar|aadhar|pan number|social security|sexual|racial|medical|income|\b(sex|pin|race|category|ifsc|upi|ssn)\b(?! code|code| postal)/;
  if (
    d.type === "checkbox" &&
    /privacy|conditions|policy|submit|subscribe|permission/.test(s)
  )
    return "Protected checkbox · manual only";
  if (
    s.split(" ").includes("password") ||
    unsafe.test(s) ||
    [
      d.aria,
      d.label,
      d.name,
      d.original,
      d.autocomplete,
      d.section,
      d.hint,
      d.heading,
      d.legend,
      d.placeholder,
    ].some((x) => unsafe.test(norm(x)))
  )
    return "Protected field · manual only";
  if (
    !supported.includes(d.type) ||
    d.unsupported ||
    (d.type === "checkbox" && !d.label)
  )
    return d.unsupported || "Unsupported · manual only";
  return "";
}
export function signature(d: Target) {
  return JSON.stringify({ ...d, occupied: undefined });
}
