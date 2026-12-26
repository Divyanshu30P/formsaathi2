import type { Target } from "../scanner/types";
const types: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  pdf: "application/pdf",
};
const ext = (s: string) => s.toLowerCase().replace(/^.*[./]/, "");
export function constraints(d: Pick<Target, "accept" | "label" | "hint">) {
  const s = (d.label + " " + d.hint).toLowerCase().replace(/,/g, " ");
  const accepts = d.accept
    .toLowerCase()
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const mentioned = [...s.matchAll(/\b(jpe?g|png|pdf)\b/g)].map(
    (m) => types[m[1]],
  );
  const allowed = [...new Set(Object.values(types))].filter(
    (t) =>
      (!accepts.length ||
        accepts.some(
          (x) =>
            x === t ||
            types[ext(x)] === t ||
            (x === "image/*" && t.startsWith("image/")),
        )) &&
      (!mentioned.length || mentioned.includes(t)),
  );
  let min = 0,
    max = Infinity;
  for (const m of s.matchAll(
    /(?:(\d+(?:\.\d+)?)\s*(?:[km]i?b)?\s*[-–—]\s*)?(\d+(?:\.\d+)?)\s*(kib|mib|kb|mb|bytes?|b)\b/g,
  )) {
    const unit =
      (
        { kb: 1000, mb: 1000000, kib: 1024, mib: 1048576 } as Record<
          string,
          number
        >
      )[m[3]] || 1;
    const pre = s.slice(Math.max(0, m.index! - 28), m.index);
    if (m[1]) min = Math.max(min, +m[1] * unit);
    if (/(min(?:imum)?|at least|>=)\s*$/.test(pre))
      min = Math.max(min, +m[2] * unit);
    else
      max = Math.min(
        max,
        Math.ceil(+m[2] * unit) -
          Number(/(under|below|less than|<)\s*$/.test(pre)),
      );
  }
  const dims = s.match(/(\d+)\s*(?:px)?\s*[×x*]\s*(\d+)\s*(?:pixels|px)?\b/);
  const w = +(dims?.[1] || 0),
    h = +(dims?.[2] || 0);
  if (
    !allowed.length ||
    min > max ||
    w * h > 16000000 ||
    w > 8192 ||
    h > 8192 ||
    !!w !== !!h ||
    /webp|\.gif|(?:\d)\s*(?:cm|dpi)\b/.test(s) ||
    (!dims && /\d\s*px\b/.test(s))
  )
    throw Error("Conflicting or unsupported file requirements.");
  return { allowed, min, max, w, h };
}
export async function inspect(file: File) {
  const a = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const mime = String.fromCharCode(...a).startsWith("%PDF-")
    ? "application/pdf"
    : a[0] === 255 && a[1] === 216 && a[2] === 255
      ? "image/jpeg"
      : a.join(",") === "137,80,78,71,13,10,26,10"
        ? "image/png"
        : "";
  if (!mime || file.type !== mime || types[ext(file.name)] !== mime)
    throw Error("File type, header and extension must agree.");
  if (
    mime === "application/pdf" &&
    !(await file.slice(-2048).text()).includes("%%EOF")
  )
    throw Error("Incomplete PDF.");
  return mime;
}
export async function prepare(file: File, d: Target) {
  const { min, max, allowed, w, h } = constraints(d),
    mime = await inspect(file);
  const fits = (b: Blob) =>
    b.size >= min && b.size <= max && allowed.includes(b.type);
  if (mime === "application/pdf") {
    if (!fits(file) || w)
      throw Error("Supply a compliant PDF. The original was left unchanged.");
    return file;
  }
  const type = allowed.includes(mime)
    ? mime
    : allowed.find((t) => t.startsWith("image/"));
  if (!type) throw Error("Provide a compatible document.");
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    if (img.width * img.height > 36000000)
      throw Error("Please use an image below 36 MP.");
    if (fits(file) && (!w || (w === img.width && h === img.height)))
      return file;
    if (w && Math.min(w / img.width, h / img.height) > 1)
      throw Error("Please provide a higher resolution image.");
    const canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d")!;
    for (let i = 0; i < (w ? 1 : 10); i++) {
      canvas.width = w || Math.round(img.width * 0.83 ** i);
      canvas.height = h || Math.round(img.height * 0.83 ** i);
      if (i > 0 && Math.min(canvas.width, canvas.height) < 160) break;
      const scale = Math.min(
        canvas.width / img.width,
        canvas.height / img.height,
      );
      const x = img.width * scale,
        y = img.height * scale;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, (canvas.width - x) / 2, (canvas.height - y) / 2, x, y);
      for (const q of type === "image/jpeg"
        ? [0.96, 0.91, 0.85, 0.78, 0.7]
        : [1]) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, type, q),
        );
        if (blob && fits(blob)) {
          const copy = new File(
            [blob],
            "prepared." + (type === "image/jpeg" ? "jpg" : "png"),
            { type },
          );
          await inspect(copy);
          const actual = await createImageBitmap(copy);
          const ok =
            actual.width === canvas.width && actual.height === canvas.height;
          actual.close();
          if (ok) return copy;
        }
      }
    }
    throw Error(
      "Cannot meet the size limits without excessive compression. Choose another file.",
    );
  } finally {
    img.close();
  }
}
const downloads = new Set<string>();
export function revokeDownloads() {
  for (const url of downloads) URL.revokeObjectURL(url);
  downloads.clear();
}
export function download(blob: Blob, name: string) {
  const a = document.createElement("a"),
    url = URL.createObjectURL(blob);
  downloads.add(url);
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    downloads.delete(url);
  }, 30000);
}
