"use client";

import { ConversationMeta } from "@/types";
import { PanelLeft, SquarePen, Settings, Trash2, MessageSquare } from "lucide-react";
import { Tooltip } from "./Tooltip";

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  onNewChat: () => void;
  onOpenSettings: () => void;
  onClearAllChats: () => void;
  conversations: ConversationMeta[];
  activeConversationId: string | null;
  onSwitchConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  isLoading: boolean;
  isGenerating: boolean;
}

export function Sidebar({
  isOpen,
  onToggle,
  onNewChat,
  onOpenSettings,
  onClearAllChats,
  conversations,
  activeConversationId,
  onSwitchConversation,
  onDeleteConversation,
  isGenerating,
}: SidebarProps) {
  // Sort conversations by updatedAt (most recent first)
  const sortedConversations = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } else if (diffDays === 1) {
      return "Yesterday";
    } else if (diffDays < 7) {
      return date.toLocaleDateString([], { weekday: "short" });
    } else {
      return date.toLocaleDateString([], { month: "short", day: "numeric" });
    }
  };

  const sidebarContent = (
    <div className="flex h-full w-[280px] max-w-[85vw] flex-col md:w-[var(--sidebar-width)]">
      {/* Top row */}
      <div className="flex items-center justify-between p-3 xl:px-6 xl:py-4">
        <Tooltip label="Close sidebar" side="bottom" align="start">
          <button
            onClick={onToggle}
            className="rounded-lg p-2 text-[#ededf0] hover:bg-[#2f2f2f] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label="Close sidebar"
            disabled={isGenerating}
          >
            <PanelLeft size={24} strokeWidth={1.7} />
          </button>
        </Tooltip>
        <Tooltip label="New chat" side="bottom" align="end">
          <button
            onClick={() => onNewChat()}
            className="rounded-lg p-2 text-[#ededf0] hover:bg-[#2f2f2f] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label="Start a new chat"
            disabled={isGenerating}
          >
            <SquarePen size={24} strokeWidth={1.7} />
          </button>
        </Tooltip>
      </div>

      {/* Conversations list */}
      <div className="flex-1 overflow-y-auto scrollbar-thin px-3 py-3 xl:py-4">
        <div className="flex items-center justify-between gap-2 px-3">
          <span className="text-sm font-medium text-[#eee] 2xl:text-lg">
            History
          </span>
          {sortedConversations.length > 0 && (
            <button
              onClick={onClearAllChats}
              disabled={isGenerating}
              className="rounded-md py-1 text-sm text-[#ccc] 2xl:text-lg transition-colors hover:bg-[#2f2f2f] hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-50"
              aria-label={`Clear all history (${sortedConversations.length} conversations)`}
              title={`Clear all history (${sortedConversations.length})`}
            >
              Clear all
            </button>
          )}
        </div>
        <div className="mt-2 space-y-0.5">
          {sortedConversations.length === 0 ? (
            <p className="px-3 py-2 text-sm text-[#8e8e8e]">
              No conversations yet
            </p>
          ) : (
            sortedConversations.map((conv) => (
              <div
                key={conv.id}
                className={`group flex items-center gap-2 rounded-2xl pl-4 pr-2 py-1.5 2xl:py-2 text-left transition-colors ${
                  activeConversationId === conv.id
                    ? "chat-history-current"
                    : "text-[#b4b4b4] hover:bg-[#2f2f2f]"
                }`}
              >
                <button
                  onClick={() => onSwitchConversation(conv.id)}
                  disabled={isGenerating}
                  aria-current={activeConversationId === conv.id || undefined}
                  className="flex flex-1 min-h-8 items-center gap-3 text-left min-w-0 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <MessageSquare size={20} strokeWidth={1.7} className={activeConversationId === conv.id ? "shrink-0 text-[#77edb3]" : "shrink-0"} />
                  <span className="flex-1 truncate text-sm 2xl:text-lg">
                    {conv.title}
                  </span>
                </button>
                {conv.messageCount > 0 && (
                  <>
                    <span className="shrink-0 text-[11px] text-[#aaa]">
                      {formatDate(conv.updatedAt)}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteConversation(conv.id);
                      }}
                      disabled={isGenerating}
                      className="cursor-pointer rounded p-2 text-[#bbb] opacity-80 transition-all hover:opacity-100 hover:text-red-400 focus-visible:opacity-100 focus-visible:text-red-400 disabled:cursor-not-allowed disabled:opacity-50 md:opacity-70 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                      title="Delete conversation"
                      aria-label={`Delete conversation ${conv.title}`}
                    >
                      <Trash2 size={18} />
                    </button>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Bottom section */}
      <div className="border-t border-white/10 p-3 xl:p-5">
        <button
          onClick={onOpenSettings}
          disabled={isGenerating}
          title="Settings"
          className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-sm 2xl:text-lg text-[#eee] hover:bg-[#2f2f2f] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Settings size={24} strokeWidth={1.7} />
          Settings
        </button>
      </div>
    </div>
  );

  return (
    <>
      {isOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={onToggle}
        />
      ) : null}

      <div
        aria-hidden={!isOpen}
        inert={!isOpen || undefined}
        className={`fixed inset-y-0 left-0 z-50 bg-[#101012] transition-transform duration-300 md:hidden ${
          isOpen ? "translate-x-0" : "-translate-x-full pointer-events-none"
        }`}
      >
        {sidebarContent}
      </div>

      <div
        inert={!isOpen || undefined}
        className="hidden flex-shrink-0 overflow-hidden bg-[#101012] transition-all duration-300 md:block"
        style={{ width: isOpen ? "var(--sidebar-width)" : 0 }}
      >
        {sidebarContent}
      </div>
    </>
  );
}
