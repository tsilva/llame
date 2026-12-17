// A worker entry must share the document origin. Import the build-pinned
// module from a short-lived local bootstrap instead of a cross-origin Worker URL.
export function createInferenceWorker() {
  const moduleUrl = process.env.NEXT_PUBLIC_INFERENCE_URL;
  if (!moduleUrl || !/^https:\/\/assets-llame\.tsilva\.eu\/site-assets\/([a-f0-9]{64})\/llame-inference\/worker\.js\?v=\1$/.test(moduleUrl)) {
    throw new Error("Missing or invalid inference module");
  }
  // A user can select a model while the module is in flight. Replay those
  // messages in order once the real handler has registered.
  const source = `
    const pending = [];
    const hold = event => pending.push(event.data);
    self.addEventListener("message", hold);
    import(${JSON.stringify(moduleUrl)}).then(() => {
      self.removeEventListener("message", hold);
      for (const data of pending) self.dispatchEvent(new MessageEvent("message", { data }));
      pending.length = 0;
    }).catch(() => {
      self.removeEventListener("message", hold);
      pending.length = 0;
      self.postMessage({ status: "error", stage: "load", code: "NETWORK_ERROR", modelId: null, revision: null, device: null,
        error: "Could not load the inference worker. Reload to try again." });
    });
  `;
  const blob = new Blob([source], { type: "text/javascript" });
  const url = URL.createObjectURL(blob);
  try {
    return new Worker(url, { type: "module" });
  } finally {
    URL.revokeObjectURL(url);
  }
}
