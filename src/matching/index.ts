import { norm, type Target } from "../scanner/types";
import { subject, compatible, type Concept } from "./catalog";
import type { Embeddings } from "./ai";
const tokens: Record<string, string> = {
  name: "fullName",
  "given-name": "firstName",
  "family-name": "lastName",
  email: "email",
  tel: "phone",
  "tel-national": "phone",
  "tel-country-code": "dial",
  bday: "dob",
  "bday-day": "day",
  "bday-month": "month",
  "bday-year": "birthYear",
  "address-line1": "line1",
  "address-line2": "line2",
  "address-level2": "city",
  "address-level1": "state",
  "postal-code": "postalCode",
  "country-name": "country",
  country: "country",
};
function overlap(a: string, b: string) {
  // Drop common English function words only for token overlap. Keep raw text for embeddings.
  const words = (text: string) =>
    text
      .split(" ")
      .filter(
        (w) =>
          ![
            "how",
            "would",
            "could",
            "should",
            "please",
            "do",
            "we",
            "i",
            "you",
            "your",
            "the",
            "what",
            "can",
            "is",
            "a",
            "by",
            "of",
            "in",
            "to",
            "for",
            "an",
            "where",
            "on",
            "us",
            "my",
          ].includes(w),
      );
  const A = new Set(words(a)),
    B = new Set(words(b));
  return (
    [...A].filter((w) => B.has(w)).length /
    Math.max(1, new Set([...A, ...B]).size)
  );
}
function fuzzy(a: string, b: string) {
  if (a === b) return 1;
  if (a.length < 4 || b.length < 4 || Math.abs(a.length - b.length) > 3)
    return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j++)
      next.push(
        Math.min(prev[j] + 1, next[j] + 1, prev[j + 1] + Number(a[i] !== b[j])),
      );
    prev = next;
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}
export type Match = Awaited<ReturnType<typeof rank>>[number];
export async function rank(
  ds: Target[],
  cs: Concept[],
  rules: { key: string; path: string }[],
  encode?: Embeddings,
  scope = "practice",
) {
  const work = ds
    .filter((d) => !d.blocked && !d.occupied)
    .map((d) => {
      const role = subject(d, cs),
        label = norm(d.label)
          .replace(/^(please |enter |your |upload )+/, "")
          .replace(/ (required|optional)$/, "");
      const key = JSON.stringify([
        scope,
        norm(d.section),
        role,
        norm(d.label),
        d.type,
        d.repeat,
      ]);
      const allowed = cs.filter((c) => compatible(d, c, role, true));
      const taught = rules.find(
        (r) => r.key === key && allowed.some((c) => c.path === r.path),
      );
      const normal = allowed.filter((c) => compatible(d, c, role));
      const auto = tokens[d.autocomplete.split(" ").at(-1)!];
      const clean = label.replace(
        / (dd mm yyyy|yyyy mm dd|mm dd yyyy|10 digits|out of \d+)$/,
        "",
      );
      const exact = normal.filter(
        (c) =>
          c.aliases.includes(clean) ||
          (norm(d.section).includes("birth") &&
            (
              { day: "day", month: "month", year: "birthYear" } as Record<
                string,
                string
              >
            )[label] === c.key),
      );
      const html = normal.filter((c) => auto === c.key);
      const conflict =
        !!(
          html.length &&
          exact.length &&
          !html.some((c) => exact.includes(c))
        ) ||
        !!(
          taught &&
          role !== "guardian" &&
          exact.length &&
          !exact.some((c) => c.path === taught.path)
        );
      const fixed = taught
        ? allowed.filter((c) => c.path === taught.path)
        : [...new Set([...exact, ...html])];
      return {
        d,
        key,
        role,
        allowed,
        normal,
        conflict,
        taught,
        html,
        fixed,
        label,
        query: [d.label, d.section].filter(Boolean).join(" · "),
      };
    });
  const unknown = work.filter((w) => !w.fixed.length && w.normal.length);
  const pool = [...new Set(unknown.flatMap((w) => w.normal))];
  const vectors =
    unknown.length && encode
      ? await encode(
          unknown.map((w) => w.query),
          pool.map((c) => c.description),
        )
      : [];
  return work.map((w) => {
    const {
      d,
      key,
      role,
      allowed,
      conflict,
      taught,
      html,
      fixed,
      normal,
      label,
    } = w;
    const vector = vectors[unknown.indexOf(w)];
    const candidates = (fixed.length ? fixed : normal)
      .map((c) => {
        if (fixed.length)
          return {
            c,
            score: 1,
            reason: taught
              ? "Remembered mapping"
              : html.includes(c)
                ? "HTML autocomplete"
                : "Exact label",
            similarity: undefined,
          };
        const lexical = Math.max(...c.aliases.map((a) => overlap(label, a)));
        const near = Math.max(...c.aliases.map((a) => fuzzy(label, a)));
        const hint = c.aliases.some((a) =>
          [d.name, d.original, d.placeholder, d.aria].some(
            (s) => norm(s) === a,
          ),
        );
        const cosine = vector?.[pool.indexOf(c)];
        const semantic =
          cosine === undefined
            ? 0
            : 0.7 * Math.min(1, Math.max(0, cosine)) + 0.2 * lexical + 0.1;
        const score = Math.max(
          semantic,
          near * 0.91,
          lexical * 0.93,
          hint ? 0.8 : 0,
        );
        return {
          c,
          score,
          reason:
            score === semantic && vector
              ? "Local AI"
              : score === 0.8 && hint
                ? "Field metadata"
                : "Fuzzy label",
          similarity: cosine,
        };
      })
      .sort((a, b) => b.score - a.score);
    const best = candidates[0],
      margin = (best?.score || 0) - (candidates[1]?.score || 0);
    const high =
      !!best &&
      !conflict &&
      best.reason !== "Fuzzy label" &&
      best.score >= 0.85 &&
      margin >= 0.15 &&
      (!d.repeat || !!taught);
    return {
      d,
      key,
      role,
      allowed,
      candidates,
      best,
      margin,
      high,
      conflict,
      choice: best?.score >= 0.6 && !conflict ? best.c : undefined,
    };
  });
}
