import { scan } from "../src/scanner";
import { signature, type Target } from "../src/scanner/types";
import {
  adapter,
  apply,
  undo,
  type Entry,
  type Proposal,
} from "../src/planner";
const address = location.href;
const a = adapter(document);
let previous: Entry[] = [];
let timeout = 0;
const isolated = globalThis as typeof globalThis & { saathi?: unknown };
isolated.saathi = async (request: {
  origin: string;
  op: string;
  items?: {
    d: Target;
    value: string;
    file?: { bytes: string; mime: string; name: string };
  }[];
}) => {
  if (
    location.href !== address ||
    request.origin !== location.origin ||
    window !== top
  )
    throw Error();
  if (request.op === "scan")
    return { fields: scan(document).fields.slice(0, 200) };
  if (request.op === "undo") {
    const entries = previous;
    previous = [];
    return { count: await undo(entries, a) };
  }
  if (request.op !== "apply" || !request.items?.length) throw Error();
  const written: string[] = [];
  previous = [];
  for (const item of request.items) {
    if (location.href !== address) break;
    const d = scan(document).fields.find((d) => d.id === item.d.id);
    if (!d || d.blocked || d.occupied || signature(d) !== signature(item.d))
      continue;
    const f = item.file;
    const file = f
      ? new File(
          [Uint8Array.from(atob(f.bytes), (c) => c.charCodeAt(0))],
          f.name,
          { type: f.mime },
        )
      : undefined;
    const p = {
      approved: true,
      m: { d, high: false },
      value: item.value,
      file,
      manual: true,
    } as Proposal;
    const { entries } = await apply([p], a);
    previous.push(...entries);
    if (entries.length) written.push(d.id);
  }
  clearTimeout(timeout);
  timeout = window.setTimeout(() => (previous = []), 120000);
  return { written };
};
