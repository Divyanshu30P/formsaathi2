import { useState } from "react";
import {
  CheckCircle2,
  CircleAlert,
  ChevronDown,
  Download,
  Eye,
  EyeOff,
  SkipForward,
  Plus,
  TriangleAlert,
} from "lucide-react";
import { type Proposal, batchable } from "../planner";
import { Preview } from "./Profile";
import { download } from "../documents";
export function ReviewRow({
  p,
  change,
  choose,
  focus,
  add,
}: {
  p: Proposal;
  change: (props: Partial<Proposal>) => void;
  choose: (path: string) => void;
  focus: () => void;
  add: () => void;
}) {
  const [open, setOpen] = useState(false),
    [show, reveal] = useState(false);
  const { m, path, value, warning, conversion, source, file, skipped } = p;
  const c = m.allowed.find((c) => c.path === path);
  const Icon = warning
    ? CircleAlert
    : batchable(p)
      ? CheckCircle2
      : TriangleAlert;
  return (
    <div
      className={
        "reviewrow " +
        (skipped
          ? "muted"
          : warning
            ? "invalid"
            : batchable(p)
              ? "good"
              : "attention")
      }
    >
      <div className="row">
        {!skipped && !warning ? (
          <input
            aria-label={"Approve " + m.d.label}
            type="checkbox"
            checked={p.approved}
            onChange={() => change({ approved: !p.approved })}
          />
        ) : (
          <Icon />
        )}
        <button className="target grow" onClick={focus}>
          <small>
            {m.d.section}
            {m.d.repeat ? " · " + m.d.repeat : ""}
          </small>
          {m.d.label}
        </button>
        <button
          className="icon"
          onClick={() => setOpen(!open)}
          aria-label={"Review " + m.d.label}
          aria-expanded={open}
        >
          <ChevronDown className={open ? "rotate-180" : ""} />
        </button>
      </div>
      {!skipped && (
        <>
          <p className="indicator">
            <Icon />
            {warning ||
              conversion ||
              (p.manual ? "Manual mapping" : m.best?.reason)}
          </p>
          {c && (
            <div className="row previewline">
              <span>{c.label}</span>
              {value && (
                <button className="row" onClick={() => reveal(!show)}>
                  {show
                    ? value
                    : "••••" + (value.length > 4 ? value.slice(-2) : "")}
                  {show ? <EyeOff /> : <Eye />}
                </button>
              )}
            </div>
          )}
          {source && file && (
            <div className="row filepreview">
              <Preview file={file} />
              <div className="grow">
                {source.size.toLocaleString()} → {file.size.toLocaleString()}{" "}
                bytes<p>{file.type}</p>
              </div>
              <button
                className="icon"
                aria-label="Download prepared copy"
                onClick={() => download(file, file.name)}
              >
                <Download />
              </button>
            </div>
          )}
        </>
      )}
      {open && (
        <div className="more">
          <p>
            {m.best && !p.manual
              ? m.best.reason +
                " · score " +
                m.best.score.toFixed(2) +
                " · margin " +
                m.margin.toFixed(2)
              : "User review"}
            {m.role ? " · " + m.role : ""}
          </p>
          {file && source && (
            <small>
              Verify readability before approving. Download the prepared copy
              for manual attachment if needed.
            </small>
          )}
          {m.best?.similarity !== undefined && (
            <p>
              Cosine {m.best.similarity.toFixed(3)} ·{" "}
              {m.candidates
                .slice(0, 2)
                .map((a) => a.c.label)
                .join(" / ")}
            </p>
          )}
          <small>{c?.path}</small>
          <label>
            Choose another fact
            <select value={path} onChange={(e) => choose(e.target.value)}>
              <option value="">Select a profile fact</option>
              {m.allowed.map((a) => (
                <option key={a.path} value={a.path}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="row">
            <input
              type="checkbox"
              disabled={!path || !!warning || skipped}
              checked={p.remember}
              onChange={() => change({ remember: !p.remember })}
            />
            Remember here
          </label>
          <div className="between">
            <button className="link" onClick={add}>
              <Plus />
              Add a fact
            </button>
            <button
              className="link"
              onClick={() =>
                change({ approved: false, remember: false, skipped: !skipped })
              }
            >
              <SkipForward />
              {skipped ? "Restore" : "Skip"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
