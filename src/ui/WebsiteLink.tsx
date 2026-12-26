import { useState } from "react";
export function WebsiteLink() {
  const [url, setUrl] = useState(() => localStorage.getItem("formsaathi-site") || import.meta.env.VITE_APP_URL || "");
  const [draft, setDraft] = useState(url);
  const [error, setError] = useState("");
  function valid(value: string) {
    try { const parsed = new URL(value); return parsed.protocol === "https:" ? parsed.href : ""; } catch { return ""; }
  }
  return <section><h3>FormSaathi website</h3>
    {valid(url) && <p><a href={valid(url)} target="_blank" rel="noreferrer">Open FormSaathi website</a></p>}
    <form onSubmit={e => {
      e.preventDefault();
      const value = valid(draft);
      if (!value) { setError("Enter an HTTPS website address."); return; }
      localStorage.setItem("formsaathi-site", value); setUrl(value); setError("");
    }}>
      <label>Website URL <input type="url" required value={draft} onChange={e => setDraft(e.target.value)} /></label>{" "}
      <button className="secondary" type="submit">Save website</button>
    </form>
    {error && <p role="status">{error}</p>}
  </section>;
}
