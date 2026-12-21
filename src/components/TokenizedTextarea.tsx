"use client";

import {
  KeyboardEvent,
  RefObject,
  UIEvent,
} from "react";
import { TokenizedToken } from "@/types";
import { TokenizedText } from "./TokenizedText";

interface TokenizedTextareaProps {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (value: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  placeholder: string;
  readOnly?: boolean;
  tokens?: TokenizedToken[];
  enabled: boolean;
}

export function TokenizedTextarea({
  textareaRef,
  value,
  onChange,
  onKeyDown,
  placeholder,
  readOnly,
  tokens,
  enabled,
}: TokenizedTextareaProps) {
  const showOverlay = enabled && value.length > 0;

  const handleScroll = (event: UIEvent<HTMLTextAreaElement>) => {
    const overlay = event.currentTarget.previousElementSibling;
    if (overlay instanceof HTMLElement) {
      overlay.scrollTop = event.currentTarget.scrollTop;
      overlay.scrollLeft = event.currentTarget.scrollLeft;
    }
  };

  return (
    <div className="relative min-w-0 flex-1 self-center text-base 2xl:text-xl">
      {showOverlay && (
        <div
          className="pointer-events-none absolute inset-0 max-h-[min(200px,24dvh)] overflow-hidden py-1 leading-6 text-[#ececec]"
          aria-hidden="true"
        >
          <TokenizedText text={value} tokens={tokens} />
        </div>
      )}
      <textarea
        ref={textareaRef}
        readOnly={readOnly}
        aria-label={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        onScroll={handleScroll}
        placeholder={placeholder}
        rows={1}
        className={`max-h-[min(200px,24dvh)] block w-full resize-none bg-transparent py-1 text-left leading-6 outline-none placeholder-[#b4b4b8] ${
          showOverlay ? "text-transparent caret-[#ececec]" : "text-[#ececec]"
        }`}
      />
    </div>
  );
}
