"use client";

import { LlameIcon } from "./LlameIcon";
import dynamic from "next/dynamic";
import {
  useRef,
  useEffect,
  useLayoutEffect,
  useState,
  useMemo,
  KeyboardEvent,
  DragEvent,
  ChangeEvent,
} from "react";
import {
  ChatMessage as ChatMessageType,
  GenerationStopReason,
  ModelInteractionMode,
  ProgressInfo,
  TokenizationRequestItem,
  TokenizationResultItem,
  TokenizedToken,
  TotalProgressInfo,
} from "@/types";
import { getModelDisplayName } from "@/lib/constants";
import { ModelLoadingCard } from "./ModelLoadingCard";
import {
  MAX_PENDING_IMAGES,
  compressImage,
  isAcceptedImageFile,
} from "@/lib/imageUtils";
import {
  ArrowUp, Atom, BookOpen, Brain, ChevronRight, Code2, ImagePlus, Lightbulb,
  Orbit, PenLine, Square, Telescope, X, type LucideIcon,
} from "lucide-react";
import { TokenizedTextarea } from "./TokenizedTextarea";
import { Tooltip } from "./Tooltip";
import type { RawTokenizedTokens } from "./ChatMessage";

interface ChatInterfaceProps {
  conversationId: string | null;
  messages: ChatMessageType[];
  isGenerating: boolean;
  isProcessing: boolean;
  processingMessage: string;
  isModelLoaded: boolean;
  modelId: string;
  interactionMode: ModelInteractionMode;
  isLoading: boolean;
  loadingProgress: Map<string, ProgressInfo>;
  loadingTotalProgress: TotalProgressInfo | null;
  loadingMessage: string;
  onSend: (content: string, images?: string[], onSent?: () => void) => void;
  onCancelLoad?: () => void;
  onDraftEdit?: () => void;
  onSwitchToChat?: () => void;
  cached?: boolean;
  estimate?: string | null;
  onStop: () => void;
  tps: number;
  numTokens: number;
  generationTime: number;
  stopReason: GenerationStopReason | null;
  device: string | null;
  isMobile: boolean;
  allowImageInputs: boolean;
  thinkingComplete: boolean;
  thinkingEnabled: boolean;
  showThinkingToggle: boolean;
  onToggleThinking: () => void;
  showRawConversation: boolean;
  showTokenization: boolean;
  canRequestTokenization: boolean;
  tokenize: (
    items: TokenizationRequestItem[],
    onTokenized: (items: TokenizationResultItem[]) => void,
    onError?: (error: string) => void,
  ) => boolean;
  onRegenerateLastAssistant: () => void;
  onDeleteLastMessage: () => void;
  onEditLastMessage: (content: string) => void;
}

interface PendingImage {
  id: string;
  dataUrl: string;
  file?: File;
}

interface Suggestion {
  text: string;
  icon: LucideIcon;
  prompt?: string;
  image?: string;
}

const ChatMessage = dynamic(
  () => import("./ChatMessage").then((mod) => mod.ChatMessage),
);

const BOOK_PAGE_IMAGE_URL = "/book_page.png";

const STATIC_SUGGESTIONS: Suggestion[] = [
  { text: "Explain quantum computing in simple terms", icon: Atom },
  { text: "Code bubble sort in Python", icon: Code2 },
  { text: "What is the meaning of life?", icon: Lightbulb },
  {
    text: "Try a sample book page",
    icon: BookOpen,
    prompt: "Transcribe this page as plain text. Keep the line breaks and paragraphs.",
    image: BOOK_PAGE_IMAGE_URL,
  },
];

const COMPLETION_SUGGESTIONS: Suggestion[] = [
  { text: "Once upon a time", icon: BookOpen },
  { text: "The future of browser-based AI is", icon: Telescope },
  { text: "Write a short product tagline for", icon: PenLine },
  { text: "In a world where", icon: Orbit },
];

const INPUT_TOKENIZATION_ID = "__input__";
const rawTokenizationId = (
  messageId: string,
  section: keyof Pick<RawTokenizedTokens, "modelInput" | "rawOutput">,
) => `${messageId}::raw::${section}`;

