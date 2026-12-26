import { spec, type Spec } from "../scanner/types";
export type Item = Spec & { uid: string; alt?: string; conditional?: boolean };
function section(
  section: string,
  items: [string, string, string?, Partial<Spec>?, boolean?][],
) {
  return items.map(
    ([label, alt, type = "text", options = {}, conditional]) => ({
      ...spec.parse({ label, type, section, ...options }),
      uid: crypto.randomUUID(),
      alt,
      conditional,
    }),
  );
}
const required = { required: true };
const first = section("Applicant details", [
  [
    "Full name",
    "Name of applicant",
    "text",
    { ...required, placeholder: "Enter your full name", autocomplete: "name" },
  ],
  ["Date of birth", "जन्म तिथि", "date", required],
  [
    "Email address",
    "Electronic mail",
    "email",
    { ...required, placeholder: "you@example.com" },
  ],
  [
    "Mobile number",
    "Contact number",
    "tel",
    {
      ...required,
      placeholder: "10-digit number",
      maxlength: "10",
      minlength: "10",
      pattern: "[0-9]{10}",
    },
  ],
  [
    "Guardian name",
    "अभिभावक नाम",
    "text",
    { placeholder: "Enter guardian’s name" },
  ],
  ["Father’s name", "पिता नाम", "text", { placeholder: "Enter father’s name" }],
  ["Mother’s name", "माता नाम", "text", {}, true],
]);
const address = (sectionName: string) =>
  section(sectionName, [
    [
      "Street address",
      "Address line 1",
      "text",
      { placeholder: "House number and street" },
    ],
    [
      "City",
      "Town or city",
      "text",
      { ...required, placeholder: "Enter city" },
    ],
    [
      "State",
      "State or UT",
      "select",
      {
        options: [
          "Karnataka",
          "Maharashtra",
          "Delhi",
          "Kerala",
          "Tamil Nadu",
        ].map((label) => ({ label, value: label })),
        ...required,
      },
    ],
    [
      "PIN code",
      "Postal code",
      "text",
      { placeholder: "6-digit PIN code", pattern: "[0-9]{6}" },
    ],
  ]);
const school = section("Class XII", [
  ["Institution", "School name"],
  ["Year of passing", "Passing year"],
  [
    "Aggregate marks (%)",
    "Percentage",
    "number",
    { min: "0", max: "100", step: "0.01" },
  ],
]);
const degree = section("Undergraduate", [
  ["Institution", "College name", "text", required],
  ["Branch", "Specialization"],
  [
    "CGPA",
    "Cumulative grade point average",
    "number",
    { step: "0.01", min: "0", max: "10", hint: "Out of 10" },
  ],
  [
    "Percentage",
    "Overall percentage",
    "number",
    { step: "0.01", min: "0", max: "100" },
  ],
]);
const docs = section("Documents", [
  [
    "Passport photo",
    "Profile photograph",
    "file",
    { accept: ".jpg,image/jpeg", hint: "JPG only, max 50 KB · 200 × 230 px" },
  ],
  ["Resume", "CV", "file", { accept: ".pdf", hint: "PDF under 2 MB" }],
  ["ID proof", "Identity document", "file", { accept: ".png,.jpg,.pdf" }],
]);
const end = section("Declaration", [
  [
    "I confirm that these details are accurate",
    "I agree to the declaration",
    "checkbox",
  ],
]);
export const fixtures: Record<string, Item[]> = {
  "Scholarship application": [
    ...first,
    ...address("Current address"),
    ...degree,
    ...docs.slice(0, 2),
    ...end,
  ],
  "Internship application": [
    ...section("Applicant", [
      ["First name", "Given name", "text", required],
      ["Last name", "Surname"],
      ["Email", "Email address", "email"],
      ["Phone", "Telephone", "tel"],
      ["Portfolio", "Personal website", "url"],
      ["Preferred work location", "Desired workplace", "text", {}, true],
    ]),
    ...degree,
    ...docs.slice(1, 2),
    ...end,
  ],
  "Exam registration": [
    ...section("Applicant", [
      ["Full name", "Applicant name"],
      ["DOB", "जन्म तिथि", "text", { placeholder: "DD/MM/YYYY" }],
      ["Email", "Email address", "email"],
      ["Phone", "Mobile", "tel"],
      [
        "Preferred exam centre",
        "Test location",
        "radio",
        {
          options: ["Pune", "Mumbai", "Delhi"].map((label) => ({
            value: label,
            label,
          })),
        },
      ],
    ]),
    ...section("Guardian", [
      ["Name", "Full name"],
      ["Phone", "Contact number", "tel", {}, true],
    ]),
    ...address("Permanent address"),
    ...school,
    ...degree,
    ...docs.filter((_, i) => i !== 1),
    ...end,
  ],
};
