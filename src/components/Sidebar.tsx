import { useMemo, useState } from 'react';
import {
  Check,
  MessageSquarePlus,
  Moon,
  Pencil,
  Search,
  Sun,
  Trash2,
  X,
  PanelLeftClose,
} from 'lucide-react';
import type { Conversation, ThemeMode } from '../../shared/types.ts';
import { groupConversationsByDate } from '../lib/utils.ts';
import { MobixLogo } from './MobixLogo.tsx';

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  theme: ThemeMode;
  isOpen: boolean;
  onCloseMobile: () => void;
  onCollapseDesktop: () => void;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onClearAll: () => void;
  onToggleTheme: () => void;
}

export function Sidebar({
  conversations,
  activeId,
  theme,
  isOpen,
  onCloseMobile,
  onCollapseDesktop,
  onNewChat,
  onSelectConversation,
  onRenameConversation,
  onDeleteConversation,
  onClearAll,
  onToggleTheme,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [conversations, searchQuery]);

  const groups = useMemo(() => groupConversationsByDate(filtered), [filtered]);

  const startEditing = (conv: Conversation) => {
    setConfirmDeleteId(null);
    setEditingId(conv.id);
    setEditTitle(conv.title);
  };

  const commitRename = () => {
    if (editingId && editTitle.trim()) {
      onRenameConversation(editingId, editTitle.trim().slice(0, 80));
    }
    setEditingId(null);
    setEditTitle('');
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 flex flex-col w-[272px] shrink-0 border-r border-zinc-200 dark:border-zinc-800/90 bg-zinc-50 dark:bg-[#111419] transition-transform duration-200 ease-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:hidden'
        }`}
        aria-label="Conversation history"
      >
        {/* Top brand + collapse */}
        <div className="flex items-center justify-between gap-3 px-4 h-14 border-b border-zinc-200/70 dark:border-zinc-800/70">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="flex items-center gap-2.5 text-zinc-900 dark:text-zinc-100 whitespace-nowrap shrink-0"
          >
            <MobixLogo size={26} />
            <span className="text-[15px] font-bold tracking-tight">MOBIX</span>
          </button>

          <button
            type="button"
            onClick={onCollapseDesktop}
            className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="inline-flex lg:hidden items-center justify-center w-9 h-9 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* New chat & search */}
        <div className="px-3 pt-3 pb-2 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            <span className="flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4 shrink-0" />
              <span>New chat</span>
            </span>
            <kbd className="hidden sm:inline font-mono text-[11px] opacity-65">Ctrl K</kbd>
          </button>

          {conversations.length > 0 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chats..."
                className="w-full pl-8 pr-7 py-2 rounded-lg text-xs bg-white dark:bg-[#171B22] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-500 dark:focus:border-blue-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* History list */}
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-4">
          {groups.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                {searchQuery ? 'No matching conversations.' : 'Your conversation history will appear here.'}
              </p>
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.label}>
                <div className="px-2.5 pb-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  {group.label}
                </div>
                <ul className="space-y-0.5">
                  {group.items.map((conv) => {
                    const isActive = conv.id === activeId;
                    const isEditing = conv.id === editingId;
                    const isConfirmingDelete = conv.id === confirmDeleteId;

                    if (isEditing) {
                      return (
                        <li key={conv.id} className="px-2 py-1">
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              commitRename();
                            }}
                            className="flex items-center gap-1"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setEditingId(null);
                                  setEditTitle('');
                                }
                              }}
                              className="flex-1 min-w-0 px-2 py-1.5 rounded-lg text-xs bg-white dark:bg-[#1A1F28] border border-blue-500 text-zinc-900 dark:text-zinc-100 focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="p-1.5 rounded-md text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10"
                              aria-label="Save title"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="p-1.5 rounded-md text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                              aria-label="Cancel rename"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        </li>
                      );
                    }

                    return (
                      <li key={conv.id} className="group relative">
                        <div
                          className={`flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 text-[13px] transition-colors ${
                            isActive
                              ? 'bg-zinc-200/80 dark:bg-zinc-800/90 text-zinc-950 dark:text-white font-medium'
                              : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onSelectConversation(conv.id);
                              onCloseMobile();
                            }}
                            className="flex-1 min-w-0 text-left truncate"
                            title={conv.title}
                          >
                            {conv.title}
                          </button>

                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteConversation(conv.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-1.5 py-0.5 rounded text-[11px] font-medium bg-red-600 text-white hover:bg-red-700 transition-colors"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                                aria-label="Cancel delete"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  startEditing(conv);
                                }}
                                className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                                aria-label="Rename conversation"
                                title="Rename"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteId(conv.id);
                                }}
                                className="p-1 rounded text-zinc-500 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400"
                                aria-label="Delete conversation"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </div>

        {/* Footer controls */}
        <div className="px-3 py-3 border-t border-zinc-200/70 dark:border-zinc-800/70 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          </button>

          {conversations.length > 0 && (
            confirmClear ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="px-2 py-1.5 rounded-md text-xs font-medium bg-red-600 text-white hover:bg-red-700 transition-colors whitespace-nowrap"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="p-1.5 rounded-md text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                  aria-label="Cancel clear history"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-500 hover:text-red-600 hover:bg-red-50 dark:text-zinc-400 dark:hover:text-red-400 dark:hover:bg-red-500/10 transition-colors whitespace-nowrap shrink-0"
                title="Clear all conversations"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear all</span>
              </button>
            )
          )}
        </div>
      </aside>
    </>
  );
}
