import { cp, access, mkdir, copyFile } from "node:fs/promises";
const dest = "extension-build";
await access("packaged/content.js");
await access("dist/index.html");
await mkdir(dest);
await cp("dist", dest, { recursive: true });
for (const name of ["background.js", "manifest.json"])
  await copyFile("extension/" + name, dest + "/" + name);
await copyFile("packaged/content.js", dest + "/content.js");
console.log(
  "Load the extension-build directory as an unpacked Chrome extension.",
);
