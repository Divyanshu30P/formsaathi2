import { env, pipeline } from "@huggingface/transformers";
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.useBrowserCache = false;
env.localModelPath = self.location.origin + "/models/";
const wasm = env.backends.onnx.wasm!;
wasm.wasmPaths = self.location.origin + "/ort/";
wasm.numThreads = 1;
const rev = "2c4055b12046f11709e9df2c122e59ffbdc2f900";
const cache = new Map<string, number[]>();
async function start() {
  const ready = await (await fetch("/models/ready.json")).json();
  if (ready.rev !== rev) throw Error();
  const model = await pipeline(
    "feature-extraction",
    "Xenova/paraphrase-multilingual-MiniLM-L12-v2",
    { dtype: "q8", device: "wasm", local_files_only: true },
  );
  const encode = async (texts: string[]) => {
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += 8)
      out.push(
        ...(
          await model(texts.slice(i, i + 8), {
            pooling: "mean",
            normalize: true,
          })
        ).tolist(),
      );
    return out;
  };
  await encode(["form label"]);
  let queue = Promise.resolve();
  self.onmessage = ({
    data: { id, labels, concepts },
  }: MessageEvent<{ id: number; labels: string[]; concepts: string[] }>) => {
    queue = queue
      .then(async () => {
        const keys = concepts.map((x) => rev + "|1|" + x);
        const missing = concepts.filter((_, i) => !cache.has(keys[i]));
        const vectors = await encode(missing);
        missing.forEach((s, i) => cache.set(rev + "|1|" + s, vectors[i]));
        const queries = await encode(labels);
        self.postMessage({
          id,
          scores: queries.map((q) =>
            keys.map((k) => cache.get(k)!.reduce((a, x, i) => a + x * q[i], 0)),
          ),
        });
      })
      .catch(() => {
        self.postMessage({ id, error: true });
      });
  };
  self.postMessage({ ready: true });
}
start().catch(() => self.postMessage({ error: true }));
