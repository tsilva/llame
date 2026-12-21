"use client";

import { downloadEstimate } from "@/lib/modelCache";
import { useDialog } from "@/hooks/useDialog";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ExternalLink, Info, Loader2, Search, SlidersHorizontal, X } from "lucide-react";
import { getBrokenModel, getVerifiedModel } from "@/config/verifiedModels";
import { formatDownloadSizeLabel, getModelPreset, getModelSelection, MODEL_PRESETS } from "@/lib/constants";
import { getModelChatFormatLabel, getModelInteractionLabel } from "@/lib/modelInteraction";
import { InferenceDevice, ModelSelection } from "@/types";
import {
  assessModelCompatibility,
  CompatibilityContext,
  DiscoveredModel,
  ModelBrowserSort,
  parseParameterCountB,
  searchBrowserReadyModels,
} from "@/lib/modelBrowser";

interface ModelBrowserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectModel: (model: ModelSelection, estimate?: string | null) => void;
  currentModelId: string;
  device: InferenceDevice;
  webgpuSupported: boolean | null;
  disabled?: boolean;
}

const SORT_OPTIONS: { value: ModelBrowserSort; label: string }[] = [
  { value: "relevance", label: "Relevance" },
  { value: "downloads", label: "Top downloads" },
  { value: "recency", label: "Most recent" },
];

function formatCompactNumber(value: number) {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function formatDateLabel(value: string | null) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(parsed);
}

function mergeModels(existing: DiscoveredModel[], incoming: DiscoveredModel[]) {
  const seen = new Set(existing.map((model) => model.id));
  return [...existing, ...incoming.filter((model) => !seen.has(model.id))];
}

function parseModelDate(value: string | null) {
  if (!value) return 0;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function getRelevanceScore(model: DiscoveredModel) {
  const downloadsScore = Math.log10(model.downloads + 1) * 100;
  const likesScore = Math.log10(model.likes + 1) * 18;
  const modifiedAt = parseModelDate(model.lastModified);
  const ageDays = modifiedAt > 0
    ? (Date.now() - modifiedAt) / (1000 * 60 * 60 * 24)
    : 3650;
  const freshnessScore = Math.max(0, 26 - Math.min(ageDays, 365) / 18);

  return downloadsScore + likesScore + freshnessScore;
}

function compareModels(sortBy: ModelBrowserSort, left: DiscoveredModel, right: DiscoveredModel) {
  if (sortBy === "recency") {
    return parseModelDate(right.lastModified) - parseModelDate(left.lastModified);
  }

  if (sortBy === "relevance") {
    return getRelevanceScore(right) - getRelevanceScore(left);
  }

  return right.downloads - left.downloads;
}

type PickerModel = Pick<DiscoveredModel,
  "id" | "name" | "parameterCountB" | "estimatedDownloadGb" | "isVisionModel"
> & {
  selection: ModelSelection;
  hub?: DiscoveredModel;
};

const picks: PickerModel[] = MODEL_PRESETS.map(preset => ({
  id: preset.id,
  name: preset.label,
  parameterCountB: parseParameterCountB(preset.parameterCountLabel),
  estimatedDownloadGb: parseFloat(preset.downloadSizeLabel) / (preset.downloadSizeLabel.endsWith("MB") ? 1024 : 1),
  isVisionModel: !!preset.supportsImages,
  selection: getModelSelection(preset.id),
}));

function hubResult(hub: DiscoveredModel): PickerModel {
  const preset = picks.find(pick => pick.id === hub.id);
  if (preset) return { ...preset, hub };
  return {
    ...hub,
    hub,
    selection: getModelSelection(hub.id, {
      revision: hub.revision,
      supportsImages: hub.isVisionModel,
      interactionMode: hub.interactionMode,
      chatFormat: hub.chatFormat,
    }),
  };
}

function ModelRow({ model, context, active, onSelectModel, disabled }: {
  model: PickerModel;
  context: CompatibilityContext;
  active: boolean;
} & Pick<ModelBrowserModalProps, "onSelectModel" | "disabled">) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const { id, name, selection, hub } = model;
  const preset = getModelPreset(id);
  const verified = getVerifiedModel(id);
  const broken = getBrokenModel(id);
  const fit = assessModelCompatibility(model, context);
  const size = downloadEstimate(id, formatDownloadSizeLabel(model.estimatedDownloadGb));
  const mode = model.isVisionModel ? "Chat with images" : getModelInteractionLabel(selection.interactionMode);
  const limitedMemory = context.webgpuSupported && fit.label === "Unlikely";
  const recommended = preset?.lightweight && verified && !broken && context.webgpuSupported && !limitedMemory;
  let subtitle = mode;
  if (!preset) subtitle += ` · ${id.split("/")[0]}`;
  if (preset?.lightweight && !verified) subtitle = "Experimental";
  if (recommended) subtitle = "Recommended";
  if (limitedMemory) subtitle += " · May not fit";
  if (broken) subtitle = "Known issue";
  const updated = formatDateLabel(hub?.lastModified ?? null);

  return (
    <li className="border-b border-white/[0.07] last:border-0">
      <div className="flex items-center">
        <button
          type="button"
          disabled={disabled || active}
          aria-current={active || undefined}
          aria-label={`${active ? "Selected" : "Use model"} ${name} (${id})`}
          aria-describedby={`${detailsId}-summary`}
          onClick={() => onSelectModel(selection, size)}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-3 text-left transition-colors enabled:hover:bg-white/[0.055] enabled:active:bg-white/10 sm:px-3"
        >
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-[0.9375rem] font-medium text-white sm:text-base">
              <span className="line-clamp-2 wrap-anywhere">{name}</span>
              {active && <Check size={16} aria-hidden="true" className="shrink-0 text-[var(--mint)]" />}
            </span>
            <span id={`${detailsId}-summary`} className="mt-0.5 block wrap-anywhere text-[0.8125rem] text-[var(--secondary)]">
              <span className={broken || limitedMemory ? "text-amber-200" : recommended ? "text-[var(--mint)]" : undefined}>
                {subtitle}
              </span>
              {size && <span className="sr-only"> · About {size}</span>}
            </span>
          </span>
          {size && <span className="shrink-0 text-xs tabular-nums text-[var(--secondary)] sm:text-sm">≈ {size}</span>}
        </button>
        <button
          type="button"
          aria-label={`Details for ${name}`}
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => setExpanded(!expanded)}
          className="grid size-11 shrink-0 place-items-center rounded-full text-[#a2a2a8] transition-colors hover:bg-white/5 hover:text-white aria-expanded:text-[var(--mint)]"
        >
          <Info size={18} />
        </button>
      </div>
      <div id={detailsId} hidden={!expanded} className="space-y-1 px-2 pb-4 text-[0.8125rem] leading-5 text-[var(--secondary)] sm:px-3">
        <a href={`https://huggingface.co/${id}`} target="_blank" rel="noopener noreferrer"
          className="inline-flex max-w-full items-center gap-1 text-[var(--mint)] hover:underline">
          <span className="wrap-anywhere">{id}</span><ExternalLink size={13} className="shrink-0" />
        </a>
        <p>{[mode, preset?.parameterCountLabel, preset?.quantizationLabel, getModelChatFormatLabel(selection.chatFormat), hub?.pipelineTag].filter(Boolean).join(" · ")}</p>
        <p>{broken?.reason ?? (verified ? "Previously tested in llame." : "Experimental. Not verified in llame.")} {fit.summary}</p>
        {!size && <p>Download size unknown.</p>}
        {hub && <p>{formatCompactNumber(hub.downloads)} downloads · {formatCompactNumber(hub.likes)} likes {updated && `· Updated ${updated}`}</p>}
      </div>
    </li>
  );
}

