import { useDialog } from "@/hooks/useDialog";
import { getModelDisplayName } from "@/lib/constants";
import { Download } from "lucide-react";

export function DownloadDialog({ modelId, size, onCancel, onConfirm }: {
  modelId: string;
  size: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useDialog(true);
  return (
    <dialog ref={ref} onCancel={onCancel} aria-labelledby="download-title" aria-describedby="download-info"
      className="m-auto w-[calc(100%-2rem)] max-w-sm llame-surface p-6 text-[#ececec] backdrop:bg-black/60 backdrop:backdrop-blur-sm">
      <span className="llame-tile mb-4 size-12"><Download aria-hidden="true" /></span>
      <h2 id="download-title" className="text-xl font-semibold tracking-tight wrap-anywhere">Download {getModelDisplayName(modelId)}?</h2>
      <p className="mt-2 text-sm leading-6 text-[#ccc]" id="download-info">
        {size ? `About ${size} from Hugging Face.` : "Size unknown. This download could be several GB."} Your browser can reuse saved files. Your message stays on this device.
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-2 text-sm font-medium">
        <button onClick={onCancel} className="rounded-xl px-3 py-3 hover:bg-white/10">Cancel</button>
        <button onClick={onConfirm} className="llame-primary px-4 py-3">Download and send</button>
      </div>
    </dialog>
  );
}
