import { attrs, clean, spec, block, type Target } from "./types";
export type Control =
  | HTMLInputElement
  | HTMLSelectElement
  | HTMLTextAreaElement;
const ids = new WeakMap<Element, string>();
function id(n: Element) {
  if (!ids.has(n)) ids.set(n, crypto.randomUUID());
  return ids.get(n)!;
}
export function visible(el: Element) {
  if (
    !el.isConnected ||
    el.matches(":disabled,[readonly],[type=hidden]") ||
    !el.getClientRects().length
  )
    return false;
  for (
    let n: Element | null = el;
    n;
    n = n.parentElement || (n.getRootNode() as ShadowRoot).host
  ) {
    if (n.matches("[hidden],[inert],[aria-hidden=true],[data-assistant]"))
      return false;
    const css = getComputedStyle(n);
    if (
      css.visibility !== "visible" ||
      css.display === "none" ||
      css.opacity === "0"
    )
      return false;
  }
  const rect = el.getBoundingClientRect();
  return (
    rect.width > 1 &&
    rect.height > 1 &&
    rect.right > 0 &&
    rect.bottom + window.scrollY > 0
  );
}
function txt(n?: Element | null): string {
  if (
    !n ||
    !(n instanceof Element) ||
    n.matches("input,textarea,select,script,style,button")
  )
    return "";
  return clean(
    Array.from(n.childNodes)
      .slice(0, 32)
      .map((c) => (c.nodeType === 3 ? c.textContent : txt(c as Element)))
      .join(" "),
  );
}
function heading(n: Element) {
  for (let a: Element | null = n; a; a = a.parentElement) {
    for (let b = a.previousElementSibling; b; b = b.previousElementSibling)
      if (b.matches("h1,h2,h3,h4,h5,h6")) return txt(b);
    if (a.matches("fieldset,form")) break;
  }
  return "";
}
export function occupied(ns: Control[]) {
  return ns.some((n) =>
    n.type === "radio" || n.type === "checkbox"
      ? (n as HTMLInputElement).checked
      : n.type === "file"
        ? !!(n as HTMLInputElement).files?.length
        : n.value !== "",
  );
}
export function scan(root: ParentNode) {
  const nodes = new Map<string, Control[]>(),
    fields: Target[] = [];
  function visit(r: ParentNode) {
    const groups = new Map<string, Control[]>();
    for (const n of r.querySelectorAll("*")) {
      if (n.shadowRoot) visit(n.shadowRoot);
      if (
        !n.matches(
          "input,select,textarea,iframe,[role=combobox],[role=listbox],[contenteditable=true]",
        ) ||
        !visible(n)
      )
        continue;
      const c = n as Control;
      if (
        ["submit", "button", "reset", "image", "hidden", "password"].includes(
          c.type,
        )
      )
        continue;
      const key =
        c.type === "radio" && c.name
          ? (c.form ? id(c.form) : "") + ":" + c.name
          : id(c);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(c);
    }
    for (const ns of groups.values()) {
      const c = ns[0],
        attr = (k: string) => clean(c.getAttribute(k));
      const refs = (k: string) =>
        clean(
          attr(k)
            .split(/\s+/)
            .map((i) =>
              txt(i ? (c.getRootNode() as Document).getElementById(i) : null),
            )
            .join(" "),
        );
      const aria = clean(
        [attr("aria-label"), refs("aria-labelledby")].filter(Boolean).join(" "),
      );
      const labels = (n: Control) =>
        clean(
          Array.from(n.labels || [])
            .map(txt)
            .join(" "),
        ) || clean(n.getAttribute("aria-label"));
      const field = c.closest("fieldset"),
        legend = txt(field?.querySelector(":scope>legend")),
        head = heading(c);
      const type =
        c instanceof HTMLSelectElement
          ? "select"
          : c instanceof HTMLInputElement || c instanceof HTMLTextAreaElement
            ? c.type
            : "widget";
      const radio = type === "radio";
      const label = radio
        ? refs("aria-labelledby") ||
          legend ||
          attr("aria-label") ||
          attr("name")
        : labels(c) ||
          aria ||
          txt(
            c.previousElementSibling?.matches("label")
              ? c.previousElementSibling
              : null,
          ) ||
          attr("placeholder") ||
          attr("name") ||
          attr("id") ||
          "Unlabelled field";
      const next = c.nextElementSibling;
      const hint = clean(
        [
          refs("aria-describedby"),
          next && next.matches("small,p,span") ? txt(next) : "",
          txt(c.parentElement?.querySelector(":scope>small")),
        ]
          .filter((s, i, a) => s && a.indexOf(s) === i)
          .join(" "),
      );
      const options =
        c instanceof HTMLSelectElement
          ? Array.from(c.options)
              .filter((o) => !o.matches(":disabled"))
              .map((o) => ({ label: clean(o.label), value: clean(o.value) }))
          : radio
            ? ns.map((n) => ({ label: labels(n), value: clean(n.value) }))
            : [];
      const d = spec.parse({
        ...Object.fromEntries(
          attrs.map((k) => [
            k,
            k === "pattern" ? attr("data-pattern") || attr(k) : attr(k),
          ]),
        ),
        label,
        aria,
        hint,
        original: attr("data-original") || attr("id"),
        type,
        legend,
        heading: head,
        section: attr("data-section") || (radio ? head : legend || head),
        repeat: attr("data-repeat"),
        required: ns.some((n) => n.required),
        multiple: c.hasAttribute("multiple"),
        options: options.slice(0, 500),
        unsupported:
          attr("data-manual") ||
          (type === "widget"
            ? "Custom control or frame"
            : options.length > 500
              ? "Too many options"
              : ""),
      });
      d.label = clean(d.label.replace(/\s*\*$/, ""));
      d.legend = clean(d.legend.replace(/\s*\*$/, ""));
      const key = id(c);
      nodes.set(key, ns);
      fields.push({ ...d, id: key, occupied: occupied(ns), blocked: block(d) });
    }
  }
  visit(root);
  const occurrences = new Map<string, number>();
  for (const d of fields) {
    const k = [d.section, d.label, d.type].join("|");
    if (
      !d.repeat &&
      fields.filter((x) => [x.section, x.label, x.type].join("|") === k)
        .length > 1
    ) {
      occurrences.set(k, (occurrences.get(k) || 0) + 1);
      d.repeat = "row " + occurrences.get(k);
    }
  }
  return { fields, nodes };
}
export function observe(root: Element, onChange: () => void) {
  let timer = 0;
  const notify = () => {
    clearTimeout(timer);
    timer = window.setTimeout(onChange, 250);
  };
  const watcher = new MutationObserver(notify);
  function add(r: ParentNode & Node) {
    watcher.observe(r, {
      attributes: true,
      childList: true,
      subtree: true,
      characterData: true,
    });
    for (const n of r.querySelectorAll("*"))
      if (n.shadowRoot) add(n.shadowRoot);
  }
  add(root);
  root.addEventListener("change", notify);
  root.addEventListener("input", notify);
  return () => {
    watcher.disconnect();
    clearTimeout(timer);
    root.removeEventListener("change", notify);
    root.removeEventListener("input", notify);
  };
}
