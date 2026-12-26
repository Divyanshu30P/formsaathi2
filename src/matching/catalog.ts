import { norm, type Target } from "../scanner/types";
import type { Profile } from "../vault/profile";
export const vocabulary: Record<string, string> = {
  fullName:
    "Full name|Applicant name|Name|Your name|Name of applicant|Student name|पूरा नाम|नाम|आवेदक का नाम",
  firstName: "First name|Given name|Forename|पहला नाम",
  lastName: "Last name|Surname|Family name|उपनाम",
  email: "Email address|Email|E mail|E mail address|Electronic mail|ईमेल",
  phone:
    "Mobile number|Phone|Telephone|Contact number|Phone number|Mobile|मोबाइल नंबर|मोबाइल",
  dob: "Date of birth|DOB|Birth date|Birthday|जन्म तिथि|जन्मतिथि|जन्म दिनांक",
  day: "Birth day|Day of birth|जन्म का दिन",
  month: "Birth month|Month of birth|जन्म माह",
  birthYear: "Birth year|Year of birth|जन्म वर्ष",
  dial: "Country calling code|Dial code|Country code|देश कोड",
  name: "Name|Full name|नाम",
  line1: "Street address|Address line 1|Address|Residential address|पता",
  line2: "Address line 2|Locality|इलाका",
  city: "City|Town|Town or city|शहर|नगर",
  state: "State|State or UT|Province|राज्य",
  postalCode: "PIN code|Pincode|Postal code|ZIP code|ZIP|पिन कोड",
  country: "Country|देश",
  degree: "Degree|Programme|Course|Qualification|डिग्री",
  branch: "Branch|Major|Specialization|Field of study|शाखा",
  year: "Year of passing|Graduation year|Passing year|Completion year|उत्तीर्ण वर्ष",
  institution:
    "Institution|College name|Institute name|School name|University|School|College|Institution name|संस्थान",
  cgpa: "CGPA|Cumulative grade point average|Grade point average|GPA|सीजीपीए",
  percentage:
    "Percentage|Marks %|Aggregate marks %|Percentage of marks|Overall percentage|अंक प्रतिशत|प्रतिशत",
  resume: "Resume|CV|Curriculum vitae|Upload resume|Résumé|बायोडाटा",
  photo:
    "Passport photo|Photo|Photograph|Passport size photo|Profile photograph|Upload photograph|Portrait|फोटो",
  identity: "ID card|Identity document|ID proof|Identity proof|पहचान पत्र",
};
const roles: Record<string, string[]> = {
  father: ["father", "पिता"],
  mother: ["mother", "माता"],
  guardian: ["guardian", "अभिभावक"],
  permanent: ["permanent", "स्थायी"],
  current: ["current", "present", "वर्तमान"],
  undergraduate: ["undergraduate", "degree", "btech", "graduation", "स्नातक"],
  "class xii": ["class 12", "class xii", "12th", "higher secondary", "12वीं"],
  "class x": ["10th", "class x", "class 10", "10वीं"],
  "emergency contact": ["emergency", "आपातकालीन"],
  parent: ["parent"],
};
export type Concept = {
  path: string;
  key: string;
  role: string;
  group: string;
  label: string;
  aliases: string[];
  type: string;
  scale: string;
  description: string;
};
export function catalog(p: Profile) {
  const out: Concept[] = [];
  function add(
    path: string,
    key: string,
    group: string,
    role = "",
    type = "text",
    scale = "",
  ) {
    const names = (
      Object.hasOwn(vocabulary, key) ? vocabulary[key] : key
    ).split("|");
    const subject = norm(role);
    const prefix =
      group === "Contact" || group === "Address" || group === "Education";
    const label = prefix ? role + " · " + names[0] : names[0];
    const aliases = names.flatMap((n) => [
      norm(n),
      ...(prefix
        ? (roles[subject] || [subject]).flatMap((r) => [
            norm(r + " " + n),
            norm(r + " s " + n),
            norm(n + " of " + r),
          ])
        : []),
    ]);
    out.push({
      path,
      key,
      group,
      role: subject,
      label,
      aliases,
      type,
      scale,
      description: [prefix ? role : "", names[0], names[1]]
        .filter(Boolean)
        .join(" "),
    });
  }
  for (const k of [
    "fullName",
    "firstName",
    "lastName",
    "email",
    "phone",
    "dob",
    "day",
    "month",
    "birthYear",
    "dial",
  ])
    add(
      "person." + k,
      k,
      "Person",
      "",
      k === "dob"
        ? "date"
        : k === "phone"
          ? "tel"
          : k === "email"
            ? "email"
            : "text",
    );
  for (const r of p.rows) {
    const keys =
      r.group === "Address"
        ? ["line1", "line2", "city", "state", "postalCode", "country"]
        : r.group === "Education"
          ? ["institution", "degree", "branch", "year", "cgpa", "percentage"]
          : r.group === "Contact"
            ? ["name", "email", "phone"]
            : ["value"];
    for (const k of keys)
      add(
        r.id + "." + k,
        k === "value" ? r.role : k,
        r.group,
        r.role,
        k === "phone" ? "tel" : k === "email" ? "email" : r.type,
        r.group === "Education" ? r.values.scale : "",
      );
  }
  for (const d of p.documents) {
    const k = Object.keys(vocabulary).find(
      (k) =>
        ["resume", "photo", "identity"].includes(k) &&
        vocabulary[k].split("|").map(norm).includes(norm(d.kind)),
    );
    add(d.id, k || d.kind, "Document", "", "file");
  }
  return out;
}
export function subject(d: Target, cs: Concept[]) {
  const lookup = { ...roles };
  for (const c of cs)
    if (
      c.role &&
      ["Address", "Contact", "Education"].includes(c.group) &&
      !lookup[c.role]
    )
      lookup[c.role] = [c.role];
  for (const s of [
    d.label + " " + d.aria,
    d.section + " " + d.legend + " " + d.heading,
    d.name,
  ]) {
    const x = " " + norm(s) + " ";
    const result = Object.keys(lookup).find((k) =>
      lookup[k].some((r) => x.includes(" " + r + " ")),
    );
    if (result) return result;
  }
  return "";
}
export function compatible(
  d: Target,
  c: Concept,
  role: string,
  manual = false,
) {
  if (d.blocked) return false;
  if (d.type === "file") {
    if (c.type !== "file") return false;
    const text = norm(d.label + " " + d.hint);
    const kinds = ["resume", "photo", "identity"].filter((k) =>
      vocabulary[k]
        .split("|")
        .some((a) => (" " + text + " ").includes(" " + norm(a) + " ")),
    );
    if (kinds.length > 1) return false;
    const kind = kinds[0];
    if (c.key === "identity" && kind !== "identity") return false;
    return kind
      ? c.key === kind
      : !["resume", "photo", "identity"].includes(c.key) &&
          c.aliases.includes(norm(d.label));
  }
  if (c.type === "file") return false;
  if (
    ["email", "tel", "url", "date", "checkbox"].includes(d.type) &&
    d.type !== c.type &&
    !(d.type === "tel" && c.key === "dial")
  )
    return false;
  if (
    d.type === "number" &&
    ![
      "cgpa",
      "year",
      "day",
      "month",
      "birthYear",
      "postalCode",
      "percentage",
      "phone",
      "dial",
    ].includes(c.key) &&
    c.type !== "number"
  )
    return false;
  const scale = (d.label + " " + d.hint).match(
    /(?:out of|\/|scale(?: of)?)\s*(\d+)/i,
  )?.[1];
  if (c.key === "cgpa" && scale && c.scale !== scale) return false;
  if (
    role &&
    c.role !== role &&
    !(manual && role === "guardian" && c.group === "Contact")
  )
    return false;
  if (!role && c.group === "Contact") return false;
  if (
    !manual &&
    ["day", "month", "birthYear"].includes(c.key) &&
    !/(birth|dob|जन्म)/.test(norm(d.label + " " + d.section))
  )
    return false;
  return true;
}
