import { getModelPreset } from "./constants";

type Version = { id: string; revision?: string | null };
export type CachedModel = Version & { urls: string[]; bytes: number | null; complete: boolean };

// Transformers.js uses the original Hub URL, including revision, as its Cache API key.
const cacheName = "transformers-cache";
const key = ({ id, revision }: Version) => `llame-model-files:${id}:${revision || "main"}`;
const prefix = ({ id, revision }: Version) =>
  `https://huggingface.co/${id}/resolve/${encodeURIComponent(revision || "main")}/`;

export function downloadEstimate(id: string, estimate?: string | null) {
  const size = getModelPreset(id)?.downloadSizeLabel ??
    (id === "Xenova/distilgpt2" ? "313MB" : estimate);
  return size?.replace(/(\d)([MG]B)/, "$1 $2") ?? null;
}

async function openCache() {
  if (!globalThis.caches || !(await caches.has(cacheName))) return null;
  return caches.open(cacheName);
}

function complete(model: Version, urls: string[]) {
  const saved = localStorage.getItem(key(model));
  if (!saved) return false;
  const manifest: unknown = JSON.parse(saved);
  return Array.isArray(manifest) && manifest.some(url => /\.onnx$/.test(url)) &&
    manifest.every(url => urls.includes(url));
}

export async function isCached(model: Version) {
  try {
    const cache = await openCache();
    return !!cache && complete(model, (await cache.keys()).map(request => request.url));
  } catch {
    return false;
  }
}

// Only mark a successful load, and only if all reported weight files were persisted.
export async function rememberLoad(model: Version, files: string[]) {
  try {
    const cache = await openCache();
    if (!cache) return;
    const base = prefix(model);
    const urls = (await cache.keys()).map(r => r.url).filter(url => url.startsWith(base));
    if (!urls.some(url => url.endsWith(".onnx")) ||
        files.some(file => file.includes(".onnx") && !urls.includes(base + file))) return;
    localStorage.setItem(key(model), JSON.stringify(urls));
  } catch {
    // Storage can be blocked even when inference works. Ask again on the next visit.
  }
}

export async function listCachedModels(): Promise<CachedModel[]> {
  const cache = await openCache();
  if (!cache) return [];
  const groups = new Map<string, CachedModel>();
  for (const request of await cache.keys()) {
    const match = /^https:\/\/huggingface\.co\/([^/]+\/[^/]+)\/resolve\/([^/]+)\/.+/.exec(request.url);
    if (!match) continue;
    const model = { id: match[1], revision: decodeURIComponent(match[2]) };
    const entry: CachedModel = groups.get(key(model)) ?? { ...model, urls: [], bytes: 0, complete: false };
    entry.urls.push(request.url);
    const response = await cache.match(request);
    const length = Number(response?.headers.get("content-length"));
    entry.bytes = entry.bytes !== null && length > 0 ? entry.bytes + length : null;
    entry.complete = complete(model, entry.urls);
    groups.set(key(model), entry);
  }
  return [...groups.values()];
}

export async function removeCachedModel(model: CachedModel) {
  const cache = await openCache();
  localStorage.removeItem(key(model));
  if (!cache) return;
  for (const url of model.urls) {
    if (url.startsWith(prefix(model))) await cache.delete(url);
  }
}
