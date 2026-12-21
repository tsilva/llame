"use client";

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
import { Sparkles, ArrowUp, Square, ImagePlus, X, Brain } from "lucide-react";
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
  prompt?: string;
  image?: string;
}

const ChatMessage = dynamic(
  () => import("./ChatMessage").then((mod) => mod.ChatMessage),
);

const BOOK_PAGE_IMAGE_URL = "/book_page.png";

const STATIC_SUGGESTIONS: Suggestion[] = [
  { text: "Explain quantum computing in simple terms" },
  { text: "Code bubble sort in Python" },
  { text: "What is the meaning of life?" },
  {
    text: "Try a sample book page",
    prompt: "Transcribe this page as plain text. Keep the line breaks and paragraphs.",
    image: BOOK_PAGE_IMAGE_URL,
  },
];

const COMPLETION_SUGGESTIONS: Suggestion[] = [
  { text: "Once upon a time" },
  { text: "The future of browser-based AI is" },
  { text: "Write a short product tagline for" },
  { text: "In a world where" },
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
          <p className="text-[#10a37f] text-lg font-medium" role="status" aria-live="polite">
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
          <div className="flex min-h-full flex-col items-center justify-center px-4 py-6">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-[#10a37f]">
              <Sparkles size={24} className="text-white" />
            </div>
            <h1 className="mb-3 max-w-[700px] text-center text-2xl font-semibold text-[#ececec] md:text-3xl">
              {isCompletionMode ? "Continue a piece of text" : "What would you like to explore?"}
            </h1>
            <p className="mb-6 max-w-lg text-center text-sm leading-6 text-[#b4b4b4]">
              {isCompletionMode ? "Write the beginning and the model will continue it." : "Ask a question or try an example. Your chat stays on this device."}
              {isCompletionMode && <button className="ml-2 text-[#62d7b4] hover:underline" onClick={onSwitchToChat}>Switch to chat</button>}
            </p>
            <div className="grid max-w-[500px] grid-cols-1 sm:grid-cols-2 gap-2">
              {suggestions.map((s: Suggestion) => (
                <button
                  key={s.text}
                  onClick={() => {
                    const text = s.prompt ?? s.text;
                    setInput(text);
                    if (s.image) setPendingImages([{ id: "sample", dataUrl: s.image }]);
                    send(text, s.image ? [s.image] : undefined);
                  }}
                  disabled={isGenerating || Boolean(input) || activePendingImages.length > 0 || s.image === BOOK_PAGE_IMAGE_URL}
                  className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3 text-left text-sm text-[#ddd] hover:border-[#62d7b4]/50 hover:bg-[#2f2f2f] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {s.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={BOOK_PAGE_IMAGE_URL} alt="" width={26} height={34} className="rounded-sm" />
                  )}
                  {s.text}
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
                <div className="mt-1 flex-shrink-0 flex h-7 w-7 items-center justify-center rounded-full bg-[#10a37f]">
                  <Sparkles size={14} className="text-white" />
                </div>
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
      <div className="mx-auto w-full max-w-[768px] px-3 pb-3 pt-2 md:px-4 md:pb-4">
        <div className="rounded-3xl border border-white/15 bg-[#303030] px-3 py-3 shadow-lg focus-within:border-[#62d7b4]/70 sm:px-4">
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

          <div className="flex items-end gap-2">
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
                  className="mb-0.5 rounded-lg p-1.5 text-[#8e8e8e] hover:text-[#ececec] transition-colors disabled:opacity-40"
                  aria-label="Upload images"
                >
                  <ImagePlus size={20} />
                </button>
              </Tooltip>
            )}

            {showThinkingToggle && (
              <Tooltip label={thinkingEnabled ? "Thinking mode on" : "Thinking mode off"}>
                <button
                  onClick={onToggleThinking}
                  disabled={isGenerating}
                  className={`mb-0.5 rounded-lg p-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                    thinkingEnabled ? "text-[#10a37f] hover:text-[#10a37f]" : "text-[#8e8e8e] hover:text-[#ececec]"
                  }`}
                  aria-label={thinkingEnabled ? "Disable thinking mode" : "Enable thinking mode"}
                >
                  <Brain size={20} />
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
                  className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-white transition-colors hover:bg-gray-200"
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
                  className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-white transition-colors hover:bg-gray-200 disabled:bg-[#424242] disabled:text-[#8e8e8e]"
                >
                  <ArrowUp size={18} className="text-[#212121]" />
                </button>
              </Tooltip>
            )}
          </div>
        </div>

        <p className="mt-2 text-center text-xs text-[#8e8e8e]">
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
