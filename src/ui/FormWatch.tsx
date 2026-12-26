import { useEffect, useState } from "react";

const genres = ["Scholarships", "Jobs", "Admissions", "Exams", "Other"];
type Entry = { title: string; url: string; genre: string; deadline?: string };
const key = "formsaathi-public-watch-v1";
function read(): { genres: string[]; seen: string[] } {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "{}");
    return { genres: Array.isArray(data.genres) ? data.genres : [], seen: Array.isArray(data.seen) ? data.seen : [] };
  } catch { return { genres: [], seen: [] }; }
}
function webURL(value: string): string | null {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}
export function FormWatch() {
  const [saved, setSaved] = useState(read);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [alerts, setAlerts] = useState(0);
  const [message, setMessage] = useState("");
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(saved)); } catch { /* storage unavailable */ } }, [saved]);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch("/forms-feed.json", { cache: "no-store" });
        if (!response.ok) throw Error();
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw Error();
        const list: Entry[] = data.filter((x): x is Entry => x && typeof x.title === "string" && typeof x.url === "string" && genres.includes(x.genre) && !!webURL(x.url) && saved.genres.includes(x.genre));
        if (!active) return;
        setEntries(list);
        const fresh = list.filter(x => !saved.seen.includes(x.url));
        if (fresh.length) {
          setAlerts(n => n + fresh.length);
          setSaved(old => ({...old, seen: Array.from(new Set([...old.seen, ...fresh.map(x => x.url)])).slice(-2000)}));
        }
        setMessage("");
      } catch { if (active) setMessage("The forms feed could not be loaded."); }
    }
    void refresh();
    const timer = window.setInterval(refresh, 15 * 60 * 1000);
    return () => { active = false; clearInterval(timer); };
  }, [saved.genres, saved.seen]);
  return <section className="banner" style={{display:"block", marginTop: 24}}>
    <h2>Upcoming forms</h2>
    <p>Choose categories to follow. The site checks its published feed every 15 minutes while open.</p>
    {genres.map(g => <label key={g} style={{marginRight: 12}}><input type="checkbox" checked={saved.genres.includes(g)} onChange={e => setSaved(old => ({...old, genres: e.target.checked ? [...old.genres, g] : old.genres.filter(x => x !== g)}))} /> {g}</label>)}
    {message && <p role="status">{message}</p>}
    {alerts > 0 && <p role="status">{alerts} new entries found. <button className="link" onClick={() => setAlerts(0)}>Dismiss</button></p>}
    <ul>{entries.map(e => <li key={e.url}>{e.genre} · <a href={webURL(e.url) || undefined} target="_blank" rel="noreferrer">{e.title}</a>{typeof e.deadline === "string" && " · " + e.deadline}</li>)}</ul>
  </section>;
}
