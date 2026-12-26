import { useState, useEffect, useRef, type ReactNode } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  X,
  Plus,
  Trash2,
  Download,
  FileText,
  LockKeyhole,
  Upload,
} from "lucide-react";
import {
  schema,
  row,
  types,
  type Profile,
  type Session,
  type Row,
} from "../vault/profile";
import { vocabulary, catalog } from "../matching/catalog";
import { download, inspect } from "../documents";
import { backup } from "../vault/store";
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <div className="modal-title">
        <h2>{title}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Preview({ file }: { file: File }) {
  const [url, set] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(file);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return file.type.startsWith("image") ? (
    <a href={url} download={file.name}>
      <img className="preview" src={url} alt="Prepared copy" />
    </a>
  ) : (
    <FileText />
  );
}
export const privacy =
  "Your vault is stored only in this browser. A forgotten passphrase or cleared browser data can permanently remove access. Keep an encrypted backup. Malicious scripts can read an unlocked vault.";
type Props = {
  s: Session;
  update: (s: Session) => Promise<void>;
  message: (s: string) => void;
};
export function Editor({
  s,
  update,
  message,
  onSaved,
}: { onSaved: () => void } & Props) {
  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Profile>({
    resolver: zodResolver(schema),
    defaultValues: s.profile,
  });
  const { fields, append, remove } = useFieldArray({
    control,
    name: "rows",
    keyName: "_id",
  });
  const groups: Record<Row["group"], string[]> = {
    Address: ["line1", "line2", "city", "state", "postalCode", "country"],
    Contact: ["name", "phone", "email"],
    Education: [
      "institution",
      "degree",
      "branch",
      "year",
      "cgpa",
      "scale",
      "percentage",
      "a",
      "b",
    ],
    Link: ["value"],
    Custom: ["value"],
  };
  const input = (k: string, i?: number) => {
    const name = i === undefined ? "person." + k : "rows." + i + ".values." + k;
    const err =
      i === undefined ? errors.person?.[k] : errors.rows?.[i]?.values?.[k];
    const title: Record<string, string> = {
      a: "Multiplier (a)",
      b: "Offset (b)",
      scale: "CGPA scale",
      value: "Value",
    };
    const type =
      ({ phone: "tel", dob: "date", email: "email" } as Record<string, string>)[
        k
      ] ||
      (k === "value" && i !== undefined
        ? watch(("rows." + i + ".type") as "rows.0.type")
        : "text");
    return (
      <label key={name}>
        {title[k] || vocabulary[k]?.split("|")[0] || k}
        {type === "checkbox" ? (
          <select {...register(name as "person.fullName")}>
            <option value="">Not set</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        ) : (
          <input
            placeholder="Not set"
            type={type}
            {...register(name as "person.fullName")}
          />
        )}
        {err && <small className="error">{String(err.message)}</small>}
      </label>
    );
  };
  return (
    <form
      noValidate
      autoComplete="off"
      onSubmit={handleSubmit(
        async (profile) => {
          const valid = catalog(profile);
          profile.rules = profile.rules.filter((r) =>
            valid.some((c) => c.path === r.path),
          );
          await update({ ...s, profile });
          onSaved();
        },
        () => message("Check highlighted profile fields."),
      )}
    >
      <p>
        {s.secret
          ? "Encrypted on this device"
          : "Fictional session · changes end when you exit or reload."}{" "}
        All fields are optional.
      </p>
      <h3>Personal details</h3>
      <div className="grid2">
        {["fullName", "firstName", "lastName", "dob", "email", "phone"].map(
          (k) => input(k),
        )}
      </div>
      {(Object.keys(groups) as Row["group"][]).map((g) => (
        <details key={g}>
          <summary>
            {
              {
                Address: "Addresses",
                Education: "Education",
                Contact: "Family & contacts",
                Link: "Links",
                Custom: "Custom facts",
              }[g]
            }{" "}
            ({fields.filter((f) => f.group === g).length})
          </summary>
          {fields.map(
            (f, i) =>
              f.group === g && (
                <div className="sub" key={f._id}>
                  <div className="row">
                    <label className="grow">
                      {g === "Education"
                        ? "Qualification"
                        : g === "Custom"
                          ? "Fact label"
                          : "Role or label"}
                      <input {...register(`rows.${i}.role`)} />
                      {errors.rows?.[i]?.role && (
                        <small className="error">Required</small>
                      )}
                    </label>
                    <button
                      className="icon"
                      type="button"
                      aria-label={"Remove " + g}
                      onClick={() => remove(i)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                  {g === "Custom" && (
                    <label>
                      Type
                      <select {...register(`rows.${i}.type`)}>
                        {types.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div className="grid2">
                    {groups[g].map((k) => input(k, i))}
                  </div>
                  {g === "Education" && (
                    <>
                      <p>
                        Only use your institution’s official formula. Percentage
                        = a × CGPA + b.
                      </p>
                      {["approved", "inverse"].map((k, j) => (
                        <label className="row" key={k}>
                          <input
                            type="checkbox"
                            value="yes"
                            checked={watch(`rows.${i}.values.${k}`) === "yes"}
                            onChange={(e) => {
                              setValue(
                                `rows.${i}.values.${k}`,
                                e.target.checked ? "yes" : "",
                              );
                            }}
                          />
                          {j
                            ? "Allow inverse conversion"
                            : "I confirm this formula"}
                        </label>
                      ))}
                    </>
                  )}
                </div>
              ),
          )}
          <button
            type="button"
            className="secondary small"
            onClick={() => append(row(g, ""))}
          >
            <Plus /> Add {g.toLowerCase()}
          </button>
        </details>
      ))}
      <div className="footer">
        <button disabled={isSubmitting} className="primary">
          Save profile
        </button>
      </div>
    </form>
  );
}
export function Documents({ s, update, message }: Props) {
  const [kind, setKind] = useState("Resume");
  return (
    <>
      <p>
        Originals stay unchanged. Add PDF, JPG or PNG files up to 12 MB each.
      </p>
      {s.profile.documents.map((d) => {
        const file = s.files.get(d.id)!;
        return (
          <div className="row sub" key={d.id}>
            <Preview file={file} />
            <div className="grow">
              <b>{d.kind}</b>
              <p>
                {file.name} · {Math.ceil(file.size / 1000)} KB
              </p>
            </div>
            <button
              className="icon"
              aria-label="Download original"
              onClick={() => download(file, file.name)}
            >
              <Download />
            </button>
            <button
              className="icon"
              aria-label="Remove document"
              onClick={() => {
                const files = new Map(s.files);
                files.delete(d.id);
                void update({
                  ...s,
                  files,
                  profile: {
                    ...s.profile,
                    documents: s.profile.documents.filter((x) => x !== d),
                    rules: s.profile.rules.filter((r) => r.path !== d.id),
                  },
                });
              }}
            >
              <Trash2 />
            </button>
          </div>
        );
      })}
      <label>
        Document kind
        <input
          list="kinds"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        />
      </label>
      <datalist id="kinds">
        <option>Resume</option>
        <option>Passport photo</option>
        <option>ID card</option>
      </datalist>
      <label className="secondary filepick">
        <Upload />
        Add document
        <input
          type="file"
          accept=".jpg,.jpeg,.png,.pdf"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            if (!kind.trim() || file.size > 12000000)
              return message("Check the kind and file size.");
            try {
              await inspect(file);
            } catch {
              return message("Check file format, extension and contents.");
            }
            const id = crypto.randomUUID();
            await update({
              ...s,
              files: new Map(s.files).set(id, file),
              profile: {
                ...s.profile,
                documents: [
                  ...s.profile.documents,
                  { id, name: file.name, kind, mime: file.type as "image/png" },
                ],
              },
            });
          }}
        />
      </label>
    </>
  );
}
export function Rules({ s, update }: Props) {
  const rules = s.profile.rules;
  const change = (next: Profile["rules"]) =>
    update({ ...s, profile: { ...s.profile, rules: next } });
  return (
    <>
      <p>
        Remembered choices apply to the same section, subject, label and control
        type. Only paths are stored.
      </p>
      {rules.length === 0 ? (
        <h3>No saved mappings yet</h3>
      ) : (
        rules.map((r, i) => (
          <div className="row sub" key={r.key}>
            <label className="grow">
              {JSON.parse(r.key).filter(Boolean).join(" · ")}
              <select
                value={r.path}
                onChange={(e) =>
                  void change(
                    rules.map((x) =>
                      x === r ? { ...x, path: e.target.value } : x,
                    ),
                  )
                }
              >
                {catalog(s.profile).map((c) => (
                  <option key={c.path} value={c.path}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="icon"
              aria-label={"Forget mapping " + (i + 1)}
              onClick={() => void change(rules.filter((x) => x !== r))}
            >
              <Trash2 />
            </button>
          </div>
        ))
      )}
      {!!rules.length && (
        <button className="secondary" onClick={() => void change([])}>
          Clear all
        </button>
      )}
    </>
  );
}
export function Backup() {
  return (
    <button
      className="secondary"
      onClick={async () =>
        download(await backup(), "formsaathi-encrypted.json")
      }
    >
      <LockKeyhole />
      Export encrypted backup
    </button>
  );
}
