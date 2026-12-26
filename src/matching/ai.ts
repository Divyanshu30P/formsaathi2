export type Embeddings = (
  labels: string[],
  concepts: string[],
) => Promise<number[][]>;
export function localAI(status: (s: string) => void) {
  const worker = new Worker(new URL("./ai.worker.ts", import.meta.url), {
    type: "module",
  });
  let n = 0,
    ready = false;
  const pending = new Map<number, (s: number[][]) => void>();
  const stop = () => {
    worker.terminate();
    ready = false;
    pending.forEach((resolve) => resolve([]));
    pending.clear();
  };
  const fail = () => {
    stop();
    status("Rules only");
  };
  worker.onerror = fail;
  worker.onmessage = ({ data }) => {
    if (data.ready) {
      ready = true;
      status("Local AI ready");
    } else if (data.error) fail();
    else {
      pending.get(data.id)?.(data.scores);
      pending.delete(data.id);
    }
  };
  const encode: Embeddings = (labels, concepts) =>
    new Promise((resolve) => {
      if (!ready) return resolve([]);
      const timeout = window.setTimeout(fail, 30000);
      pending.set(++n, scores => {
        window.clearTimeout(timeout);
        resolve(scores);
      });
      worker.postMessage({ id: n, labels, concepts });
    });
  return { encode, stop };
}
