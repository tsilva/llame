"use client";

import { useEffect, useLayoutEffect, useReducer, useRef } from "react";
import { ChevronDown } from "lucide-react";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { Tooltip } from "./Tooltip";

interface ThinkingBlockProps {
  thinking: string;
  isGenerating: boolean;
  isComplete: boolean;
  isStreaming?: boolean;
}

function Spinner() {
  return (
    <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#b4b4b4] border-t-transparent" />
  );
}

interface ThinkingState {
  elapsedSeconds: number;
  finalSeconds: number | null;
  userExpanded: boolean | null;
}

type ThinkingAction =
  | { type: "start" }
  | { type: "tick" }
  | { type: "complete" }
  | { type: "set-user-expanded"; value: boolean };

function thinkingReducer(state: ThinkingState, action: ThinkingAction): ThinkingState {
  switch (action.type) {
    case "start":
      return {
        elapsedSeconds: 0,
        finalSeconds: null,
        userExpanded: null,
      };
    case "tick":
      return {
        ...state,
        elapsedSeconds: state.elapsedSeconds + 1,
      };
    case "complete":
      return {
        ...state,
        finalSeconds: state.finalSeconds ?? state.elapsedSeconds,
      };
    case "set-user-expanded":
      return {
        ...state,
        userExpanded: action.value,
      };
  }
}

export function ThinkingBlock({ thinking, isGenerating, isComplete, isStreaming }: ThinkingBlockProps) {
  const [{ elapsedSeconds, finalSeconds, userExpanded }, dispatch] = useReducer(thinkingReducer, {
    elapsedSeconds: 0,
    finalSeconds: null,
    userExpanded: null,
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const shouldAutoScroll = useRef(true);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wasThinkingRef = useRef(false);

  // Track thinking duration
  useEffect(() => {
    const isThinkingInProgress = isGenerating && !isComplete;
    const wasThinking = wasThinkingRef.current;

    if (isThinkingInProgress && !wasThinking) {
      dispatch({ type: "start" });
      intervalRef.current = setInterval(() => {
        dispatch({ type: "tick" });
      }, 1000);
    }

    if (!isThinkingInProgress && wasThinking) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      dispatch({ type: "complete" });
    }

    wasThinkingRef.current = isThinkingInProgress;
  }, [isComplete, isGenerating]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  // Auto-expand while thinking is in progress, collapse once thinking completes
  const isThinkingInProgress = isGenerating && !isComplete;
  const isExpanded = isThinkingInProgress || userExpanded === true;

  useLayoutEffect(() => {
    if (isThinkingInProgress && shouldAutoScroll.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [thinking, isThinkingInProgress]);

  const handleScroll = () => {
    if (scrollRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
      const isAtBottom = scrollHeight - scrollTop - clientHeight < 10;
      shouldAutoScroll.current = isAtBottom;
    }
  };

  const displaySeconds = finalSeconds ?? elapsedSeconds;
  const label = isThinkingInProgress
    ? elapsedSeconds > 0
      ? `Thinking for ${elapsedSeconds}s...`
      : "Thinking..."
    : `Thought for ${displaySeconds} second${displaySeconds !== 1 ? "s" : ""}`;

  return (
    <div className="mb-3">
      <Tooltip label={isExpanded ? "Collapse reasoning" : "Expand reasoning"} align="start">
        <button
          onClick={() => !isThinkingInProgress && dispatch({ type: "set-user-expanded", value: !isExpanded })}
          aria-expanded={isExpanded}
          className={`flex items-center gap-2 py-1 text-sm transition-colors ${
            isThinkingInProgress ? "cursor-default" : "cursor-pointer hover:text-[#ececec]"
          } ${isThinkingInProgress ? "text-[var(--mint)]" : "text-[var(--secondary)]"}`}
        >
          {isThinkingInProgress ? <Spinner /> : null}
          <span>{label}</span>
          {!isThinkingInProgress && (
            <ChevronDown
              size={14}
              className={`transition-transform ${isExpanded ? "rotate-180" : ""}`}
            />
          )}
        </button>
      </Tooltip>

      {isExpanded && thinking && (
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className={`mt-2 border-l-2 border-[#67ffae]/35 pl-3 sm:pl-4 ${
            isThinkingInProgress ? "max-h-[150px] sm:max-h-[200px] overflow-y-auto" : ""
          }`}
          style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.08) transparent" }}
        >
          <div className="text-sm text-[var(--secondary)]">
            <MarkdownRenderer content={thinking} isStreaming={isStreaming} muted />
          </div>
        </div>
      )}
    </div>
  );
}
