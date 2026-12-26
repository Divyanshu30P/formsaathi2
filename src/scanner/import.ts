import { spec, type Spec } from "./types";
export function importHTML(source: string): Promise<Spec[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./import.worker.ts", import.meta.url), {
      type: "module",
    });
    const stop = () => {
      worker.terminate();
      clearTimeout(timeout);
    };
    const fail = () => {
      stop();
      reject(Error("No safe controls, or import exceeds limits."));
    };
    const timeout = setTimeout(fail, 4000);
    worker.onerror = fail;
    worker.onmessage = (e) => {
      const parsed = spec.array().min(1).max(200).safeParse(e.data);
      if (!parsed.success) return fail();
      stop();
      resolve(parsed.data);
    };
    worker.postMessage(source);
  });
}
