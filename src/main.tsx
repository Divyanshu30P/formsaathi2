import { WebsiteLink } from "./ui/WebsiteLink";
import { FormWatch } from "./ui/FormWatch";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  PanelsTopLeft,
  UserRound,
  FolderOpen,
  Workflow,
  Settings2,
  Cpu,
  LockKeyhole,
  UserRoundPlus,
  ShieldCheck,
  LogOut,
  Trash2,
  FlaskConical,
  FileLock2,
} from "lucide-react";
import {
  type Session,
  fictional,
  empty,
  row,
  types,
  type Row,
} from "./vault/profile";
import { save, create, unlock, hasVault, remove } from "./vault/store";
import { localAI } from "./matching/ai";
import { revokeDownloads } from "./documents";
import { Logo, IDArt } from "./ui/art";
import { Live } from "./ui/Live";
import { Lab } from "./ui/Lab";
import { Modal, Editor, Documents, Rules, privacy, Backup } from "./ui/Profile";
import "./style.css";
const nav = [
  ["Form Lab", PanelsTopLeft],
  ["Master profile", UserRound],
  ["Documents", FolderOpen],
  ["Mappings", Workflow],
] as const;
const isExtension = location.protocol === "chrome-extension:";
function App() {
  const [s, session] = useState<Session>(),
    [exists, existsSet] = useState(false),
    [modal, open] = useState(""),
    [next, go] = useState("");
  const [status, setStatus] = useState("Loading model"),
    [toast, notify] = useState(""),
    [error, fail] = useState(""),
    [waiting, busy] = useState(false);
  const ai = useRef<ReturnType<typeof localAI> | null>(null),
    version = useRef(0);
  const [backupFile, select] = useState<File>(),
    [generation, reset] = useState(0);
  useEffect(() => {
    ai.current = localAI(setStatus);
    void hasVault()
      .then(existsSet)
      .catch(() =>
        notify("Browser storage unavailable. Use a fictional session."),
      );
    return () => ai.current?.stop();
  }, [generation]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => notify(""), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    fail("");
    select(undefined);
  }, [modal]);
  function lock() {
    revokeDownloads();
    version.current++;
    session(undefined);
    open("");
    go("");
    reset((v) => v + 1);
    busy(false);
    setStatus("Loading model");
    notify("Session cleared.");
  }
  useEffect(() => {
    if (!s?.secret) return;
    let timer = 0;
    function activity() {
      clearTimeout(timer);
      timer = window.setTimeout(lock, 300000);
    }
    const events = ["pointerdown", "keydown", "scroll", "input"];
    events.forEach((e) => window.addEventListener(e, activity, true));
    activity();
    window.addEventListener("pagehide", lock);
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, activity, true));
      window.removeEventListener("pagehide", lock);
    };
  }, [s]);
  async function attempt(fn: () => Promise<void>, msg: string) {
    busy(true);
    fail("");
    try {
      await fn();
    } catch {
      fail(msg);
      notify(msg);
    } finally {
      busy(false);
    }
  }
  async function update(value: Session) {
    const v = version.current;
    try {
      await save(value);
      if (v === version.current) session(value);
    } catch {
      notify("Could not save. Check storage space or unlock again.");
      throw Error("Unable to save");
    }
  }
  function start(value: Session, edit = false) {
    session(value);
    open(edit ? "Master profile" : next);
    go("");
    if (value.secret) existsSet(true);
  }
  function demo() {
    void attempt(
      async () => start(await fictional()),
      "Sample files could not be loaded.",
    );
  }
  const privateAction = exists ? "Unlock vault" : "Create private profile";
  const buttons = (
    <div className="row choices">
      <button className="primary" disabled={waiting} onClick={demo}>
        <FlaskConical />
        Try fictional profile
      </button>
      <button className="secondary" onClick={() => open(privateAction)}>
        <LockKeyhole />
        {privateAction}
      </button>
    </div>
  );
  const banner = !s ? (
    <div className="banner">
      <IDArt />
      <div className="grow">
        <h2>Start with a profile</h2>
        <p>Use fictional data or create an encrypted profile on this device.</p>
      </div>
      {buttons}
    </div>
  ) : (
    <div className="banner compact">
      <div className="avatar">
        {(s.profile.person.fullName || "P")
          .split(" ")
          .map((x) => x[0])
          .join("")
          .slice(0, 2)}
      </div>
      <div className="grow">
        <h3>{s.profile.person.fullName || "Private profile"}</h3>
        <p>
          {s.secret
            ? "Private vault · unlocked"
            : "Fictional profile · practice only"}
        </p>
      </div>
      <button className="link" onClick={() => open("Master profile")}>
        Edit profile
      </button>
      <button className="secondary small" onClick={lock}>
        {s.secret ? <LockKeyhole /> : <LogOut />}
        {s.secret ? "Lock vault" : "Exit demo"}
      </button>
    </div>
  );
  const close = () => {
    go("");
    open("");
  };
  return (
    <>
      <header>
        <div className="shell">
          <button
            className="brand"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          >
            <Logo />
            <span>
              Form<em>Saathi</em>
            </span>
          </button>
          <nav>
            {nav.map(([label, Icon], i) => (
              <button
                key={label}
                className={!i ? "selected" : ""}
                onClick={() => {
                  if (!i) {
                    window.scrollTo({ top: 0, behavior: "smooth" });
                    return;
                  }
                  if (!s) {
                    go(label);
                    open("Choose a profile");
                  } else open(label);
                }}
              >
                <Icon />
                {isExtension && !i ? "Live review" : label}
              </button>
            ))}
          </nav>
          <div className="row status">
            <button
              className={"ai " + (status === "Local AI ready" ? "online" : "")}
              onClick={() => open("Settings")}
            >
              <Cpu />
              {status}
            </button>
            <button
              aria-label="Settings"
              className="icon"
              onClick={() => open("Settings")}
            >
              <Settings2 />
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        {isExtension ? (
          <Live
            key={generation}
            s={s}
            open={open}
            banner={banner}
            update={update}
            encode={ai.current?.encode}
          />
        ) : (
          <Lab
            key={generation}
            s={s}
            open={open}
            banner={banner}
            message={notify}
            update={update}
            encode={ai.current?.encode}
          />
        )}
        {!isExtension && <FormWatch />}
        {isExtension && <WebsiteLink />}
        <footer>
          {isExtension
            ? "FormSaathi · Live browser adapter"
            : "FormSaathi · Independent practice tool · No real submissions"}
        </footer>
      </main>
      {modal && (
        <Modal key={modal} title={modal} close={close}>
          {modal === "Choose a profile" && (
            <>
              <p>
                Choose the source of your autofill suggestions. Fictional
                sessions stay separate from your private profile.
              </p>
              {buttons}
            </>
          )}
          {modal === "Settings" && (
            <>
              <h3>
                <ShieldCheck />
                Privacy & storage
              </h3>
              <p>{privacy}</p>
              <p>
                Auto-lock after 5 minutes of inactivity. The model runs on this
                device. No form is submitted.{" "}
                {isExtension &&
                  "Extension storage is separate. Restore an encrypted website backup here to transfer a profile."}
              </p>
              <h3>
                <Cpu />
                {status}
              </h3>
              <p>
                Multilingual MiniLM · local WASM. Scores rank suggestions and
                are not probabilities. Rules and manual review work without
                model files.
              </p>
              <div className="options">
                {!s && (
                  <button
                    className="secondary"
                    onClick={() => open(privateAction)}
                  >
                    <LockKeyhole />
                    {privateAction}
                  </button>
                )}
                {s && (
                  <button onClick={lock} className="secondary">
                    <LogOut />
                    {s.secret ? "Lock vault" : "Exit demo"}
                  </button>
                )}
                {s?.secret && <Backup />}
                {!s && (
                  <button
                    className="secondary"
                    onClick={() => open("Restore backup")}
                  >
                    <FileLock2 />
                    Restore encrypted backup
                  </button>
                )}
                {s?.secret && (
                  <button
                    className="danger"
                    onClick={() => open("Delete vault")}
                  >
                    <Trash2 />
                    Delete vault
                  </button>
                )}
              </div>
            </>
          )}
          {modal === "Delete vault" && (
            <>
              <p>
                This permanently deletes this browser’s encrypted profile,
                documents and mappings. Save a backup before you continue.
              </p>
              <button
                className="danger"
                onClick={() =>
                  attempt(async () => {
                    await remove();
                    existsSet(false);
                    lock();
                  }, "Could not delete vault.")
                }
              >
                Permanently delete vault
              </button>
            </>
          )}
          {[
            "Create private profile",
            "Unlock vault",
            "Restore backup",
          ].includes(modal) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget),
                  pass = String(data.get("pass")),
                  creating = modal === "Create private profile";
                if (creating && pass !== data.get("confirm"))
                  return fail("Passphrases must match.");
                void attempt(
                  async () =>
                    start(
                      creating
                        ? await create(
                            { profile: empty(), files: new Map() },
                            pass,
                          )
                        : await unlock(pass, backupFile),
                      creating,
                    ),
                  creating
                    ? "Cannot create vault. Check browser storage."
                    : "Incorrect passphrase or invalid backup. Your vault is unchanged.",
                );
              }}
            >
              <p>{privacy}</p>
              {modal === "Restore backup" && (
                <>
                  <label>
                    Encrypted backup
                    <input
                      type="file"
                      required
                      accept=".json"
                      onChange={(e) => select(e.target.files?.[0])}
                    />
                  </label>
                  {exists && (
                    <label className="row">
                      <input type="checkbox" required />
                      Replace this vault after authentication
                    </label>
                  )}
                </>
              )}
              <label>
                Passphrase
                <input
                  name="pass"
                  type="password"
                  autoFocus
                  required
                  minLength={10}
                  autoComplete="off"
                  placeholder="At least 10 characters"
                />
              </label>
              {modal === "Create private profile" && (
                <label>
                  Confirm passphrase
                  <input
                    name="confirm"
                    required
                    type="password"
                    autoComplete="off"
                  />
                </label>
              )}
              <div className="footer">
                <button className="primary" disabled={waiting}>
                  <LockKeyhole />
                  {modal}
                </button>
              </div>
            </form>
          )}
          {s && modal === "Master profile" && (
            <Editor
              s={s}
              update={update}
              message={notify}
              onSaved={() => {
                notify("Profile saved");
                close();
              }}
            />
          )}
          {s && modal === "Documents" && (
            <Documents s={s} update={update} message={notify} />
          )}
          {s && modal === "Mappings" && (
            <Rules s={s} update={update} message={notify} />
          )}
          {s && modal === "Add a fact" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                const r = row(
                  "Custom",
                  String(d.get("label")),
                  { value: String(d.get("value")) },
                  String(d.get("type")) as Row["type"],
                );
                void attempt(async () => {
                  await update({
                    ...s,
                    profile: { ...s.profile, rows: [...s.profile.rows, r] },
                  });
                  close();
                }, "Check the fact label, type and value.");
              }}
            >
              <label>
                Fact label
                <input required name="label" autoFocus />
              </label>
              <label>
                Type
                <select name="type">
                  {types.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label>
                Value
                <input required name="value" />
              </label>
              <button className="primary">
                <UserRoundPlus />
                Save fact
              </button>
            </form>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </Modal>
      )}
      <div role="status" className={toast ? "toast" : ""}>
        {toast}
      </div>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
