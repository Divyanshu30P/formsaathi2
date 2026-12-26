import { useState, useRef, useEffect, type ReactNode } from "react";
import {
  FileCode2,
  GraduationCap,
  ScanLine,
  Shuffle,
  Languages,
  SlidersHorizontal,
  ShieldCheck,
  CheckCircle2,
  Undo2,
  RotateCcw,
  Sparkles,
  ChevronDown,
  CircleAlert,
  TriangleAlert,
  Clock3,
  ListChecks,
  Upload,
  FileInput,
  BookOpen,
  BriefcaseBusiness,
} from "lucide-react";
import type { Session } from "../vault/profile";
import { fixtures, type Item } from "../fixtures";
import { scan, observe } from "../scanner";
import { importHTML } from "../scanner/import";
import { type Target, signature } from "../scanner/types";
import { catalog } from "../matching/catalog";
import { rank } from "../matching";
import type { Embeddings } from "../matching/ai";
import {
  adapter,
  apply,
  batchable,
  plan,
  propose,
  undo,
  validate,
  verify,
  type Entry,
  type Proposal,
} from "../planner";
import { ScanArt } from "./art";
import { ReviewRow } from "./Review";
import { Practice } from "./Practice";
import { Modal } from "./Profile";
const names = Object.keys(fixtures);
type Props = {
  s?: Session;
  encode?: Embeddings;
  banner: ReactNode;
  update: (s: Session) => Promise<void>;
  message: (s: string) => void;
  open: (s: string) => void;
};
export function Lab({ s, banner, encode, update, message, open }: Props) {
  const [form, formSet] = useState(names[0]),
    [items, setItems] = useState(fixtures[names[0]]);
  const [alt, altSet] = useState(false),
    [conditional, condSet] = useState(false),
    [epoch, reset] = useState(0);
  const [html, setHtml] = useState(""),
    [importing, showImport] = useState(false),
    [err, setErr] = useState("");
  const root = useRef<HTMLDivElement>(null),
    panel = useRef<HTMLElement>(null);
  const [targets, targetsSet] = useState<Target[]>([]),
    [ps, list] = useState<Proposal[]>([]);
  const [verified, setVerified] = useState<Entry[]>([]),
    [last, setLast] = useState<Entry[]>([]);
  const [active, activate] = useState(false),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  const initial = useRef(new Set<string>()),
    stamp = useRef(0),
    seq = useRef(0),
    writing = useRef(false);
  const [elapsed, time] = useState(0),
    [trial, trialSet] = useState(0),
    [seconds, trialTime] = useState(0);
  const internal = useRef<Session | undefined>(undefined);
  const pendingScan = useRef(false);
  const pendingFingerprint = useRef<string | null>(null);
  const latest = useRef(() => {});
  const imported = !names.includes(form);
  const Icon = imported
    ? FileCode2
    : form === names[0]
      ? GraduationCap
      : form === names[1]
        ? BriefcaseBusiness
        : BookOpen;
  function clear(wipe = true) {
    seq.current++;
    pendingFingerprint.current = null;
    activate(false);
    list([]);
    targetsSet([]);
    setLast([]);
    setVerified([]);
    setDone(false);
    setBusy(false);
    time(0);
    stamp.current = 0;
    initial.current.clear();
    if (wipe) reset((v) => v + 1);
  }
  function changeForm(name: string, fields: Item[]) {
    clear();
    formSet(name);
    setItems(fields);
    altSet(false);
    condSet(false);
  }
  async function load(source: string) {
    try {
      const result = await importHTML(source);
      changeForm(
        "Imported form",
        result.map((f) => ({ ...f, uid: crypto.randomUUID() })),
      );
      showImport(false);
      setHtml("");
      setErr("");
    } catch {
      setErr(
        "No supported fields found, or import exceeds 512 KiB, 200 controls or 48 levels.",
      );
    }
  }
  function focus(d: Target) {
    const n = scan(root.current!).nodes.get(d.id)?.[0];
    n?.focus({ preventScroll: true });
    n?.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  async function review(
    auto = false,
    entries = verified,
    session = s,
    finished = done,
  ) {
    if (!session) {
      pendingScan.current = true;
      return open("Choose a profile");
    }
    const el = root.current!;
    const { fields } = scan(el);
    // An observer notification for an unchanged form must never supersede a running scan.
    const fingerprint = JSON.stringify(fields);
    if (auto && pendingFingerprint.current === fingerprint) return;
    if (
      auto &&
      pendingFingerprint.current === null && fingerprint === JSON.stringify(targets) &&
      entries.every((e) => verify(e, adapter(el)))
    )
      return;
    const serial = ++seq.current;
    pendingFingerprint.current = fingerprint;
    if (!stamp.current) stamp.current = Date.now();
    activate(true);
    setBusy(true);
    if (!auto && innerWidth < 850)
      panel.current?.scrollIntoView({ behavior: "smooth" });
    try {
      const ms = await rank(
        fields,
        catalog(session.profile),
        session.profile.rules,
        encode,
        imported ? "local import" : "practice",
      );
      const next = await plan(ms, session);
      if (serial !== seq.current || !root.current) return;
      fields
        .filter((f) => !f.blocked && f.type !== "file" && !f.occupied)
        .forEach((d) => initial.current.add(d.id));
      const valid = entries.filter((e) => verify(e, adapter(el)));
      setVerified(valid);
      targetsSet(fields);
      list(
        next.map((p) => {
          const old = ps.find((x) => signature(x.m.d) === signature(p.m.d));
          if (old?.skipped) return { ...p, skipped: true };
          if (
            !auto ||
            !old ||
            old.path !== p.path ||
            old.value !== p.value ||
            p.source ||
            p.warning !== old.warning
          )
            return p;
          return {
            ...p,
            approved: old.approved,
            skipped: old.skipped,
            remember: old.remember,
          };
        }),
      );
      setDone(
        finished &&
          next.every((p) => ps.some((x) => x.skipped && x.m.d.id === p.m.d.id)),
      );
    } catch {
      message("Unable to scan this form. Check the controls and try again.");
    } finally {
      if (serial === seq.current) {
        pendingFingerprint.current = null;
        setBusy(false);
      }
    }
  }
  latest.current = () => {
    if (active && !writing.current) void review(true);
  };
  useEffect(() => observe(root.current!, () => latest.current()), [epoch]);
  useEffect(() => {
    if (s && internal.current === s) {
      internal.current = undefined;
      return;
    }
    if ((active || pendingScan.current) && s && !writing.current) {
      pendingScan.current = false;
      void review(false, verified, s, false);
    }
  }, [s]);
  useEffect(() => {
    if (!active && !trial) return;
    const tick = () => {
      if (active && !done)
        time(Math.floor((Date.now() - stamp.current) / 1000));
      if (trial) trialTime(Math.floor((Date.now() - trial) / 1000));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [active, done, trial]);
  function edit(p: Proposal, patch: Partial<Proposal>) {
    list((old) => old.map((x) => (x === p ? { ...x, ...patch } : x)));
  }
  async function choose(p: Proposal, path: string) {
    const next = await validate(
      propose(
        p.m,
        s!,
        ps.some((x) => x.m.choice?.key === "dial"),
        path,
        true,
      ),
    );
    edit(p, {
      ...next,
      warning: next.warning,
      file: next.file,
      source: next.source,
      conversion: next.conversion,
    });
  }
  async function fill() {
    if (!s || writing.current || busy) return;
    writing.current = true;
    setBusy(true);
    try {
      const { entries, failed } = await apply(ps, adapter(root.current!));
      if (!root.current) return;
      if (entries.length) setLast(entries);
      const rules = new Map(s.profile.rules.map((r) => [r.key, r.path]));
      for (const p of ps)
        if (p.remember && entries.some((e) => e.d.id === p.m.d.id))
          rules.set(p.m.key, p.path);
      const session = {
        ...s,
        profile: {
          ...s.profile,
          rules: Array.from(rules, ([key, path]) => ({ key, path })),
        },
      };
      if (ps.some((p) => p.remember)) {
        internal.current = session;
        await update(session);
      }
      message(
        failed.length
          ? failed.length +
              " could not be verified. Check the field or attach manually."
          : entries.length + " verified · nothing submitted",
      );
      await review(false, [...verified, ...entries], session, true);
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  async function undoLast() {
    writing.current = true;
    setBusy(true);
    try {
      const n = await undo(last, adapter(root.current!));
      setLast([]);
      message(n + " restored · manual edits kept");
      await review(false, verified, s, false);
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  const blocked = targets.filter((x) => x.blocked),
    skipped = ps.filter((x) => x.skipped),
    issues = ps.filter((x) => !x.skipped);
  const approved = issues.filter((p) => p.approved).length;
  const files = verified.filter((e) => e.d.type === "file").length,
    text = verified.length - files;
  const missing = issues.filter((p) => p.warning).length;
  const ready = issues.filter(batchable);
  const next = issues.find((p) => p.warning) || issues.find((p) => !p.approved);
  const [filter, changeFilter] = useState(false);
  return (
    <>
      <div className="between heading">
        <div>
          <h1>Form Lab</h1>
          <p>Practice autofill with a sample form or import your own HTML.</p>
        </div>
        <div className="row actions">
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              setErr("");
              showImport(true);
            }}
          >
            <FileInput />
            Import HTML
          </button>
          <button
            disabled={busy}
            className="primary"
            onClick={() => void review(false, verified, s, false)}
          >
            <ScanLine />
            {busy ? "Checking…" : active ? "Rescan form" : "Scan form"}
          </button>
        </div>
      </div>
      {banner}
      <div className="workspace">
        <div className="card practice">
          <div className="between formhead">
            <div className="row">
              <span className="glyph">
                <Icon />
              </span>
              <div className="pick">
                <h2>{form}</h2>
                <ChevronDown />
                <select
                  aria-label="Practice form"
                  value={form}
                  onChange={(e) =>
                    changeForm(e.target.value, fixtures[e.target.value])
                  }
                  disabled={busy}
                >
                  {[...names, ...(imported ? [form] : [])].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </div>
            </div>
            <span className="badge">
              {imported ? "Local preview" : "Practice form"}
            </span>
          </div>
          {imported && (
            <p className="notice">
              Local preview only. Scripts, CSS visibility, default values and
              server behaviour cannot be reconstructed.
            </p>
          )}
          <div className="toolbar">
            <button
              disabled={busy}
              onClick={() => {
                const a = [...items];
                for (let i = a.length - 1; i > 0; i--) {
                  const j = Math.floor(Math.random() * (i + 1));
                  [a[i], a[j]] = [a[j], a[i]];
                }
                setItems(
                  a.map((f) => ({ ...f, original: crypto.randomUUID() })),
                );
              }}
            >
              <Shuffle />
              Shuffle fields
            </button>
            <button
              disabled={busy}
              aria-pressed={alt}
              onClick={() => {
                if (imported)
                  setItems(
                    items.map((f, i) => ({
                      ...f,
                      alt:
                        f.aria || f.placeholder || f.name || "Field " + (i + 1),
                    })),
                  );
                altSet(!alt);
              }}
            >
              <Languages />
              Change labels
            </button>
            {items.some((i) => i.conditional) && (
              <button
                disabled={busy}
                aria-pressed={conditional}
                onClick={() => condSet(!conditional)}
              >
                <SlidersHorizontal />
                {conditional ? "Hide" : "Show"} conditional fields
              </button>
            )}
          </div>
          <div
            ref={root}
            key={epoch}
            onChange={(e) => {
              if (
                !writing.current &&
                e.target instanceof HTMLSelectElement &&
                items.some((x) => x.conditional)
              )
                condSet(true);
            }}
          >
            <Practice items={items} alt={alt} conditional={conditional} />
          </div>
          <div className="between foot">
            <button disabled={busy} className="link" onClick={() => clear()}>
              <RotateCcw />
              Clear practice form
            </button>
            <button
              className="link"
              onClick={() => {
                if (!trial) trialTime(0);
                trialSet(trial ? 0 : Date.now());
              }}
            >
              <Clock3 />
              {trial ? "Stop" : "Manual trial"}{" "}
              {trial || seconds ? seconds + "s" : ""}
            </button>
          </div>
        </div>
        <aside ref={panel} className="card review">
          <div className="between reviewhead">
            <h2>
              <Sparkles />
              Autofill review
            </h2>
            {active ? (
              <span className="badge">{targets.length} fields</span>
            ) : (
              <span className="idle">Not scanned</span>
            )}
          </div>
          {!active ? (
            <div className="empty">
              <ScanArt />
              <h3>Ready to scan</h3>
              <p>
                Scan the form to see suggested matches, review details and
                approve what gets filled.
              </p>
            </div>
          ) : (
            <>
              <div className="metrics" aria-live="polite">
                <div className="between">
                  <b>
                    {text}/{initial.current.size} filled
                  </b>
                  <span>
                    {files} files · ~
                    {Math.max(0, 8 * text + 30 * files - elapsed)}s saved
                  </span>
                </div>
                <div className="progress">
                  <i
                    style={{
                      width:
                        (100 * text) / Math.max(1, initial.current.size) + "%",
                    }}
                  />
                </div>
                <div className="between numbers">
                  <button
                    onClick={() => {
                      const v = verified.find((x) => !x.review);
                      if (v) focus(v.d);
                    }}
                    className="good"
                  >
                    <CheckCircle2 />
                    {verified.filter((x) => !x.review).length} verified
                  </button>
                  <button
                    className="attention"
                    onClick={() => {
                      const p = issues.find((x) => !x.warning);
                      if (p) focus(p.m.d);
                      else if (verified.find((x) => x.review))
                        focus(verified.find((x) => x.review)!.d);
                    }}
                  >
                    <TriangleAlert />
                    {issues.length -
                      missing +
                      verified.filter((x) => x.review).length}{" "}
                    review
                  </button>
                  <button
                    onClick={() => {
                      const p = issues.find((x) => x.warning);
                      if (p) focus(p.m.d);
                    }}
                    className="invalid"
                  >
                    <CircleAlert />
                    {missing} issues
                  </button>
                </div>
                <details>
                  <summary>
                    {skipped.length} skipped · {blocked.length} unsupported
                  </summary>
                  <p>
                    Estimate uses 8s per new field and 30s per file, less{" "}
                    {elapsed}s elapsed. The denominator includes all empty
                    eligible controls discovered.
                  </p>
                  {blocked.map((d) => (
                    <button
                      key={d.id}
                      className="link"
                      onClick={() => focus(d)}
                    >
                      {d.label} · {d.blocked}
                    </button>
                  ))}
                  {verified.map((v) => (
                    <button
                      key={v.d.id}
                      className="link"
                      onClick={() => focus(v.d)}
                    >
                      <CheckCircle2 />
                      {v.d.label} · retained
                    </button>
                  ))}
                </details>
              </div>
              <div className="between batch">
                <label className="row">
                  <input
                    type="checkbox"
                    disabled={!ready.length || busy}
                    checked={!!ready.length && ready.every((p) => p.approved)}
                    onChange={(e) =>
                      list(
                        ps.map((p) =>
                          batchable(p)
                            ? { ...p, approved: e.target.checked }
                            : p,
                        ),
                      )
                    }
                  />
                  High confidence ({ready.length})
                </label>
                <button
                  className="link"
                  aria-pressed={filter}
                  onClick={() => changeFilter(!filter)}
                >
                  {filter ? "Show all" : "Needs review"}
                </button>
              </div>
              <div className="reviewlist">
                {busy ? (
                  <p role="status" className="working">
                    Checking fields locally…
                  </p>
                ) : (
                  <>
                    {done && (
                      <h3 className="complete">
                        <CheckCircle2 />
                        Review complete
                      </h3>
                    )}
                    {!ps.length && !done && (
                      <p className="working">No empty eligible fields.</p>
                    )}
                    {ps
                      .filter((p) => !filter || !batchable(p))
                      .map((p) => (
                        <ReviewRow
                          key={p.m.d.id + p.path}
                          p={p}
                          change={(v) => edit(p, v)}
                          choose={(path) => void choose(p, path)}
                          focus={() => focus(p.m.d)}
                          add={() => open("Add a fact")}
                        />
                      ))}
                  </>
                )}
              </div>
              <div className="panelactions">
                <button
                  className="primary"
                  disabled={busy || !approved}
                  onClick={fill}
                >
                  <ListChecks />
                  Fill approved ({approved})
                </button>
                <div className="between">
                  <button
                    disabled={!next}
                    className="link"
                    onClick={() => next && focus(next.m.d)}
                  >
                    Next issue
                  </button>
                  {!!last.length && (
                    <button disabled={busy} className="link" onClick={undoLast}>
                      <Undo2 />
                      Undo last batch
                    </button>
                  )}
                  {!issues.length && !done && (
                    <button className="link" onClick={() => setDone(true)}>
                      Finish review
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
          <div className="safety">
            <ShieldCheck />
            Your data stays on this device
          </div>
        </aside>
      </div>
      {importing && (
        <Modal title="Import HTML" close={() => showImport(false)}>
          <p>
            Paste markup or choose a local HTML file. Only reconstructed
            controls appear in this lab. No live site is opened or submitted.
          </p>
          <label>
            Form HTML
            <textarea
              autoFocus
              rows={7}
              value={html}
              placeholder="<label>Full name <input></label>"
              onChange={(e) => setHtml(e.target.value)}
            />
          </label>
          <label className="secondary filepick">
            <Upload />
            Choose HTML file
            <input
              type="file"
              accept=".html,.htm,text/html"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  if (f.size > 524288) return setErr("File exceeds 512 KiB.");
                  await load(await f.text());
                }
              }}
            />
          </label>
          {err && (
            <p role="alert" className="error">
              {err}
            </p>
          )}
          <div className="between footer">
            <button
              onClick={async () =>
                load(await (await fetch("/samples/unseen.html")).text())
              }
              className="link"
            >
              Try unseen sample
            </button>
            <button
              className="primary"
              disabled={!html.trim()}
              onClick={() => load(html)}
            >
              Preview form
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
