import { type Control, scan, occupied } from "../scanner";
import { signature, type Target } from "../scanner/types";
import { type Match } from "../matching";
import { type Session } from "../vault/profile";
import { convert } from "../transforms";
import { prepare } from "../documents";
export type Proposal = {
  m: Match;
  path: string;
  value: string;
  file?: File;
  source?: File;
  warning?: string;
  conversion?: string;
  approved: boolean;
  skipped: boolean;
  remember: boolean;
  manual: boolean;
};
export function propose(
  m: Match,
  s: Session,
  separate: boolean,
  path = m.choice?.path || "",
  manual = false,
): Proposal {
  const p = {
    m,
    path,
    approved: false,
    skipped: false,
    remember: false,
    manual,
    value: "",
  };
  const c = m.allowed.find((c) => c.path === path);
  if (!c)
    return {
      ...p,
      warning: m.conflict
        ? "Conflicting labels. Choose a fact."
        : m.role === "guardian"
          ? "Confirm who your guardian is."
          : "Choose a fact or enter manually.",
    };
  if (c.type === "file") return { ...p, source: s.files.get(c.path) };
  const ans = convert(m.d, c, s.profile, separate);
  if (ans.warning && m.role === "guardian")
    ans.warning = "Confirm your guardian or explicitly choose another contact.";
  return { ...p, ...ans };
}
export async function validate(p: Proposal) {
  if (p.source) {
    try {
      p.file = await prepare(p.source, p.m.d);
      p.conversion =
        p.file === p.source
          ? "Original verified"
          : "Resized to fit · white background";
    } catch (e) {
      p.warning = e instanceof Error ? e.message : "File processing failed.";
    }
  }
  if (p.value && p.m.d.pattern) {
    const ok = await new Promise<boolean>((resolve) => {
      const worker = new Worker(
        new URL("./pattern.worker.ts", import.meta.url),
        { type: "module" },
      );
      const done = (ok: boolean) => {
        worker.terminate();
        clearTimeout(timer);
        resolve(ok);
      };
      const timer = setTimeout(() => done(false), 1500);
      worker.onerror = () => done(false);
      worker.onmessage = (e) => done(e.data);
      worker.postMessage({ pattern: p.m.d.pattern, value: p.value });
    });
    if (!ok) p.warning = "Pattern mismatch or unsupported pattern.";
  }
  return p;
}
export async function plan(ms: Match[], s: Session) {
  const separate = ms.some((m) => m.choice?.key === "dial");
  const list: Proposal[] = [];
  for (const m of ms) list.push(await validate(propose(m, s, separate)));
  return list;
}
export function batchable(p: Proposal) {
  return (
    !p.warning &&
    !p.manual &&
    p.m.high &&
    !p.source &&
    !p.conversion &&
    !p.skipped &&
    p.m.d.type !== "checkbox"
  );
}
type State = string | File | null;
export function read(ns: Control[]): State {
  const n = ns[0];
  if (n.type === "file") return (n as HTMLInputElement).files?.[0] || null;
  if (n.type === "checkbox") return String((n as HTMLInputElement).checked);
  if (n.type === "radio")
    return ns.find((c) => (c as HTMLInputElement).checked)?.value || "";
  return n.value;
}
function write(ns: Control[], value: State) {
  const first = ns[0],
    radio = first.type === "radio";
  const n = radio && value ? ns.find((c) => c.value === value)! : first;
  function set(node: Control, key: string, v: unknown) {
    const proto =
      node instanceof HTMLInputElement
        ? HTMLInputElement.prototype
        : node instanceof HTMLSelectElement
          ? HTMLSelectElement.prototype
          : HTMLTextAreaElement.prototype;
    Object.getOwnPropertyDescriptor(proto, key)!.set!.call(node, v);
  }
  if (n.type === "file") {
    const dt = new DataTransfer();
    if (value instanceof File) dt.items.add(value);
    set(n, "files", dt.files);
  } else if (radio) {
    if (value) set(n, "checked", true);
    else ns.forEach((c) => set(c, "checked", false));
  } else if (n.type === "checkbox") set(n, "checked", value === "true");
  else set(n, "value", value);
  for (const event of ["input", "change"])
    n.dispatchEvent(new Event(event, { bubbles: true, composed: true }));
}
export type Entry = { d: Target; before: State; after: State; review: boolean };
export interface Adapter {
  current: () => ReturnType<typeof scan>;
  settle: () => Promise<void>;
}
export const adapter = (root: ParentNode): Adapter => ({
  current: () => scan(root),
  settle: () => new Promise((r) => setTimeout(r, 50)),
});
function target(a: Adapter, d: Target) {
  const { nodes, fields } = a.current();
  const now = fields.find((x) => x.id === d.id);
  return now && !now.blocked && signature(now) === signature(d)
    ? nodes.get(d.id)
    : undefined;
}
export function verify(entry: Entry, a: Adapter) {
  const ns = target(a, entry.d);
  return (
    !!ns &&
    read(ns) === entry.after &&
    ns.every((n) => !n.validity || n.validity.valid)
  );
}
export async function apply(ps: Proposal[], a: Adapter) {
  const entries: Entry[] = [],
    failed: string[] = [];
  for (const p of ps) {
    if (!p.approved || p.skipped || p.warning || (!p.file && !p.value))
      continue;
    const d = p.m.d,
      ns = target(a, d);
    if (!ns || occupied(ns)) {
      failed.push(d.id);
      continue;
    }
    const entry = {
      d,
      before: read(ns),
      after: p.file || p.value,
      review: !batchable(p),
    };
    try {
      write(ns, entry.after);
      await a.settle();
      if (verify(entry, a)) entries.push(entry);
      else {
        failed.push(d.id);
        if (read(ns) === entry.after) write(ns, entry.before);
      }
    } catch {
      failed.push(d.id);
    }
  }
  return { entries, failed };
}
export async function undo(entries: Entry[], a: Adapter) {
  let count = 0;
  for (const e of entries.slice().reverse()) {
    const ns = target(a, e.d);
    if (ns && read(ns) === e.after) {
      try {
        write(ns, e.before);
        await a.settle();
        if (read(ns) === e.before) count++;
      } catch {
        continue;
      }
    }
  }
  return count;
}
