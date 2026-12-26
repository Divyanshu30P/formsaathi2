import Dexie, { type Table } from "dexie";
import { z } from "zod";
import { schema, type Session } from "./profile";
const record = z.object({ id: z.string(), iv: z.base64(), data: z.base64() });
const pack = z.object({
  version: z.literal(1),
  salt: z.base64(),
  records: z.array(record).min(1),
});
type Backup = z.infer<typeof pack>;
class Store extends Dexie {
  vault!: Table<Backup, number>;
  constructor() {
    super("FormSaathi");
    this.version(1).stores({ vault: "version" });
  }
}
const table = new Store().vault;
const enc = new TextEncoder();
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
function b64(a: Uint8Array) {
  let s = "";
  for (let i = 0; i < a.length; i += 16384)
    s += String.fromCharCode(...a.subarray(i, i + 16384));
  return btoa(s);
}
function bytes(s: string) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
async function derive(pass: string, salt = b64(random(16))) {
  if (pass.length < 10 || bytes(salt).length !== 16) throw Error();
  const base = await crypto.subtle.importKey(
    "raw",
    enc.encode(pass),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: bytes(salt), iterations: 600000, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  return { key, salt };
}
function params(id: string, iv: Uint8Array<ArrayBuffer>) {
  return {
    name: "AES-GCM",
    iv,
    additionalData: enc.encode("formsaathi:1:" + id),
  };
}
async function seal(s: Session) {
  const { key, salt } = s.secret!;
  async function encrypt(id: string, data: BufferSource) {
    const iv = random(12);
    return {
      id,
      iv: b64(iv),
      data: b64(
        new Uint8Array(await crypto.subtle.encrypt(params(id, iv), key, data)),
      ),
    };
  }
  const records = [
    await encrypt(
      "profile",
      enc.encode(JSON.stringify(schema.parse(s.profile))),
    ),
  ];
  for (const d of s.profile.documents)
    records.push(await encrypt(d.id, await s.files.get(d.id)!.arrayBuffer()));
  return { version: 1 as const, salt, records };
}
export async function save(s: Session) {
  if (s.secret) {
    const data = await seal(s);
    await table.db.transaction("rw", table, async () => {
      if ((await table.get(1))?.salt !== data.salt) throw Error();
      await table.put(data);
    });
  }
}
export const hasVault = async () => !!(await table.count());
export const remove = () => table.clear();
export const backup = async () =>
  new Blob([JSON.stringify(await table.get(1))], { type: "application/json" });
export async function create(s: Session, pass: string) {
  const session = { ...s, secret: await derive(pass) };
  await table.add(await seal(session));
  return session;
}
export async function unlock(pass: string, file?: File): Promise<Session> {
  const data = pack.parse(
    file ? JSON.parse(await file.text()) : await table.get(1),
  );
  const secret = await derive(pass, data.salt);
  async function decrypt(id: string) {
    const r = data.records.find((r) => r.id === id)!;
    if (bytes(r.iv).length !== 12) throw Error();
    return crypto.subtle.decrypt(
      params(id, bytes(r.iv)),
      secret.key,
      bytes(r.data),
    );
  }
  const profile = schema.parse(
    JSON.parse(new TextDecoder().decode(await decrypt("profile"))),
  );
  if (
    profile.documents.length + 1 !== data.records.length ||
    new Set(data.records.map((r) => r.id)).size !== data.records.length
  )
    throw Error();
  const files = new Map<string, File>();
  for (const d of profile.documents)
    files.set(d.id, new File([await decrypt(d.id)], d.name, { type: d.mime }));
  if (files.size !== profile.documents.length) throw Error();
  if (file) await table.put(data);
  return { secret, profile, files };
}
