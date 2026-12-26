import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import { attrs, clean, spec, type Spec, supported } from "./types";
type N = DefaultTreeAdapterMap["element"];
function attr(n: N, k: string) {
  return clean(n?.attrs?.find((x) => x.name === k)?.value);
}
function has(n: N, k: string) {
  return !!n?.attrs?.some((x) => x.name === k);
}
const skip = (n: N) =>
  [
    "script",
    "style",
    "svg",
    "template",
    "noscript",
    "object",
    "link",
    "meta",
    "iframe",
    "embed",
    "audio",
    "video",
    "button",
  ].includes(n.tagName) ||
  ["hidden", "inert", "disabled", "readonly"].some((k) => has(n, k)) ||
  attr(n, "aria-hidden") === "true" ||
  /display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\D|$)/i.test(
    attr(n, "style"),
  );
const children = (n: N) => (n.childNodes || []) as N[];
const parent = (n: N) => n.parentNode as N;
function closest(n: N, tag: string): N {
  while (n && n.tagName !== tag) n = parent(n);
  return n;
}
function read(n: N): string {
  return !n || skip(n) || ["input", "select", "textarea"].includes(n.tagName)
    ? ""
    : clean(
        n.nodeName === "#text"
          ? (n as unknown as { value: string }).value
          : children(n).map(read).join(" "),
      );
}
function extract(html: string) {
  if (new Blob([html]).size > 524288) throw Error();
  const list: N[] = [],
    byId = new Map<string, N>();
  function walk(n: N, depth = 0) {
    if (depth > 48 || list.length > 8000) throw Error();
    if (skip(n)) return;
    list.push(n);
    if (attr(n, "id")) byId.set(attr(n, "id"), n);
    children(n).forEach((x) => walk(x, depth + 1));
  }
  walk(parseFragment(html) as unknown as N);
  let heading = "";
  const out: Spec[] = [],
    groups = new Map<string, Spec>();
  for (const n of list) {
    const tag = n.tagName;
    if (/^h[1-6]$/.test(tag)) heading = read(n);
    if (!["input", "select", "textarea"].includes(tag)) continue;
    const type =
      tag === "input" ? attr(n, "type").toLowerCase() || "text" : tag;
    if (
      ["hidden", "submit", "button", "reset", "password", "image"].includes(
        type,
      )
    )
      continue;
    const original = attr(n, "id"),
      name = attr(n, "name");
    const ref = (k: string) =>
      clean(
        attr(n, k)
          .split(/\s+/)
          .map((id) => read(byId.get(id)!))
          .join(" "),
      );
    const wrapper = closest(n, "label");
    const sib = children(parent(wrapper || n)).filter(
      (x) => x.tagName && !skip(x),
    );
    const idx = sib.indexOf(wrapper || n);
    const near = sib[idx + 1];
    const aria = clean(
      [attr(n, "aria-label"), ref("aria-labelledby")].join(" "),
    );
    const label =
      read(
        list.find(
          (l) =>
            l.tagName === "label" && original && attr(l, "for") === original,
        )!,
      ) ||
      read(wrapper) ||
      aria ||
      (sib[idx - 1]?.tagName === "label" ? read(sib[idx - 1]) : "");
    const legend = read(
      children(closest(n, "fieldset") || n).find(
        (x) => x.tagName === "legend",
      )!,
    );
    const radio = type === "radio",
      group = list.indexOf(closest(n, "form")) + ":" + name;
    const d = spec.parse({
      ...Object.fromEntries(attrs.map((k) => [k, attr(n, k)])),
      original,
      aria,
      type,
      heading,
      legend,
      section: (radio ? heading : legend || heading) || "Imported fields",
      label:
        (radio ? ref("aria-labelledby") || legend || name : label) ||
        attr(n, "placeholder") ||
        name ||
        original ||
        "Unlabelled field",
      hint: clean(
        [
          ref("aria-describedby"),
          ["small", "span", "p"].includes(near?.tagName) ? read(near) : "",
        ].join(" "),
      ),
      required: has(n, "required"),
      multiple: has(n, "multiple"),
      unsupported: supported.includes(type) ? "" : "Unsupported control",
      options:
        tag === "select"
          ? list
              .filter(
                (x) => x.tagName === "option" && closest(x, "select") === n,
              )
              .map((o) => ({
                label: read(o),
                value: has(o, "value") ? attr(o, "value") : read(o),
              }))
              .filter((o) => o.value)
          : [],
    });
    if (radio) {
      const old = name ? groups.get(group) : null;
      const item = old || d;
      item.options.push({ label, value: attr(n, "value") || label });
      item.required ||= d.required;
      if (old) continue;
      groups.set(group, item);
    }
    out.push(d);
    if (out.length > 200) throw Error();
  }
  return out;
}
self.onmessage = (e) => {
  try {
    self.postMessage(extract(e.data));
  } catch {
    self.postMessage(null);
  }
};
