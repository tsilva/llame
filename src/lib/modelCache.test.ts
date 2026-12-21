import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { downloadEstimate, isCached, listCachedModels, rememberLoad, removeCachedModel } from "./modelCache";
import { DEFAULT_MODEL } from "./constants";

const model = { id: "org/test", revision: "v1" };
const base = "https://huggingface.co/org/test/resolve/v1/";
const files = ["config.json", "onnx/model.onnx", "onnx/model.onnx_data"];
const urls = new Set<string>();

describe("downloaded model files", () => {
  beforeEach(() => {
    localStorage.clear();
    urls.clear();
    files.forEach(file => urls.add(base + file));
    vi.stubGlobal("caches", {
      has: async (name: string) => name === "transformers-cache",
      open: async () => ({
        keys: async () => [...urls].map(url => ({ url })),
        match: async () => ({ headers: new Headers({ "content-length": "123" }) }),
        delete: async (url: string) => urls.delete(url),
      }),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("only skips confirmation for complete, successfully loaded revisions", async () => {
    expect(await isCached(model)).toBe(false);
    await rememberLoad(model, files);
    expect(await isCached(model)).toBe(true);
    expect(await isCached({ ...model, revision: "v2" })).toBe(false);
    urls.delete(base + files[2]);
    expect(await isCached(model)).toBe(false);
    await rememberLoad(model, files);
    expect(await isCached(model)).toBe(false);
  });

  it("removes one revision without touching another revision, runtime or chat", async () => {
    const other = base.replace("v1", "v2") + files[1];
    const runtime = "https://example.com/runtime.wasm";
    urls.add(other);
    urls.add(runtime);
    localStorage.setItem("llame-active-conversation", "keep");
    await rememberLoad(model, files);
    const entries = await listCachedModels();
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ ...model, bytes: 369, complete: true });
    await removeCachedModel(entries[0]);
    expect([...urls]).toEqual([other, runtime]);
    expect(await isCached(model)).toBe(false);
    expect(localStorage.getItem("llame-active-conversation")).toBe("keep");
  });

  it("falls back safely without browser caching or a known estimate", async () => {
    vi.stubGlobal("caches", undefined);
    expect(await isCached(model)).toBe(false);
    expect(downloadEstimate(model.id)).toBeNull();
    expect(downloadEstimate(DEFAULT_MODEL)).toBe("1.1 GB");
    expect(downloadEstimate("Xenova/distilgpt2")).toBe("313 MB");
  });
});
