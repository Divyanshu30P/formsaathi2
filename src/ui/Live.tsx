import { useState, useEffect, type ReactNode } from "react";
import { ShieldAlert, ScanLine } from "lucide-react";
import { catalog } from "../matching/catalog";
import { type Embeddings } from "../matching/ai";
import { rank } from "../matching";
import { type Target } from "../scanner/types";
import { plan, propose, validate, type Proposal, batchable } from "../planner";
import { type Session } from "../vault/profile";
import { ReviewRow } from "./Review";
type Destination = { tabId: number; documentId: string; origin: string };
type Call = { op: string; origin: string; items?: unknown[] };
type Reply = { fields?: Target[]; written?: string[]; count?: number };
let launch: Promise<Destination> | undefined;
async function invoke(dest: Destination, op: string, items?: unknown[]) {
  const [r] = await chrome.scripting.executeScript({
    target: { tabId: dest.tabId, documentIds: [dest.documentId] },
    world: "ISOLATED",
    func: (arg: Call) =>
      (globalThis as unknown as { saathi: (x: Call) => Promise<Reply> }).saathi(
        arg,
      ),
    args: [{ op, origin: dest.origin, items }],
  });
  if (!r || r.documentId !== dest.documentId || r.frameId !== 0 || !r.result)
    throw Error();
  return r.result;
}
export function Live({
  s,
  banner,
  encode,
  open,
  update,
}: {
  s?: Session;
  banner: ReactNode;
  encode?: Embeddings;
  open: (s: string) => void;
  update: (s: Session) => Promise<void>;
}) {
  const [dest, set] = useState<Destination>(),
    [ps, list] = useState<Proposal[]>([]),
    [note, status] = useState(""),
    [busy, wait] = useState(false),
    [confirm, check] = useState(false),
    [hasUndo, remember] = useState(false);
  useEffect(() => {
    launch ??= chrome.runtime.sendMessage("claim");
    launch
      .then((d) => {
        if (!d) throw Error();
        set(d);
      })
      .catch(() =>
        status(
          "This session expired. Open the extension again on the destination tab.",
        ),
      );
  }, []);
  useEffect(() => {
    list([]);
    check(false);
  }, [s]);
  async function action(op: string) {
    if (!s || !dest || busy) return;
    wait(true);
    status("");
    try {
      if (op === "scan") {
        const { fields } = await invoke(dest, op);
        if (!fields) throw Error();
        const ms = await rank(
          fields,
          catalog(s.profile),
          s.profile.rules,
          encode,
          dest.origin,
        );
        list(await plan(ms, s));
        status(
          ms.length +
            " empty eligible controls · " +
            (fields.length - ms.length) +
            " occupied or protected",
        );
      } else if (op === "undo") {
        const { count } = await invoke(dest, op);
        status(count + " unchanged fields restored.");
        remember(false);
        list([]);
      } else if (confirm) {
        const approved = ps.filter(
          (p) => p.approved && !p.skipped && !p.warning,
        );
        const items = await Promise.all(
          approved.map(async (p) => {
            const f = p.file;
            let bytes = "";
            if (f) {
              const a = new Uint8Array(await f.arrayBuffer());
              for (let i = 0; i < a.length; i += 16384)
                bytes += String.fromCharCode(...a.subarray(i, i + 16384));
            }
            return {
              d: p.m.d,
              value: p.value,
              file: f
                ? {
                    mime: f.type,
                    bytes: btoa(bytes),
                    name: "attachment." + f.name.split(".").pop(),
                  }
                : undefined,
            };
          }),
        );
        const { written } = await invoke(dest, op, items);
        if (!written) throw Error();
        remember(!!written.length);
        list([]);
        const choices = approved.filter(
          (p) => p.remember && written.includes(p.m.d.id),
        );
        if (choices.length) {
          const rules = new Map(s.profile.rules.map((r) => [r.key, r.path]));
          choices.forEach((p) => rules.set(p.m.key, p.path));
          await update({
            ...s,
            profile: {
              ...s.profile,
              rules: Array.from(rules, ([key, path]) => ({ key, path })),
            },
          });
        }
        status(
          written.length +
            " of " +
            approved.length +
            " verified. Check remaining fields directly. No submission was attempted.",
        );
      }
    } catch {
      list([]);
      status(
        "Cannot verify this tab or action. Check the destination and open FormSaathi there again.",
      );
    } finally {
      wait(false);
      check(false);
    }
  }
  const patch = (p: Proposal, v: Partial<Proposal>) => {
    check(false);
    list((prev) => prev.map((a) => (a === p ? { ...a, ...v } : a)));
  };
  return (
    <>
      <div className="heading">
        <h1>Live review</h1>
        <p>{dest?.origin}</p>
      </div>
      {banner}
      <div className="workspace">
        <div className="card p-6">
          <h2>
            <ShieldAlert />
            Before sharing
          </h2>
          <p className="my-4">
            Destination scripts can read and upload answers immediately, even
            before submission. Undo cannot retract data already sent. Only the
            top document is checked.
          </p>
          <button
            className="primary"
            disabled={busy || !s || !dest}
            onClick={() => action("scan")}
          >
            <ScanLine />
            Scan active form
          </button>
          <p role="status" className="my-4">
            {note}
          </p>
          {hasUndo && (
            <button className="link" onClick={() => action("undo")}>
              Undo unchanged entries (2 minutes)
            </button>
          )}
          {ps.length > 0 && (
            <>
              <label className="row my-4">
                <input
                  type="checkbox"
                  onChange={(e) => {
                    check(false);
                    list(
                      ps.map((p) =>
                        batchable(p) ? { ...p, approved: e.target.checked } : p,
                      ),
                    );
                  }}
                  checked={
                    ps.some(batchable) &&
                    ps.filter(batchable).every((p) => p.approved)
                  }
                />
                Select high confidence
              </label>
              <label className="row my-4">
                <input
                  type="checkbox"
                  checked={confirm}
                  onChange={() => check(!confirm)}
                />
                I approve sharing selected answers with {dest?.origin}
              </label>
              <button
                className="primary"
                disabled={busy || !confirm || !ps.some((p) => p.approved)}
                onClick={() => action("apply")}
              >
                Fill approved ({ps.filter((p) => p.approved).length})
              </button>
            </>
          )}
        </div>
        <div className="card">
          {ps.map((p) => (
            <ReviewRow
              key={p.m.d.id}
              p={p}
              change={(v) => patch(p, v)}
              choose={async (path) => {
                const q = await validate(
                  propose(
                    p.m,
                    s!,
                    ps.some((x) => x.m.choice?.key === "dial"),
                    path,
                    true,
                  ),
                );
                patch(p, {
                  warning: undefined,
                  file: undefined,
                  source: undefined,
                  conversion: undefined,
                  ...q,
                });
              }}
              add={() => open("Add a fact")}
              focus={() => {
                if (dest) void chrome.tabs.update(dest.tabId, { active: true });
              }}
            />
          ))}
        </div>
      </div>
    </>
  );
}
