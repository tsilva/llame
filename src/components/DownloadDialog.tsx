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
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-white/10 bg-[#2f2f2f] p-5 text-[#ececec] shadow-xl backdrop:bg-black/65">
      <Download className="mb-4 text-[#62d7b4]" />
      <h2 id="download-title" className="text-lg font-semibold wrap-anywhere">Download {getModelDisplayName(modelId)}?</h2>
      <p className="mt-2 text-sm leading-6 text-[#ccc]" id="download-info">
        {size ? `About ${size} from Hugging Face.` : "Size unknown. This download could be several GB."} Your browser can reuse saved files. Your message stays on this device.
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-2 text-sm font-medium">
        <button onClick={onCancel} className="rounded-xl px-3 py-3 hover:bg-white/10">Cancel</button>
        <button onClick={onConfirm} className="rounded-xl bg-[#10a37f] px-4 py-3 text-[#081412] hover:bg-[#14b38c]">Download and send</button>
      </div>
    </dialog>
  );
}
