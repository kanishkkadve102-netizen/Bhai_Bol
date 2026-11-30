import React, { useMemo, useState } from "react";
import {
  Check,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { ChatRecord } from "../types";
import { getRelativeDayBucket } from "../db/bhaibolDb";

interface ChatSidebarProps {
  chats: ChatRecord[];
  activeChatId: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNewChat: () => void;
  onSelectChat: (chatId: string) => void;
  onRenameChat: (chatId: string, newTitle: string) => void;
  onDeleteChat: (chatId: string) => void;
}

const BUCKET_ORDER: Array<"Today" | "Yesterday" | "Earlier"> = [
  "Today",
  "Yesterday",
  "Earlier",
];

export const ChatSidebar: React.FC<ChatSidebarProps> = ({
  chats,
  activeChatId,
  mobileOpen,
  onCloseMobile,
  onNewChat,
  onSelectChat,
  onRenameChat,
  onDeleteChat,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  const groupedChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? chats.filter((c) => c.title.toLowerCase().includes(q))
      : chats;

    const groups: Record<"Today" | "Yesterday" | "Earlier", ChatRecord[]> = {
      Today: [],
      Yesterday: [],
      Earlier: [],
    };

    for (const chat of filtered) {
      const bucket = getRelativeDayBucket(chat.updatedAt);
      groups[bucket].push(chat);
    }

    return groups;
  }, [chats, searchQuery]);

  const startEditing = (chat: ChatRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingChatId(chat.id);
    setEditingTitle(chat.title);
  };

  const commitRename = (chatId: string) => {
    const clean = editingTitle.trim();
    if (clean) {
      onRenameChat(chatId, clean);
    }
    setEditingChatId(null);
    setEditingTitle("");
  };

  const cancelRename = () => {
    setEditingChatId(null);
    setEditingTitle("");
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white">
      {/* Top Action Header */}
      <div className="p-3 border-b border-[#E4E2DC] space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#0F6B4E] hover:bg-[#0B573F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>New chat</span>
          </button>

          {mobileOpen && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close chat history"
              className="xl:hidden min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center text-[#4B525C] hover:bg-[#F3F1EC] transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Search Chats */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#787E88] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats..."
            aria-label="Search past chats"
            className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-sm bg-[#FAF9F6] border border-[#E4E2DC] rounded-xl text-[#17191C] placeholder:text-[#787E88] focus:outline-2 focus:outline-[#0F6B4E]"
          />
        </div>
      </div>

      {/* Grouped Chat History List */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {BUCKET_ORDER.map((bucket) => {
          const items = groupedChats[bucket];
          if (items.length === 0) return null;

          return (
            <div key={bucket} className="space-y-1">
              <p className="px-2 text-[11px] font-semibold text-[#6E747E]">
                {bucket}
              </p>

              <div className="space-y-0.5">
                {items.map((chat) => {
                  const isActive = chat.id === activeChatId;
                  const isEditing = editingChatId === chat.id;

                  if (isEditing) {
                    return (
                      <div
                        key={chat.id}
                        className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-[#FAF9F6] border border-[#0F6B4E]"
                      >
                        <input
                          type="text"
                          value={editingTitle}
                          autoFocus
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") commitRename(chat.id);
                            if (e.key === "Escape") cancelRename();
                          }}
                          aria-label="Rename chat title"
                          className="flex-1 min-w-0 text-sm bg-transparent text-[#17191C] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitRename(chat.id)}
                          aria-label="Save chat title"
                          className="p-1 text-[#0F6B4E] hover:bg-[#ECFDF5] rounded-md"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={cancelRename}
                          aria-label="Cancel rename"
                          className="p-1 text-[#5A606A] hover:bg-[#ECEAE4] rounded-md"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={chat.id}
                      onClick={() => {
                        onSelectChat(chat.id);
                        onCloseMobile();
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelectChat(chat.id);
                          onCloseMobile();
                        }
                      }}
                      className={`group flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl text-sm cursor-pointer transition-colors min-h-[40px] ${
                        isActive
                          ? "bg-[#ECFDF5] text-[#065F46] font-semibold"
                          : "text-[#3F444C] hover:bg-[#F5F4F0]"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <MessageSquare
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isActive ? "text-[#0F6B4E]" : "text-[#787E88]"
                          }`}
                        />
                        <span className="truncate">{chat.title}</span>
                      </div>

                      <div className="flex items-center gap-0.5 opacity-100 xl:opacity-0 xl:group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={(e) => startEditing(chat, e)}
                          aria-label={`Rename ${chat.title}`}
                          className="p-1.5 rounded-lg text-[#5A606A] hover:text-[#17191C] hover:bg-white/80"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteChat(chat.id);
                          }}
                          aria-label={`Delete ${chat.title}`}
                          className="p-1.5 rounded-lg text-[#5A606A] hover:text-[#B91C1C] hover:bg-white/80"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {chats.length > 0 &&
          BUCKET_ORDER.every((b) => groupedChats[b].length === 0) && (
            <p className="text-xs text-[#6E747E] text-center py-6 px-2">
              No chats match "{searchQuery}"
            </p>
          )}
      </div>

      {/* Footer Note */}
      <div className="px-3.5 py-2.5 border-t border-[#E4E2DC] bg-[#FAF9F6] text-[11px] text-[#5A606A] shrink-0">
        New chat clears only conversation — Khata stays global across all chats.
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Permanent Left Sidebar (xl+) */}
      <aside
        aria-label="Chat History Sidebar"
        className="hidden xl:flex flex-col w-[248px] shrink-0 bg-white border border-[#E4E2DC] rounded-2xl overflow-hidden h-[calc(100vh-132px)] min-h-[600px] max-h-[850px]"
      >
        {sidebarContent}
      </aside>

      {/* Mobile / Tablet Slide-In Drawer (< xl) */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 xl:hidden flex bg-black/35 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Chat History"
          onClick={onCloseMobile}
        >
          <div
            className="w-[290px] max-w-[85vw] h-full bg-white border-r border-[#E4E2DC] shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