export function ChatInterface({
  conversationId,
  messages,
  isGenerating,
  isProcessing,
  processingMessage,
  isModelLoaded,
  modelId,
  interactionMode,
  isLoading,
  loadingProgress,
  loadingTotalProgress,
  loadingMessage,
  onSend,
  onCancelLoad,
  onDraftEdit,
  onSwitchToChat,
  cached,
  estimate,
  onStop,
  tps,
  numTokens,
  generationTime,
  stopReason,
  device,
  isMobile,
  allowImageInputs,
  thinkingComplete,
  thinkingEnabled,
  showThinkingToggle,
  onToggleThinking,
  showRawConversation,
  showTokenization,
  canRequestTokenization,
  tokenize,
  onRegenerateLastAssistant,
  onDeleteLastMessage,
  onEditLastMessage,
}: ChatInterfaceProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);
  const previousMessageCountRef = useRef(messages.length);
  const previousConversationIdRef = useRef<string | null>(conversationId);
  const [input, setInput] = useState("");
  const [tokenizedById, setTokenizedById] = useState<Record<string, {
    text: string;
    tokens: TokenizedToken[];
  }>>({});
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [imageSuggestions, setImageSuggestions] = useState<Suggestion[]>(STATIC_SUGGESTIONS);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const conversationChanged = conversationId !== previousConversationIdRef.current;
    const messageCountChanged = messages.length !== previousMessageCountRef.current;

    if (conversationChanged || messageCountChanged) {
      shouldAutoScrollRef.current = true;
    }

    if (shouldAutoScrollRef.current) {
      container.scrollTop = container.scrollHeight;
    }

    previousConversationIdRef.current = conversationId;
    previousMessageCountRef.current = messages.length;
  }, [conversationId, messages, isLoading, isProcessing]);

  useEffect(() => {
    if (!isGenerating && textareaRef.current && !document.querySelector("dialog[open]")) {
      textareaRef.current.focus();
    }
  }, [isGenerating]);

  const tokenizationItems = useMemo<TokenizationRequestItem[]>(() => {
    if (!showTokenization) return [];

    return [
      ...(input.length > 0 ? [{ id: INPUT_TOKENIZATION_ID, text: input }] : []),
      ...messages.flatMap((message) => {
        if (!showRawConversation) {
          return message.content.length > 0
            ? [{ id: message.id, text: message.content }]
            : [];
        }

        if (message.role === "user") {
          return message.content.length > 0
            ? [{ id: message.id, text: message.content }]
            : [];
        }

        const items: TokenizationRequestItem[] = [];
        if (message.debug?.modelInput) {
          items.push({
            id: rawTokenizationId(message.id, "modelInput"),
            text: message.debug.modelInput,
          });
        }
        if (message.debug?.rawOutput) {
          items.push({
            id: rawTokenizationId(message.id, "rawOutput"),
            text: message.debug.rawOutput,
          });
        }
        return items;
      }),
    ];
  }, [input, messages, showRawConversation, showTokenization]);

  useEffect(() => {
    if (!showTokenization) {
      return;
    }

    if (!canRequestTokenization || tokenizationItems.length === 0) return;

    const requestedTextById = new Map(tokenizationItems.map((item) => [item.id, item.text]));
    const timeoutId = window.setTimeout(() => {
      tokenize(tokenizationItems, (items) => {
        setTokenizedById(() => {
          const next: Record<string, { text: string; tokens: TokenizedToken[] }> = {};
          for (const item of items) {
            const text = requestedTextById.get(item.id);
            if (text !== undefined) next[item.id] = { text, tokens: item.tokens };
          }
          return next;
        });
      });
    }, 150);

    return () => window.clearTimeout(timeoutId);
  }, [canRequestTokenization, showTokenization, tokenize, tokenizationItems]);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height =
        Math.min(textareaRef.current.scrollHeight, 200) + "px";
    }
  }, [input]);

  // Load book_page.png as data URL for Web Worker compatibility
  useEffect(() => {
    const loadBookPageImage = async () => {
      try {
        const response = await fetch(BOOK_PAGE_IMAGE_URL);
        const blob = await response.blob();
        const reader = new FileReader();
        reader.onloadend = async () => {
          const dataUrl = typeof reader.result === "string" ? await compressImage(reader.result) : null;
          if (!dataUrl) {
            setImageSuggestions(STATIC_SUGGESTIONS.filter(item => !item.image));
            return;
          }
          setImageSuggestions((prev) =>
            prev.map((s) =>
              s.text === "Try a sample book page" ? { ...s, image: dataUrl } : s
            )
          );
        };
        reader.readAsDataURL(blob);
      } catch {
        setImageSuggestions(STATIC_SUGGESTIONS.filter(item => !item.image));
      }
    };
    loadBookPageImage();
  }, []);

  const send = (text: string, images?: string[]) => {
    onSend(text, images, () => {
      setInput("");
      setPendingImages([]);
    });
  };

  const handleSend = () => {
    const trimmed = input.trim();
    if ((!trimmed && activePendingImages.length === 0) || isGenerating || isLoading || isProcessing) return;

    const imageDataUrls = activePendingImages.map((img) => img.dataUrl);

    send(trimmed, imageDataUrls.length > 0 ? imageDataUrls : undefined);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
    if (e.key === "Escape" && isGenerating) {
      onStop();
    }
  };

  const processFile = async (file: File): Promise<PendingImage | null> => {
    if (!isAcceptedImageFile(file)) return null;
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const rawDataUrl = e.target?.result as string;
        const dataUrl = await compressImage(rawDataUrl);
        if (!dataUrl) {
          resolve(null);
          return;
        }
        resolve({
          id: Math.random().toString(36).substring(7),
          dataUrl,
          file,
        });
      };
      reader.readAsDataURL(file);
    });
  };

  const handleFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    if (!allowImageInputs) {
      e.target.value = "";
      return;
    }
    const files = Array.from(e.target.files || []);
    const newImages = await Promise.all(files.map(processFile));
    onDraftEdit?.();
    setPendingImages((prev) =>
      [...prev, ...(newImages.filter(Boolean) as PendingImage[])].slice(0, MAX_PENDING_IMAGES)
    );
    e.target.value = "";
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!allowImageInputs || isLoading) return;
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!allowImageInputs || isLoading) return;
    setIsDragging(false);
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!allowImageInputs || isLoading) return;
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    const newImages = await Promise.all(files.map(processFile));
    onDraftEdit?.();
    setPendingImages((prev) =>
      [...prev, ...(newImages.filter(Boolean) as PendingImage[])].slice(0, MAX_PENDING_IMAGES)
    );
  };

  const removeImage = (id: string) => {
    onDraftEdit?.();
    setPendingImages((prev) => prev.filter((img) => img.id !== id));
  };

  const handleMessagesScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    shouldAutoScrollRef.current = distanceFromBottom < 48;
  };

  const hasMessages = messages.length > 0;
  const modelName = getModelDisplayName(modelId) || "Unknown model";
  const needsLoad = !isModelLoaded;
  const activePendingImages = allowImageInputs ? pendingImages : [];
  const isCompletionMode = interactionMode === "completion";
  const suggestions = isCompletionMode
    ? COMPLETION_SUGGESTIONS
    : allowImageInputs
    ? imageSuggestions
    : imageSuggestions.filter((suggestion) => !suggestion.image);
  const inputLabel = isCompletionMode ? "Prompt" : "Message";
  const inputTokenization = tokenizedById[INPUT_TOKENIZATION_ID];
  const inputTokens = inputTokenization?.text === input ? inputTokenization.tokens : undefined;
  const getTokensForText = (id: string, text?: string) => {
    if (text === undefined) return undefined;
    const tokenized = tokenizedById[id];
    return tokenized?.text === text ? tokenized.tokens : undefined;
  };
  const getMessageTokens = (message: ChatMessageType) => {
    return getTokensForText(message.id, message.content);
  };
  const getRawMessageTokens = (message: ChatMessageType): RawTokenizedTokens | undefined => {
    if (!showRawConversation || message.role !== "assistant") return undefined;

    return {
      modelInput: getTokensForText(
        rawTokenizationId(message.id, "modelInput"),
        message.debug?.modelInput,
      ),
      rawOutput: getTokensForText(
        rawTokenizationId(message.id, "rawOutput"),
        message.debug?.rawOutput,
      ),
    };
  };

  return (
    <div
      className="flex flex-1 flex-col overflow-hidden"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Drag overlay */}
      {allowImageInputs && isDragging && (
        <div className="absolute inset-0 z-50 flex items-center justify-center border-2 border-dashed border-[#10a37f] bg-[#10a37f]/10 pointer-events-none">
          <p className="text-[var(--mint)] text-lg font-medium" role="status" aria-live="polite">
            Drop images here
          </p>
        </div>
      )}

      {/* Messages area */}
      <div
        ref={scrollContainerRef}
        onScroll={handleMessagesScroll}
        className="flex-1 overflow-y-auto scrollbar-thin"
      >
        {!hasMessages && !isLoading && (
          <div className="chat-welcome flex min-h-full flex-col items-center justify-center px-4 py-5 text-center lg:pb-[clamp(1.25rem,calc(20dvh-6rem),5.5rem)]">
            <LlameIcon
              alt="llame"
              size={112}
              className="mb-3 size-20 sm:mb-4 sm:size-[clamp(5rem,12dvh,7rem)]"
            />
            <h1 className="text-balance text-[clamp(1.5rem,2.55vw,2.6875rem)] leading-tight font-bold tracking-normal text-white">
              {isCompletionMode ? "Continue a piece of text" : "What would you like to explore?"}
            </h1>
            <p className="mt-3 mb-7 text-balance text-[clamp(0.9375rem,1.5vw,1.5625rem)] leading-snug text-[var(--secondary)] sm:mb-[clamp(1.75rem,5dvh,3rem)]">
              {isCompletionMode ? "Write the beginning and the model will continue it." : "Ask a question or try an example. Your chat stays on this device."}
              {isCompletionMode && <button className="ml-2 text-[#62d7b4] hover:underline" onClick={onSwitchToChat}>Switch to chat</button>}
            </p>
            <div className="chat-suggestions llame-surface grid w-full overflow-hidden text-left">
              {suggestions.map(({ icon: Icon, ...s }) => (
                <button
                  key={s.text}
                  onClick={() => {
                    const text = s.prompt ?? s.text;
                    setInput(text);
                    if (s.image) setPendingImages([{ id: "sample", dataUrl: s.image }]);
                    send(text, s.image ? [s.image] : undefined);
                  }}
                  disabled={isGenerating || Boolean(input) || activePendingImages.length > 0 || s.image === BOOK_PAGE_IMAGE_URL}
                  className="flex items-center text-left text-[#f5f5f7] transition-colors enabled:hover:bg-white/[0.06] enabled:active:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="llame-tile chat-suggestion-icon">
                    <Icon aria-hidden="true" strokeWidth={1.7} />
                  </span>
                  <span className="min-w-0 flex-1 text-balance wrap-anywhere">{s.text}</span>
                  <ChevronRight className="shrink-0 text-white/55" aria-hidden="true" size={22} />
                </button>
              ))}
            </div>
          </div>
        )}

        {(hasMessages || isLoading) && (
          <div className="mx-auto max-w-[768px] space-y-6 px-3 py-4 md:px-4 md:py-6">
            {messages.map((msg, i) => {
              const isLastMessage = i === messages.length - 1;
              const isLastAssistant =
                msg.role === "assistant" && isLastMessage;
              const canActOnLastMessage =
                isLastMessage && !isGenerating && !isLoading && !isProcessing;
              return (
                <ChatMessage
                  key={msg.id}
                  message={msg}
                  isStreaming={isGenerating && isLastAssistant}
                  isGenerating={isGenerating && i === messages.length - 1}
                  isComplete={
                    isLastAssistant && (!isGenerating || thinkingComplete)
                  }
                  tps={isLastAssistant ? tps : undefined}
                  numTokens={isLastAssistant ? numTokens : undefined}
                  generationTime={isLastAssistant ? generationTime : undefined}
                  stopReason={isLastAssistant ? stopReason : undefined}
                  showRaw={showRawConversation}
                  showTokenization={showTokenization}
                  tokenizedTokens={getMessageTokens(msg)}
                  rawTokenizedTokens={getRawMessageTokens(msg)}
                  showActions={canActOnLastMessage}
                  showEditAction={canActOnLastMessage}
                  onRegenerate={onRegenerateLastAssistant}
                  onDelete={onDeleteLastMessage}
                  onEdit={onEditLastMessage}
                />
              );
            })}
            {/* Model loading card - shown inline when loading */}
            {isLoading && (
              <ModelLoadingCard
                cached={cached}
                onCancel={onCancelLoad}
                progress={loadingProgress}
                totalProgress={loadingTotalProgress}
                message={loadingMessage}
                modelName={modelName}
              />
            )}
            {/* Processing indicator - shown when processing images */}
            {isProcessing && (
              <div className="flex gap-3 animate-fade-in">
                <LlameIcon className="size-8 shrink-0 sm:size-9" />
                <div className="flex items-center gap-2 py-3 text-sm text-[#b4b4b4]" role="status" aria-live="polite">
                  <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#b4b4b4] border-t-transparent" />
                  <span>{processingMessage}</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Input area */}
      <div className="mx-auto w-full max-w-[clamp(48rem,61vw,64rem)] shrink-0 px-3 pb-3 pt-2 md:px-4 md:pb-7">
        <div className="llame-surface chat-composer px-2 py-2 focus-within:outline-1 focus-within:outline-white/25 sm:px-5 sm:py-3 2xl:py-4">
          {/* Image previews inside pill */}
          {activePendingImages.length > 0 && (
            <div className="mb-2 flex max-h-[20dvh] flex-wrap gap-3 overflow-y-auto p-2">
              {activePendingImages.map((img) => (
                <div key={img.id} className="group relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.dataUrl}
                    alt="Preview"
                    width={64}
                    height={64}
                    loading="lazy"
                    decoding="async"
                    className="h-16 w-16 rounded-xl border border-white/[0.08] object-cover"
                  />
                  <button
                    disabled={isLoading}
                    onClick={() => removeImage(img.id)}
                    aria-label="Remove image"
                    title="Remove image"
                    className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-[#424242] text-white hover:bg-[#555]"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-end gap-1 sm:gap-4">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileSelect}
              accept="image/*"
              multiple
              className="hidden"
              disabled={!allowImageInputs || isLoading}
            />

            {allowImageInputs && (
              <Tooltip label="Upload images">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isLoading || activePendingImages.length >= MAX_PENDING_IMAGES || isGenerating}
                  className="rounded-xl p-2 text-[#ddd] hover:bg-white/10 transition-colors disabled:opacity-40"
                  aria-label="Upload images"
                >
                  <ImagePlus size={24} strokeWidth={1.65} />
                </button>
              </Tooltip>
            )}

            {showThinkingToggle && (
              <Tooltip label={thinkingEnabled ? "Thinking mode on" : "Thinking mode off"}>
                <button
                  onClick={onToggleThinking}
                  disabled={isGenerating}
                  aria-pressed={thinkingEnabled}
                  className={`rounded-xl p-2 transition-colors hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed ${
                    thinkingEnabled ? "text-[#62d7b4]" : "text-[#ddd]"
                  }`}
                  aria-label={thinkingEnabled ? "Disable thinking mode" : "Enable thinking mode"}
                >
                  <Brain size={24} strokeWidth={1.65} />
                </button>
              </Tooltip>
            )}

            <TokenizedTextarea
              textareaRef={textareaRef}
              value={input}
              onChange={text => {
                onDraftEdit?.();
                setInput(text);
              }}
              onKeyDown={handleKeyDown}
              placeholder={inputLabel}
              readOnly={isLoading}
              enabled={showTokenization}
              tokens={inputTokens}
            />

            {isGenerating ? (
              <Tooltip label="Stop generation">
                <button
                  onClick={onStop}
                  aria-label="Stop generation"
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-white transition-colors hover:bg-gray-200"
                >
                  <Square size={14} className="text-[#212121]" fill="#212121" />
                </button>
              </Tooltip>
            ) : (
              <Tooltip label="Send message">
                <button
                  onClick={handleSend}
                  disabled={isLoading || isProcessing || (!input.trim() && activePendingImages.length === 0)}
                  aria-label="Send message"
                  className="chat-send grid size-10 shrink-0 place-items-center rounded-full bg-white transition-colors hover:bg-gray-200 disabled:bg-[#808083]"
                >
                  <ArrowUp size={22} className="text-[#212121]" />
                </button>
              </Tooltip>
            )}
          </div>
        </div>

        <p className="mt-2 text-center text-xs text-[#b9b9be] md:mt-4 md:text-sm 2xl:mt-5 2xl:text-lg">
          {isLoading
            ? `Loading ${modelName}...`
            : needsLoad
              ? cached ? `${modelName} · Saved on this device` : `${modelName} · ${estimate ? "≈ " + estimate + " download" : "Download size unknown"}`
              : isMobile
                ? `Running locally via ${device?.toUpperCase() || "browser"}.`
                : `Running locally via ${device?.toUpperCase() || "browser"}. Enter to send, Shift+Enter for new line.`}
        </p>
      </div>
    </div>
  );
}
