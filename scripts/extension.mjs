import { build } from "esbuild";
import { cp, mkdir, copyFile, rm } from "node:fs/promises";
const dir = "extension-build";
await rm(dir, { recursive: true, force: true });
await mkdir(dir);
await cp(process.env.WEB_BUILD || "dist", dir, { recursive: true });
for (const file of ["background.js", "manifest.json"])
  await copyFile("extension/" + file, dir + "/" + file);
await build({
  entryPoints: ["extension/content.ts"],
  bundle: true,
  format: "iife",
  outfile: dir + "/content.js",
  minify: true,
  footer: { js: "location.origin;" },
});
