"use client";

import { useState, useRef, useEffect } from "react";
import { BadgeX, ChevronDown, Check } from "lucide-react";
import { getBrokenModel } from "@/config/verifiedModels";
import { DEFAULT_MODEL, getModelDisplayName, MODEL_PRESETS, ModelPreset } from "@/lib/constants";
import { getModelInteractionLabel } from "@/lib/modelInteraction";
import { ModelInteractionMode, ModelSelection } from "@/types";
import { Tooltip } from "./Tooltip";

interface ModelSelectorProps {
  isLoading: boolean;
  loadedModel: string | null;
  loadedPrecision: string | null;
  webgpuSupported: boolean | null;
  model: ModelSelection;
  interactionMode: ModelInteractionMode;
  onModelChange: (model: ModelSelection) => void;
  onOpenModelBrowser: () => void;
  isGenerating: boolean;
}

function presetToSelection(preset: ModelPreset): ModelSelection {
  return {
    id: preset.id,
    revision: preset.revision ?? null,
    supportsImages: preset.supportsImages ?? null,
    recommendedDevice: preset.recommendedDevice,
    supportTier: preset.supportTier,
    interactionMode: preset.interactionMode ?? "chat",
  };
}

export function ModelSelector({
  isLoading,
  loadedModel,
  loadedPrecision,
  webgpuSupported,
  model,
  interactionMode,
  onModelChange,
  onOpenModelBrowser,
  isGenerating,
}: ModelSelectorProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const ref = useRef<HTMLDivElement>(null);

  function closeMenu() {
    setOpen(false);
    trigger.current?.focus();
  }

  useEffect(() => {
    if (open) {
      const current = ref.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]');
      (current ?? ref.current?.querySelector<HTMLButtonElement>('[role="menuitemradio"]'))?.focus();
    }
  }, [open]);

  const isModelReady = loadedModel !== null && !isLoading;
  const disabled = isLoading || isGenerating;

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenu();
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const displayModel = isLoading
    ? "Loading..."
    : getModelDisplayName(model.id) || getModelDisplayName(loadedModel || "") || "Qwen3.5 0.8B";

  const runtimeLabel = webgpuSupported === null
    ? "Checking..."
    : webgpuSupported
      ? "WebGPU"
      : "WebGPU unavailable";
  const interactionLabel = getModelInteractionLabel(interactionMode);

  return (
    <div className="relative min-w-0 [&>span]:max-w-full" ref={ref}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        if (!open) return setOpen(true);
        const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]'));
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 :
          (current + (event.key === "ArrowUp" ? -1 : 1) + items.length) % items.length;
        items[next]?.focus();
      }}>
      <Tooltip label="Select model" side="bottom" align="start">
        <button
          ref={trigger}
          onClick={() => !disabled && setOpen(!open)}
          disabled={disabled}
          aria-haspopup="menu"
          aria-expanded={open}
          className="flex min-w-0 max-w-full items-center gap-2 rounded-lg px-2 py-2.5 text-sm xl:text-base 2xl:text-lg text-[#f5f5f7] hover:bg-[#2f2f2f] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span
            className={`inline-block size-2 xl:size-3 shrink-0 rounded-full ${
              isLoading
                ? "bg-amber-400 animate-pulse"
                : isModelReady
                  ? "bg-[#10a37f]"
                  : "bg-[#8e8e8e]"
            }`}
          />
          <span className="min-w-0 max-w-[190px] truncate font-medium">
            {displayModel}
          </span>
          {loadedPrecision && !isLoading && (
            <span className="hidden lg:inline whitespace-nowrap text-sm 2xl:text-lg text-[#c5c5ca] ml-1">
              · {loadedPrecision}
            </span>
          )}
          {interactionMode === "completion" && !isLoading && (
            <span className="hidden lg:inline whitespace-nowrap text-sm 2xl:text-lg text-[#c5c5ca] ml-1">
              · {interactionLabel}
            </span>
          )}
          <span className="hidden lg:inline whitespace-nowrap text-sm 2xl:text-lg text-[#c5c5ca] ml-1">
            · {runtimeLabel}
          </span>
          <ChevronDown size={14} className={`shrink-0 text-[#aaa] ml-0.5 transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
        </button>
      </Tooltip>

      {open && (
        <div className="fixed inset-x-3 top-14 z-50 mt-1 max-h-[calc(100dvh-5rem)] overflow-y-auto md:absolute md:inset-x-auto md:left-0 md:top-full md:w-[360px] llame-surface p-2 animate-fade-in" role="menu">
          {[...MODEL_PRESETS].sort((a,b) => Number(b.id === DEFAULT_MODEL) - Number(a.id === DEFAULT_MODEL)).map((preset) => (
            <PresetMenuItem
              key={preset.id}
              preset={preset}
              selected={preset.id === model.id}
              onSelect={() => {
                onModelChange(presetToSelection(preset));
                closeMenu();
              }}
            />
          ))}
          <div className="my-1 border-t border-white/[0.08]" />
          <button
            onClick={() => {
              closeMenu();
              onOpenModelBrowser();
            }}
            role="menuitem"
            title="Browse more models"
            className="flex w-full items-center gap-2 rounded-xl px-3 py-3 text-sm font-medium text-[var(--mint)] hover:bg-white/10 transition-colors"
          >
            <span className="w-[14px]" />
            <span>More models…</span>
          </button>
        </div>
      )}
    </div>
  );
}

function PresetMenuItem({
  preset,
  selected,
  onSelect,
}: {
  preset: ModelPreset;
  selected: boolean;
  onSelect: () => void;
}) {
  const brokenModel = getBrokenModel(preset.id);

  return (
    <button
      onClick={onSelect}
      role="menuitemradio"
      aria-checked={selected}
      title={`Use ${preset.label}`}
      className="flex w-full items-start gap-2 rounded-xl px-3 py-2.5 text-left text-[0.9375rem] text-white aria-checked:bg-white/[0.06] hover:bg-white/10 focus-visible:-outline-offset-2 transition-colors"
    >
      <Check size={14} className={`mt-0.5 shrink-0 ${selected ? "text-[var(--mint)]" : "invisible"}`} />
      <span className="min-w-0">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="truncate">{preset.label}</span>
          {preset.id === DEFAULT_MODEL && <span className="text-xs text-[var(--mint)]">Recommended</span>}
          {brokenModel && (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-red-400/25 bg-red-500/10 px-1.5 py-0.5 text-[10px] font-medium text-red-200"
              title={brokenModel.reason}
            >
              <BadgeX size={10} className="shrink-0" />
              Broken
            </span>
          )}
        </span>
        <span className="block truncate text-xs text-[#bbb]">
          {preset.supportsImages ? "Chat with images" : getModelInteractionLabel(preset.interactionMode ?? "chat")} · ≈ {preset.downloadSizeLabel}
        </span>
      </span>
    </button>
  );
}
