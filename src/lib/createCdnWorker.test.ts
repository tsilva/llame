import { afterEach, expect, it, vi } from "vitest";
import { createInferenceWorker } from "./createCdnWorker";

const hash = "a".repeat(64);
const url = `https://assets-llame.tsilva.eu/site-assets/${hash}/llame-inference/worker.js?v=${hash}`;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("rejects foreign, mismatched and unversioned worker URLs", () => {
  for (const value of ["", url.replace("assets-llame", "other"), url.slice(0, -1) + "f", url.split("?")[0]]) {
    vi.stubEnv("NEXT_PUBLIC_INFERENCE_URL", value);
    expect(() => createInferenceWorker()).toThrow("Missing or invalid inference module");
  }
});

it("uses a local module entry and revokes its object URL on startup", () => {
  const createObjectURL = vi.fn(() => "blob:https://llame.tsilva.eu/test");
  const revokeObjectURL = vi.fn();
  const worker = vi.fn(class {});
  vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
  vi.stubGlobal("Worker", worker);
  vi.stubEnv("NEXT_PUBLIC_INFERENCE_URL", url);
  createInferenceWorker();
  expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
  expect(worker).toHaveBeenCalledWith("blob:https://llame.tsilva.eu/test", { type: "module" });
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:https://llame.tsilva.eu/test");
});

it("revokes the local module URL even if the browser blocks worker startup", () => {
  const blobUrl = "blob:https://llame.tsilva.eu/blocked";
  const revokeObjectURL = vi.fn();
  vi.stubGlobal("URL", { createObjectURL: () => blobUrl, revokeObjectURL });
  vi.stubGlobal("Worker", class {
    constructor() {
      throw new DOMException("Worker blocked", "SecurityError");
    }
  });
  vi.stubEnv("NEXT_PUBLIC_INFERENCE_URL", url);

  expect(() => createInferenceWorker()).toThrow("Worker blocked");
  expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith(blobUrl);
});
