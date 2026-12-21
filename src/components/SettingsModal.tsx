"use client";

import { useDialog } from "@/hooks/useDialog";

import { useId } from "react";
import { GenerationParams, StorageStats } from "@/types";
import { PARAM_RANGES, SLIDER_CONFIGS } from "@/lib/constants";
import { X, Cpu, RotateCcw, HardDrive, SlidersHorizontal } from "lucide-react";
import { ModelStorage } from "./ModelStorage";
import { Tooltip } from "./Tooltip";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  params: GenerationParams;
  onChange: (params: GenerationParams) => void;
  defaultParams: GenerationParams;
  storageStats: StorageStats;
  isGenerating: boolean;
  chatBytes?: number;
  onRemoveModel?: (id: string) => void;
}

function SectionHeader({
  label,
  icon,
}: {
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <h3 className="flex items-center gap-2.5 font-semibold text-white">
      <span className="llame-tile size-8" aria-hidden="true">{icon}</span>
      {label}
    </h3>
  );
}

const explanations: Record<string, string> = {
  "Max tokens": "Limit the length of each reply.",
  Temperature: "Higher values make wording more varied.",
  "Top P": "Keep the most likely choices up to this combined probability.",
  "Min P": "Exclude choices below this fraction of the best probability.",
  "Top K": "Choose from at most this many likely next tokens.",
  "Repetition penalty": "Values above 1 discourage repeating earlier text.",
};

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <div className={`group space-y-2 ${disabled ? 'opacity-50' : ''}`}>
      <div className="flex flex-wrap justify-between gap-1 text-sm">
        <label htmlFor={id} className={`text-[#ccc] transition-colors duration-150 ${disabled ? '' : 'group-hover:text-[#b4b4b4]'}`}>
          {label}
        </label>
        <span className="font-mono text-[#62d7b4] tabular-nums">
          {Number.isInteger(step) ? value : value.toFixed(2)}
        </span>
      </div>
      <input
        id={id}
        aria-describedby={id + "-hint"}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        disabled={disabled}
        className="slider-industrial disabled:cursor-not-allowed"
        style={{ "--slider-fill": `${fill}%` } as React.CSSProperties}
      />
      <p className="text-xs leading-5 text-[#b4b4b4]" id={id + "-hint"}>{explanations[label]}</p>
    </div>
  );
}

export function SettingsModal({
  isOpen,
  onClose,
  params,
  onChange,
  defaultParams,
  storageStats,
  isGenerating,
  chatBytes,
  onRemoveModel,
}: SettingsModalProps) {
  const dialog = useDialog(isOpen);

  if (!isOpen) return null;

  const update = (key: keyof GenerationParams, value: number | boolean) => {
    onChange({ ...params, [key]: value });
  };

  return (
    <dialog ref={dialog} onCancel={onClose} aria-labelledby="settings-title"
      className="m-0 h-dvh w-screen max-h-none max-w-none text-inherit fixed inset-0 z-[100] flex items-center justify-center bg-black/45 backdrop-blur-sm animate-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="mx-3 min-w-0 w-full max-w-lg max-h-[92dvh] flex flex-col llame-surface animate-modal-enter">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <h2 id="settings-title" className="text-xl font-semibold tracking-tight text-white">Settings</h2>
          <Tooltip label="Close settings" align="end">
            <button
              onClick={onClose}
              className="rounded-full bg-white/5 p-2 text-[var(--secondary)] hover:bg-[#424242] hover:text-[#ececec] transition-colors duration-150"
              aria-label="Close settings"
            >
              <X size={20} />
            </button>
          </Tooltip>
        </div>

        <div className="space-y-6 overflow-y-auto flex-1 scrollbar-thin px-5 py-4">
          {/* RUNTIME section */}
          <div className="space-y-4">
            <SectionHeader label="Runtime" icon={<Cpu size={17} />} />

            {/* Sampling toggle card */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[var(--inset)] px-3.5 py-3">
              <div>
                <div className="text-sm text-[#b4b4b4]">Sampling</div>
                <div className="text-xs text-[#b4b4b4]">
                  {params.do_sample
                    ? "Vary the choice of the next word."
                    : "Always pick the most likely next word."}
                </div>
              </div>
              <button
                onClick={() => update("do_sample", !params.do_sample)}
                disabled={isGenerating}
                aria-pressed={params.do_sample}
                title={params.do_sample ? "Disable sampling" : "Enable sampling"}
                aria-label={params.do_sample ? "Disable sampling" : "Enable sampling"}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed ${
                  params.do_sample ? "bg-[#228956]" : "bg-[#55555a]"
                }`}
              >
                <span
                  className={`absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                    params.do_sample ? "left-[22px]" : "left-0.5"
                  }`}
                />
              </button>
            </div>
          </div>

          {/* INFERENCE section */}
          <div className="space-y-4">
            <SectionHeader label="Inference" icon={<SlidersHorizontal size={17} />} />

            {SLIDER_CONFIGS
              .filter((s) => !s.samplingOnly || params.do_sample)
              .map((s) => (
                <Slider
                  key={s.key}
                  label={s.label}
                  value={params[s.key] as number}
                  {...PARAM_RANGES[s.key]}
                  onChange={(v) => update(s.key, v)}
                  disabled={isGenerating}
                />
              ))}
          </div>

          {/* STORAGE section */}
          <div className="space-y-4">
            <SectionHeader label="Storage" icon={<HardDrive size={17} />} />

            <ModelStorage chatBytes={chatBytes ?? 0} disabled={isGenerating} onRemove={onRemoveModel} />
            {/* Storage usage bar */}
            {(() => {
              const storagePercent = Math.min(
                100,
                Math.round(
                  (storageStats.usedBytes / storageStats.quotaBytes) * 100
                )
              );
              const usedMB = (storageStats.usedBytes / 1024 / 1024).toFixed(1);
              const quotaMB = (storageStats.quotaBytes / 1024 / 1024).toFixed(
                0
              );
              return (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap justify-between gap-1 text-sm">
                    <span className="text-[var(--secondary)]">Site storage</span>
                    <span
                      className={`font-mono tabular-nums ${
                        storagePercent >= 80
                          ? "text-red-300"
                          : storagePercent >= 50
                            ? "text-[#f0ad4e]"
                            : "text-[var(--mint)]"
                      }`}
                    >
                      {usedMB} / {quotaMB} MB
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--inset)] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        storagePercent >= 80
                          ? "bg-[#dc3545]"
                          : storagePercent >= 50
                            ? "bg-[#f0ad4e]"
                            : "bg-[#54ce91]"
                      }`}
                      style={{
                        width: `${storagePercent}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })()}

          </div>

          {/* Footer */}
          <div className="space-y-3 pt-1">
            <button
              onClick={() => onChange(defaultParams)}
              disabled={isGenerating}
              title="Reset defaults"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/[0.06] px-3 py-3 text-sm text-white hover:bg-white/10 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RotateCcw size={17} />
              Reset defaults
            </button>

            {/* Git commit hash */}
            <div className="text-center">
              <span className="text-xs text-[#aaa] font-mono">
                {process.env.GIT_COMMIT_HASH}
              </span>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