export function ModelBrowserModal(props: ModelBrowserModalProps) {
  return props.isOpen ? <ModelPicker {...props} /> : null;
}

function ModelPicker({ onClose, onSelectModel, currentModelId, device, webgpuSupported, disabled }: ModelBrowserModalProps) {
  const dialog = useDialog(true);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [browse, setBrowse] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [fitOnly, setFitOnly] = useState(false);
  const [sort, setSort] = useState<ModelBrowserSort>("relevance");
  const [results, setResults] = useState<DiscoveredModel[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const term = query.trim();
  const showHub = browse || !!term;
  const context: CompatibilityContext = {
    device, webgpuSupported,
    deviceMemoryGb: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null,
    hardwareConcurrency: navigator.hardwareConcurrency,
  };

  function resetResults() {
    setLoading(true);
    setResults([]);
    setNextCursor(null);
    setCursor(null);
    setError(false);
    if (list.current) list.current.scrollTop = 0;
  }

  function changeSearch(value: string, browseHub = browse) {
    if (value.trim() !== term || browseHub !== browse) resetResults();
    setQuery(value);
    setBrowse(browseHub);
  }

  useEffect(() => {
    if (!showHub) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setLoading(true);
      setError(false);
      try {
        const page = await searchBrowserReadyModels(term, controller.signal, { cursor, sort });
        if (controller.signal.aborted) return;
        setResults(previous => cursor ? mergeModels(previous, page.models) : page.models);
        setNextCursor(page.nextCursor);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, term && !cursor ? 250 : 0);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [term, showHub, cursor, sort, retry]);

  function matchesFit(model: PickerModel) {
    if (!fitOnly) return true;
    if (getBrokenModel(model.id)) return false;
    const { label } = assessModelCompatibility(model, context);
    return label === "Likely" || label === "Very likely";
  }

  const words = term.toLowerCase().split(/\s+/);
  const local = browse && !term ? [] : picks.filter(model =>
    words.every(word => `${model.name} ${model.id}`.toLowerCase().includes(word)) && matchesFit(model));
  const remote = [...results]
    .sort((a, b) => compareModels(sort, a, b))
    .filter(result => !local.some(pick => pick.id === result.id))
    .map(hubResult).filter(matchesFit);

  function group(title: string, models: PickerModel[]) {
    if (!models.length) return null;
    return (
      <section>
        <h3 className="px-2 pt-4 pb-1 text-[0.8125rem] font-semibold text-[var(--secondary)] sm:px-3">{title}</h3>
        <ul>
          {models.map(model => (
            <ModelRow key={model.id} model={model} context={context} active={currentModelId === model.id}
              onSelectModel={onSelectModel} disabled={disabled} />
          ))}
        </ul>
      </section>
    );
  }

  return (
    <dialog ref={dialog} onCancel={onClose} aria-labelledby="model-browser-title"
      className="fixed inset-0 z-[110] m-0 flex h-dvh max-h-none w-screen max-w-none items-center justify-center overflow-hidden bg-black/45 p-3 text-inherit backdrop-blur-sm animate-backdrop-enter"
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="llame-surface animate-modal-enter flex h-[min(42rem,92dvh)] max-h-full w-full min-w-0 max-w-xl flex-col overflow-hidden">
        <div className="shrink-0 px-4 pt-3 sm:px-6 sm:pt-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="model-browser-title" className="text-xl font-semibold tracking-tight text-white">Choose a model</h2>
            <button type="button" onClick={onClose} aria-label="Close model browser"
              className="-mr-1 grid size-10 place-items-center rounded-full text-[var(--secondary)] hover:bg-white/10 hover:text-white">
              <X size={20} />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-[var(--inset)] px-3 focus-within:border-[var(--mint)]/50">
              <Search size={18} className="shrink-0 text-[var(--secondary)]" />
              <input ref={search} value={query} onChange={event => changeSearch(event.target.value)}
                placeholder="Search models" aria-label="Search models" data-initial-focus
                className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#aaa] sm:text-sm" />
              {query && (
                <button type="button" aria-label="Clear search" onClick={() => { changeSearch(""); search.current?.focus(); }}
                  className="-mr-2 grid size-9 place-items-center rounded-full text-[var(--secondary)] hover:text-white">
                  <X size={16} />
                </button>
              )}
            </div>
            <button type="button" aria-label="Filter and sort" aria-expanded={showFilters} aria-controls="model-filters"
              onClick={() => setShowFilters(!showFilters)}
              className={`grid size-11 shrink-0 place-items-center rounded-xl hover:bg-white/10 aria-expanded:bg-white/10 ${fitOnly || (showHub && sort !== "relevance") ? "text-[var(--mint)]" : "text-[var(--secondary)]"}`}>
              <SlidersHorizontal size={19} />
            </button>
          </div>
          <div hidden={!showFilters} id="model-filters">
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-sm text-[var(--secondary)]">
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" className="size-4 accent-[var(--mint)]" checked={fitOnly}
                  onChange={event => setFitOnly(event.target.checked)} />
                Likely to fit this device
              </label>
              {showHub && (
                <select aria-label="Sort Hugging Face results" value={sort}
                  onChange={event => { resetResults(); setSort(event.target.value as ModelBrowserSort); }}
                  className="rounded-lg bg-[var(--inset)] p-2 text-white">
                  {SORT_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              )}
            </div>
          </div>
          {webgpuSupported === false && <p role="status" className="pt-2 text-sm text-amber-200">This browser needs WebGPU to run models.</p>}
        </div>

        <div ref={list} className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3 sm:px-3">
          {term ? group("In llame", local) : (
            <>
              {group("Lightweight chat", local.filter(model => getModelPreset(model.id)?.lightweight))}
              {group("More options", local.filter(model => !getModelPreset(model.id)?.lightweight))}
            </>
          )}
          {showHub && group("Hugging Face", remote)}
          <div className="text-center text-sm text-[var(--secondary)]">
            {showHub && loading ? (
              <p role="status" className="flex items-center justify-center gap-2 py-5">
                <Loader2 className="animate-spin" size={16} /> Searching Hugging Face…
              </p>
            ) : showHub && error ? (
              <p role="alert" className="py-5">Couldn’t reach Hugging Face.{" "}
                <button type="button" className="text-[var(--mint)]" onClick={() => setRetry(retry + 1)}>Retry search</button>
              </p>
            ) : (
              <>
                {!local.length && !remote.length && (
                  <p role="status" className="pt-8">
                    {nextCursor ? "No matches on this page." : "No matching models found."}
                  </p>
                )}
                {showHub && nextCursor && (
                  <button type="button" onClick={() => setCursor(nextCursor)} className="p-3 text-[var(--mint)]">Show more models</button>
                )}
              </>
            )}
            {fitOnly && <button type="button" className="p-3 text-[var(--mint)]" onClick={() => setFitOnly(false)}>Clear device filter</button>}
          </div>
        </div>
        <button type="button" className="flex min-h-12 shrink-0 items-center justify-center gap-2 border-t border-white/10 text-sm font-medium text-[var(--mint)] transition-colors hover:bg-white/5"
          onClick={() => {
            changeSearch("", !showHub);
            setShowFilters(false);
            setFitOnly(false);
            setSort("relevance");
            search.current?.focus();
          }}>
          {showHub ? <><ArrowLeft size={16} /> Back to picks</> : <>Browse Hugging Face <ArrowRight size={16} /></>}
        </button>
      </div>
    </dialog>
  );
}
