export function createInferenceWorker() {
  return new Worker(new URL("../workers/inference.worker.ts", import.meta.url), { type: "module" });
}
