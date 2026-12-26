import {
  UserRound,
  MapPin,
  GraduationCap,
  Files,
  ShieldCheck,
  Contact,
} from "lucide-react";
import type { Item } from "../fixtures";
import { supported } from "../scanner/types";
export function Practice({
  items,
  alt,
  conditional,
}: {
  items: Item[];
  alt: boolean;
  conditional: boolean;
}) {
  const sections = Array.from(new Set(items.map((f) => f.section)));
  return (
    <>
      {sections.map((section) => {
        const Icon = /address/i.test(section)
          ? MapPin
          : /undergraduate|class/i.test(section)
            ? GraduationCap
            : /document/i.test(section)
              ? Files
              : /declar/i.test(section)
                ? ShieldCheck
                : /guardian/i.test(section)
                  ? Contact
                  : UserRound;
        return (
          <fieldset className="section" key={section}>
            <legend>
              <span>
                <Icon />
                {section}
              </span>
            </legend>
            <div className="grid2">
              {items
                .filter(
                  (f) =>
                    f.section === section && (!f.conditional || conditional),
                )
                .map((f) => {
                  const label = alt && f.alt ? f.alt : f.label;
                  const common = {
                    id: f.uid,
                    "data-section": section,
                    "data-original": f.original || f.uid,
                    "data-manual": f.unsupported,
                    "data-repeat": f.repeat,
                    name: f.name || undefined,
                    required: f.required,
                    placeholder: f.placeholder || undefined,
                    autoComplete: f.autocomplete || "off",
                    "aria-label": f.aria || undefined,
                    "aria-describedby": f.hint ? f.uid + "-hint" : undefined,
                  };
                  const title = (
                    <>
                      {label}
                      {f.required && <span className="req"> *</span>}
                    </>
                  );
                  return (
                    <div className={"field " + f.type} key={f.uid}>
                      {f.type !== "radio" && f.type !== "checkbox" && (
                        <label htmlFor={f.uid}>{title}</label>
                      )}
                      {f.type === "select" ? (
                        <select
                          {...common}
                          defaultValue={f.multiple ? [] : ""}
                          multiple={f.multiple}
                        >
                          <option value="" disabled>
                            Select an option
                          </option>
                          {f.options.map((o, i) => (
                            <option key={i} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      ) : f.type === "radio" ? (
                        <fieldset>
                          <legend>{title}</legend>
                          {f.options.map((o, i) => (
                            <label className="row" key={i}>
                              <input
                                {...common}
                                id={f.uid + "-" + i}
                                name={f.uid}
                                value={o.value}
                                type="radio"
                              />
                              {o.label}
                            </label>
                          ))}
                        </fieldset>
                      ) : f.type === "checkbox" ? (
                        <label className="row">
                          <input {...common} type="checkbox" />
                          {title}
                        </label>
                      ) : f.type === "textarea" ? (
                        <textarea
                          {...common}
                          minLength={+f.minlength || undefined}
                          maxLength={+f.maxlength || undefined}
                        />
                      ) : (
                        <input
                          {...common}
                          type={supported.includes(f.type) ? f.type : "text"}
                          min={f.min || undefined}
                          max={f.max || undefined}
                          step={f.step || undefined}
                          accept={f.accept || undefined}
                          multiple={f.multiple}
                          minLength={+f.minlength || undefined}
                          maxLength={f.maxlength ? +f.maxlength : undefined}
                          data-pattern={f.pattern || undefined}
                        />
                      )}
                      {f.hint && <small id={f.uid + "-hint"}>{f.hint}</small>}
                    </div>
                  );
                })}
            </div>
          </fieldset>
        );
      })}
    </>
  );
}
