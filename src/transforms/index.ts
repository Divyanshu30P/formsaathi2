import { parsePhoneNumberFromString } from "libphonenumber-js";
import { format, isMatch, parse } from "date-fns";
import Decimal from "decimal.js";
import type { Profile } from "../vault/profile";
import type { Concept } from "../matching/catalog";
import { norm, type Target } from "../scanner/types";
export type Answer = { value: string; conversion?: string; warning?: string };
const warn = (warning: string): Answer => ({ value: "", warning });
const regions: Record<string, string> = {
  MH: "Maharashtra",
  KA: "Karnataka",
  DL: "Delhi",
  TN: "Tamil Nadu",
  AP: "Andhra Pradesh",
  TS: "Telangana",
  UP: "Uttar Pradesh",
  WB: "West Bengal",
  GJ: "Gujarat",
  KL: "Kerala",
  RJ: "Rajasthan",
  IN: "India",
};
export function convert(
  d: Target,
  c: Concept,
  p: Profile,
  separate = false,
): Answer {
  const [id, key] = c.path.split(".");
  const v =
    id === "person" ? p.person : p.rows.find((r) => r.id === id)?.values || {};
  let value = v[key]?.trim() || "",
    conversion = "";
  const help = [d.placeholder, d.hint, d.label].join(" ");
  if (key === "fullName" && !value) {
    value = [v.firstName, v.lastName].filter(Boolean).join(" ");
    conversion = "Joined name parts";
  }
  if (["firstName", "lastName"].includes(key) && !value && v.fullName) {
    const parts = v.fullName.trim().split(/\s+/);
    if (parts.length !== 2 || v.fullName.includes(","))
      return warn("Confirm the name parts in your profile.");
    value = parts[key === "firstName" ? 0 : 1];
    conversion = "Suggested split · confirm name order";
  }
  if (["day", "month", "birthYear", "dob"].includes(key) || c.type === "date") {
    const date = key === "value" ? v.value : v.dob;
    if (!date || !isMatch(date, "yyyy-MM-dd"))
      return warn("Missing or invalid calendar date.");
    const parsed = parse(date, "yyyy-MM-dd", new Date());
    let mask =
      ({ day: "dd", month: "MM", birthYear: "yyyy" } as Record<string, string>)[
        key
      ] || "yyyy-MM-dd";
    if (mask === "yyyy-MM-dd" && d.type !== "date") {
      const m = help
        .toUpperCase()
        .match(
          /(?:DD[./-]MM[./-]YYYY|MM[./-]DD[./-]YYYY|YYYY[./-]MM[./-]DD)/,
        )?.[0];
      if (!m) return warn("Confirm the required date format manually.");
      mask = m.replace("DD", "dd").replace("YYYY", "yyyy");
    }
    value = format(parsed, mask);
    if (mask !== "yyyy-MM-dd") conversion = "Date format · " + mask;
  }
  if (key === "phone" || key === "dial") {
    const phone = parsePhoneNumberFromString(
      (v.phone || "").replace(/^91(?=\d{10}$)/, "+91"),
      "IN",
    );
    if (!phone?.isValid()) return warn("Missing or invalid phone number.");
    value =
      key === "dial"
        ? "+" + phone.countryCallingCode
        : separate ||
            d.maxlength === "10" ||
            d.autocomplete === "tel-national" ||
            /10[ -]?digits?|national|without country/i.test(help)
          ? phone.nationalNumber
          : d.maxlength === "12" ||
              /without (?:the )?\+|91\d{10}|91x{10}/i.test(help)
            ? phone.number.slice(1)
            : phone.number;
    if (value !== v.phone)
      conversion =
        key === "dial"
          ? "Calling code"
          : value === phone.nationalNumber
            ? "National number"
            : "International number";
  }
  if (["percentage", "cgpa"].includes(key)) {
    const inverse = key === "cgpa";
    if (!value) {
      const src = inverse ? v.percentage : v.cgpa;
      if (
        !src ||
        !v.a ||
        v.approved !== "yes" ||
        (inverse && v.inverse !== "yes")
      )
        return warn(
          "Add official marks or approve your institution’s conversion in Education.",
        );
      try {
        const a = new Decimal(v.a),
          b = new Decimal(v.b || "0");
        if (a.isZero() || !a.isFinite()) throw Error();
        const n = inverse
          ? new Decimal(src).minus(b).div(a)
          : a.mul(src).plus(b);
        value = n.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toString();
        conversion =
          (inverse
            ? "(" + src + " − " + b + ") ÷ " + a
            : a + " × " + src + " + " + b) + " · rounded to 2 decimals";
      } catch {
        return warn("Check your conversion rule.");
      }
    }
    if (
      !Number.isFinite(+value) ||
      +value < 0 ||
      !(+value <= (inverse ? Number(v.scale) : 100))
    )
      return warn("Marks outside the permitted scale.");
  }
  if (!value) return warn("Missing profile value.");
  if (d.type === "select" || d.type === "radio") {
    const equivalents = [value];
    if (["state", "country"].includes(key))
      for (const [k, v] of Object.entries(regions))
        if ([norm(k), norm(v)].includes(norm(value))) equivalents.push(k, v);
    if (["day", "month", "dial"].includes(key))
      equivalents.push(String(Number(value)));
    if (key === "month")
      equivalents.push(format(new Date(2000, +value - 1, 1), "MMMM"));
    const opts = d.options.filter(
      (o) =>
        o.value &&
        equivalents.some(
          (v) => norm(o.label) === norm(v) || norm(o.value) === norm(v),
        ),
    );
    if (opts.length !== 1) return warn("No unique option matches this value.");
    value = opts[0].value;
  }
  if (d.type === "checkbox" && value !== "true")
    return warn("Leave this checkbox for manual review.");
  if (
    (d.maxlength && value.length > +d.maxlength) ||
    (d.minlength && value.length < +d.minlength)
  )
    return warn("Length does not fit. No truncation applied.");
  if (
    ["number", "date", "email", "url"].includes(d.type) &&
    typeof document !== "undefined"
  ) {
    const test = document.createElement("input");
    test.type = d.type;
    for (const k of ["min", "max", "step"] as const) if (d[k]) test[k] = d[k];
    test.value = value;
    if (test.value !== value || !test.validity.valid)
      return warn("Check the type, range or step.");
  }
  return { value, conversion };
}
