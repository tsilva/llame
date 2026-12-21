"use client";

import { ProgressInfo, TotalProgressInfo } from "@/types";
import { Sparkles, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";

interface ModelLoadingCardProps {
  progress: Map<string, ProgressInfo>;
  totalProgress: TotalProgressInfo | null;
  message: string;
  modelName: string;
  onCancel?: () => void;
  cached?: boolean;
}

export function ModelLoadingCard({
  progress,
  totalProgress,
  message,
  modelName,
  onCancel,
  cached,
}: ModelLoadingCardProps) {
  const [showDetails, setShowDetails] = useState(false);
  const entries = Array.from(progress.values());
  const normalizedProgress = entries.map(p => ({
    ...p,
    progress: clampPercent(p.total > 0
      ? (p.loaded / p.total) * 100
      : (p.progress <= 1 ? p.progress * 100 : p.progress)),
  }));
  const hasOverallProgress = totalProgress !== null && totalProgress.total > 0;
  const loadedBytes = hasOverallProgress ? totalProgress.loaded : 0;
  const totalBytes = hasOverallProgress ? totalProgress.total : 0;
  const overallPercent = hasOverallProgress ? clampPercent((loadedBytes / totalBytes) * 100) : 0;

  const preparing = cached || /warm/i.test(message) || (hasOverallProgress && loadedBytes >= totalBytes && entries.some(entry => entry.file.includes(".onnx")));
  const displayModelName = modelName.split("/").pop() || modelName;

  return (
    <div className="flex gap-3 animate-fade-in" role="status" aria-live="polite">
      {/* Avatar */}
      <div className="mt-1 flex-shrink-0 flex h-7 w-7 items-center justify-center rounded-full bg-[#10a37f]">
        <Sparkles size={14} className="text-white" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="rounded-2xl border border-white/[0.08] bg-[#2f2f2f] p-3 sm:p-4 max-w-md">
          {/* Header */}
          <div className="flex items-center gap-2 mb-3">
            <Loader2 size={16} className="text-[#10a37f] animate-spin" />
            <span className="text-sm font-medium text-[#ececec]">
              {preparing ? "Preparing model" : "Loading"} · {displayModelName}
            </span>
            {onCancel && <button className="ml-auto rounded-lg border border-white/20 px-3 py-2 text-sm text-white hover:bg-white/10" onClick={onCancel}>Cancel</button>}
          </div>

          {/* Message */}
          <div className="text-xs text-[#8e8e8e] mb-3">{preparing ? "Getting ready to respond on your device…" : message}</div>

          {!preparing && entries.length > 0 && (
            <>
              {/* Overall progress */}
              {hasOverallProgress && (
                <div className="mb-3">
                  <div className="mb-1 flex justify-between text-xs text-[#8e8e8e]">
                    <span>Download</span>
                    <span>{overallPercent.toFixed(0)}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full bg-[#10a37f] transition-all duration-200"
                      style={{ width: `${overallPercent}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Expand/collapse toggle */}
              <button
                onClick={() => setShowDetails(!showDetails)}
                aria-expanded={showDetails}
                title={showDetails ? "Hide download details" : "Show download details"}
                className="flex items-center gap-1 text-xs text-[#8e8e8e] hover:text-[#ececec] transition-colors mb-2"
              >
                {showDetails ? (
                  <>
                    <ChevronUp size={14} />
                    <span>Hide details</span>
                  </>
                ) : (
                  <>
                    <ChevronDown size={14} />
                    <span>Show details ({entries.length} files)</span>
                  </>
                )}
              </button>

              {/* Individual file progress */}
              {showDetails && (
                <div className="space-y-1.5 max-h-[120px] overflow-y-auto overflow-x-hidden mb-2">
                  {normalizedProgress.map((p) => (
                    <div key={p.file} className="text-xs">
                      <div className="mb-0.5 flex justify-between text-[#8e8e8e]">
                        <span className="max-w-[140px] sm:max-w-[200px] truncate">{p.file}</span>
                        <span>{p.progress.toFixed(0)}%</span>
                      </div>
                      <div className="h-1 overflow-hidden rounded-full bg-white/5">
                        <div
                          className="h-full rounded-full bg-[#10a37f]/60 transition-all duration-200"
                          style={{ width: `${p.progress}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Total size */}
              {hasOverallProgress && (
                <div className="text-center text-xs text-[#8e8e8e]">
                  {formatBytes(loadedBytes)} / {formatBytes(totalBytes)}
                </div>
              )}
            </>
          )}

          {!preparing && entries.length === 0 && (
            <div className="flex items-center gap-2 text-xs text-[#8e8e8e]">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#10a37f] border-t-transparent" />
              <span>Preparing download...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function clampPercent(percent: number): number {
  if (!Number.isFinite(percent)) return 0;
  return Math.min(100, Math.max(0, percent));
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
