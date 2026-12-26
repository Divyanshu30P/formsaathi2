import { mkdir, copyFile, stat, writeFile, rename } from "node:fs/promises";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const id = "Xenova/paraphrase-multilingual-MiniLM-L12-v2",
  rev = "2c4055b12046f11709e9df2c122e59ffbdc2f900";
const hashes = {
  "config.json":
    "05b570bff786faa5c4604152aa16f19f77ed6dfc31e47dd0f3dd987078693ac7",
  "tokenizer.json":
    "b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441",
  "tokenizer_config.json":
    "3f5961b9ac86288cccdb97f32fb848d6187c78e1603958c53f3ea1f296b7d8a2",
  "onnx/model_quantized.onnx":
    "66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc",
};
async function valid(path, name) {
  return (
    createHash("sha256")
      .update(await readFile(path))
      .digest("hex") === hashes[name]
  );
}
const dir = "public/models/" + id;
await mkdir(dir + "/onnx", { recursive: true });
await mkdir("public/ort", { recursive: true });
await Promise.all(
  [
    "config.json",
    "tokenizer_config.json",
    "tokenizer.json",
    "onnx/model_quantized.onnx",
  ].map(async (name) => {
    const path = dir + "/" + name;
    if (await valid(path, name).catch(() => false)) return;
    await promisify(execFile)("curl", [
      "--fail",
      "--silent",
      "--show-error",
      "--location",
      "--retry",
      "2",
      "-o",
      path + ".tmp",
      "https://huggingface.co/" + id + "/resolve/" + rev + "/" + name,
    ]);
    if (!(await valid(path + ".tmp", name))) throw Error("Incomplete " + name);
    await rename(path + ".tmp", path);
    console.log("Prepared", name);
  }),
);
for (const suffix of ["wasm", "mjs"]) {
  const file = "ort-wasm-simd-threaded.jsep." + suffix;
  await copyFile(
    "node_modules/onnxruntime-web/dist/" + file,
    "public/ort/" + file,
  );
}
await writeFile("public/models/ready.json", JSON.stringify({ id, rev }));
