import { useEffect, useState } from "react";
import { CachedModel, listCachedModels, removeCachedModel } from "@/lib/modelCache";
import { getModelDisplayName } from "@/lib/constants";

const formatSize = (bytes: number) => bytes < 1024 ** 2
  ? `${Math.ceil(bytes / 1024)} KB`
  : `${(bytes / 1024 ** 2).toFixed(1)} MB`;

export function ModelStorage({ chatBytes, disabled, onRemove }: {
  chatBytes: number;
  disabled: boolean;
  onRemove?: (id: string) => void;
}) {
  const [models, setModels] = useState<CachedModel[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    listCachedModels().then(setModels).catch(() => setError("Cannot read the model cache."));
  }, []);

  async function remove(model: CachedModel) {
    setBusy(true);
    setError("");
    try {
      await removeCachedModel(model);
      onRemove?.(model.id);
      setModels(await listCachedModels());
    } catch {
      setError("Could not remove all files. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 text-sm text-[#ddd]">
      <div className="flex flex-wrap justify-between gap-1"><span>Chats and images</span><span>{formatSize(chatBytes)}</span></div>
      <p>Downloaded models</p>
      <p className="text-xs text-[#bbb]">Removing files keeps your chats. You’ll need to download the model again to use it.</p>
      {error && <p role="alert">{error}</p>}
      {!error && !models && <p role="status">Checking files…</p>}
      {models?.length === 0 && <p className="rounded-xl bg-[var(--inset)] p-3 text-sm text-[var(--secondary)]">No models saved on this device.</p>}
      {models?.map(model => (
        <div key={model.urls[0]} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--inset)] p-3">
          <div className="min-w-0 flex-1 wrap-anywhere">
            <p>{getModelDisplayName(model.id)}</p>
            <p className="text-xs text-[#bbb]">{model.id} · {model.revision?.slice(0, 8)}</p>
            <p className="text-xs text-[#bbb]">{model.bytes === null ? "Size unknown" : formatSize(model.bytes)}{!model.complete && " · Unverified files"}</p>
          </div>
          <button disabled={disabled || busy} className="rounded-lg border border-white/15 p-2 text-xs hover:bg-white/10 disabled:opacity-50"
            aria-label={`Remove ${model.id} ${model.revision}`} onClick={() => void remove(model)}>Remove</button>
        </div>
      ))}
    </div>
  );
}
