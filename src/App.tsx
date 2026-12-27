import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import {
  Menu,
  MessageSquarePlus,
  Moon,
  PanelLeftOpen,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import type {
  AttachmentItem,
  ChatMessage,
  Conversation,
  ModelMode,
  StreamEvent,
  ThemeMode,
} from '../shared/types.ts';
import {
  loadConversations,
  loadLanguage,
  loadModelMode,
  loadTheme,
  saveConversations,
  saveLanguage,
  saveModelMode,
  saveTheme,
} from './lib/storage.ts';
import { getLanguageOption } from './lib/languages.ts';
import { createId, parseFollowups, stripMarkdownForSpeech } from './lib/utils.ts';
import { ChatComposer } from './components/ChatComposer.tsx';
import { MessageItem } from './components/MessageItem.tsx';
import { MobixLogo } from './components/MobixLogo.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { WelcomeScreen } from './components/WelcomeScreen.tsx';

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'js', 'mjs', 'cjs',
  'ts', 'tsx', 'jsx', 'py', 'html', 'htm', 'css', 'scss', 'sql',
  'xml', 'yaml', 'yml', 'toml', 'log', 'sh', 'java', 'c', 'cpp',
  'h', 'go', 'rs', 'rb', 'php', 'swift', 'kt',
]);

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsText(file);
  });
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [modelMode, setModelMode] = useState<ModelMode>(() => loadModelMode());
  const [language, setLanguage] = useState<string>(() => loadLanguage());
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations());
  const [activeId, setActiveId] = useState<string | null>(() => {
    const initial = loadConversations();
    if (initial.length === 0) return null;
    return [...initial].sort((a, b) => b.updatedAt - a.updatedAt)[0].id;
  });

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [webSearch, setWebSearch] = useState(false);
  const [deepResearch, setDeepResearch] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const nearBottomRef = useRef(true);
  const dragCounterRef = useRef(0);
  const noticeTimerRef = useRef<number | null>(null);

  const activeConversation = conversations.find((c) => c.id === activeId) ?? null;

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  // Persist model & language preferences
  useEffect(() => {
    saveModelMode(modelMode);
  }, [modelMode]);

  useEffect(() => {
    saveLanguage(language);
  }, [language]);

  // Persist conversations
  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  // Stop speech synthesis on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      abortRef.current?.abort();
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 4500);
  }, []);

  const handleStopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  }, []);

  const handleNewChat = useCallback(() => {
    abortRef.current?.abort();
    handleStopSpeaking();
    setIsStreaming(false);
    setActiveId(null);
    setInput('');
    setAttachments([]);
    nearBottomRef.current = true;
  }, [handleStopSpeaking]);

  // Keyboard shortcut: Ctrl/Cmd + K for New Chat
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleNewChat();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [handleNewChat]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    nearBottomRef.current = distance < 120;
  };

  // Auto-scroll smoothly when streaming or adding messages if user is near bottom
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !nearBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [activeConversation?.messages, isStreaming]);

  const handleAddFiles = useCallback(
    async (rawFiles: FileList | File[]) => {
      const files = Array.from(rawFiles);
      if (files.length === 0) return;

      const remainingSlots = 5 - attachments.length;
      if (remainingSlots <= 0) {
        showNotice('You can attach up to 5 files per message.');
        return;
      }

      const batch = files.slice(0, remainingSlots);
      if (files.length > remainingSlots) {
        showNotice(`Only the first ${remainingSlots} file(s) were added (max 5 per message).`);
      }

      setIsParsingFile(true);
      const added: AttachmentItem[] = [];

      for (const file of batch) {
        try {
          const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
          const mime = (file.type || '').toLowerCase();

          if (mime.startsWith('image/')) {
            if (file.size > 10 * 1024 * 1024) {
              showNotice(`${file.name} exceeds the 10 MB image limit.`);
              continue;
            }
            const supported = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
            const safeMime = supported.includes(mime) ? (mime === 'image/jpg' ? 'image/jpeg' : mime) : '';
            if (!safeMime) {
              showNotice(`Unsupported image type for ${file.name}. Use PNG, JPEG, WEBP, or GIF.`);
              continue;
            }
            const data = await readFileAsBase64(file);
            added.push({
              id: createId(),
              name: file.name,
              mimeType: safeMime,
              size: file.size,
              kind: 'image',
              data,
            });
          } else if (mime === 'application/pdf' || ext === 'pdf') {
            if (file.size > 15 * 1024 * 1024) {
              showNotice(`${file.name} exceeds the 15 MB PDF limit.`);
              continue;
            }
            const data = await readFileAsBase64(file);
            added.push({
              id: createId(),
              name: file.name,
              mimeType: 'application/pdf',
              size: file.size,
              kind: 'pdf',
              data,
            });
          } else if (
            ext === 'docx' ||
            mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          ) {
            if (file.size > 10 * 1024 * 1024) {
              showNotice(`${file.name} exceeds the 10 MB DOCX limit.`);
              continue;
            }
            const base64 = await readFileAsBase64(file);
            const res = await fetch('/api/parse-file', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name: file.name, mimeType: mime, data: base64 }),
            });
            const data = (await res.json()) as { text?: string; error?: string };
            if (!res.ok || !data.text) {
              showNotice(data.error || `Could not read ${file.name}.`);
              continue;
            }
            added.push({
              id: createId(),
              name: file.name,
              mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              size: file.size,
              kind: 'docx',
              textContent: data.text,
            });
          } else if (TEXT_EXTENSIONS.has(ext) || mime.startsWith('text/') || mime === 'application/json') {
            if (file.size > 1.5 * 1024 * 1024) {
              showNotice(`${file.name} exceeds the 1.5 MB text file limit.`);
              continue;
            }
            const textContent = await readFileAsText(file);
            added.push({
              id: createId(),
              name: file.name,
              mimeType: mime || 'text/plain',
              size: file.size,
              kind: 'text',
              textContent: textContent.slice(0, 60_000),
            });
          } else {
            showNotice(`Unsupported file format: ${file.name}`);
          }
        } catch (err) {
          showNotice(err instanceof Error ? err.message : `Failed to attach ${file.name}.`);
        }
      }

      if (added.length > 0) {
        setAttachments((prev) => [...prev, ...added].slice(0, 5));
      }
      setIsParsingFile(false);
    },
    [attachments.length, showNotice]
  );

  const generateConversationTitle = useCallback(async (conversationId: string, prompt: string) => {
    try {
      const res = await fetch('/api/title', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { title?: string };
      if (!data.title) return;
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, title: data.title! } : c))
      );
    } catch {
      // Keep fallback title if naming call fails
    }
  }, []);

  const streamAssistantTurn = useCallback(
    async (
      conversationId: string,
      historyMessages: ChatMessage[],
      assistantMsgId: string,
      options: { webSearch: boolean; deepResearch: boolean; modelMode: ModelMode }
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);

      const updateAssistant = (updater: (msg: ChatMessage) => ChatMessage) => {
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== conversationId) return c;
            return {
              ...c,
              updatedAt: Date.now(),
              messages: c.messages.map((m) => (m.id === assistantMsgId ? updater(m) : m)),
            };
          })
        );
      };

      try {
        const cleanHistory = historyMessages.filter((m) => {
          if (m.role === 'assistant') return !m.error && m.content.trim().length > 0;
          return m.content.trim().length > 0 || (m.attachments?.length ?? 0) > 0;
        });

        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            messages: cleanHistory.map((m) => ({
              role: m.role,
              content: m.content,
              attachments: m.attachments,
            })),
            modelMode: options.modelMode,
            webSearch: options.webSearch,
            deepResearch: options.deepResearch,
            language,
          }),
        });

        if (!res.ok || !res.body) {
          let errText = 'Unable to reach the AI service.';
          try {
            const errJson = (await res.json()) as { error?: string };
            if (errJson.error) errText = errJson.error;
          } catch {
            // Keep default error text
          }
          updateAssistant((m) => ({ ...m, isStreaming: false, error: errText }));
          setIsStreaming(false);
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const processFrame = (frame: string) => {
          const lines = frame.split('\n');
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;

            let event: StreamEvent;
            try {
              event = JSON.parse(jsonStr) as StreamEvent;
            } catch {
              continue;
            }

            if (event.type === 'meta') {
              updateAssistant((m) => ({ ...m, route: event.data }));
            } else if (event.type === 'thought') {
              updateAssistant((m) => ({
                ...m,
                thought: `${m.thought ?? ''}${event.text}`,
              }));
            } else if (event.type === 'delta') {
              updateAssistant((m) => ({
                ...m,
                content: `${m.content}${event.text}`,
              }));
            } else if (event.type === 'sources') {
              updateAssistant((m) => ({ ...m, sources: event.sources }));
            } else if (event.type === 'error') {
              updateAssistant((m) => ({
                ...m,
                isStreaming: false,
                error: event.message,
              }));
            } else if (event.type === 'done') {
              updateAssistant((m) => {
                const { followups } = parseFollowups(m.content);
                return {
                  ...m,
                  isStreaming: false,
                  followups,
                };
              });
            }
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            buffer += decoder.decode();
            if (buffer.trim()) {
              processFrame(buffer);
            }
            break;
          }

          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            processFrame(frame);
          }
        }

        // Ensure streaming flag clears if stream ended cleanly without explicit done
        updateAssistant((m) => {
          if (!m.isStreaming) return m;
          const { followups } = parseFollowups(m.content);
          return { ...m, isStreaming: false, followups };
        });
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          updateAssistant((m) => ({ ...m, isStreaming: false }));
        } else {
          updateAssistant((m) => ({
            ...m,
            isStreaming: false,
            error: err instanceof Error ? err.message : 'Connection interrupted. Please try again.',
          }));
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [language]
  );

  const sendMessage = useCallback(
    async (
      rawText?: string,
      overrideOptions?: { webSearch?: boolean; deepResearch?: boolean; attachments?: AttachmentItem[] }
    ) => {
      if (isStreaming || isParsingFile) return;

      const text = (rawText !== undefined ? rawText : input).trim();
      const msgAttachments = overrideOptions?.attachments ?? attachments;

      if (!text && msgAttachments.length === 0) return;

      handleStopSpeaking();
      const useSearch = overrideOptions?.webSearch ?? webSearch;
      const useDeep = overrideOptions?.deepResearch ?? deepResearch;
      if (overrideOptions?.webSearch !== undefined) setWebSearch(overrideOptions.webSearch);
      if (overrideOptions?.deepResearch !== undefined) setDeepResearch(overrideOptions.deepResearch);

      const userMsg: ChatMessage = {
        id: createId(),
        role: 'user',
        content: text || 'Please examine the attached file.',
        createdAt: Date.now(),
        attachments: msgAttachments.length > 0 ? msgAttachments : undefined,
      };

      const assistantMsg: ChatMessage = {
        id: createId(),
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        isStreaming: true,
      };

      nearBottomRef.current = true;
      setInput('');
      setAttachments([]);

      let convId = activeId;
      let isNewConversation = false;
      let historyForRequest: ChatMessage[] = [];

      if (!convId || !conversations.some((c) => c.id === convId)) {
        isNewConversation = true;
        convId = createId();
        const fallbackTitle = (text || msgAttachments[0]?.name || 'New Chat').slice(0, 46);
        const newConv: Conversation = {
          id: convId,
          title: fallbackTitle,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          messages: [userMsg, assistantMsg],
        };
        historyForRequest = [userMsg];
        setConversations((prev) => [newConv, ...prev]);
        setActiveId(convId);
      } else {
        const existing = conversations.find((c) => c.id === convId)!;
        historyForRequest = [...existing.messages, userMsg];
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? { ...c, updatedAt: Date.now(), messages: [...c.messages, userMsg, assistantMsg] }
              : c
          )
        );
      }

      if (isNewConversation && text && text.length > 52) {
        void generateConversationTitle(convId, text);
      }

      await streamAssistantTurn(convId, historyForRequest, assistantMsg.id, {
        webSearch: useSearch,
        deepResearch: useDeep,
        modelMode,
      });
    },
    [
      activeId,
      attachments,
      conversations,
      deepResearch,
      generateConversationTitle,
      handleStopSpeaking,
      input,
      isParsingFile,
      isStreaming,
      modelMode,
      streamAssistantTurn,
      webSearch,
    ]
  );

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
  }, []);

  const handleRegenerate = useCallback(
    async (assistantMessageId: string) => {
      if (!activeConversation || isStreaming) return;
      handleStopSpeaking();

      const idx = activeConversation.messages.findIndex((m) => m.id === assistantMessageId);
      if (idx <= 0) return;

      const historyUpToUser = activeConversation.messages.slice(0, idx);
      const newAssistantId = createId();
      const newAssistant: ChatMessage = {
        id: newAssistantId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        isStreaming: true,
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? { ...c, updatedAt: Date.now(), messages: [...historyUpToUser, newAssistant] }
            : c
        )
      );

      nearBottomRef.current = true;
      await streamAssistantTurn(activeConversation.id, historyUpToUser, newAssistantId, {
        webSearch,
        deepResearch,
        modelMode,
      });
    },
    [activeConversation, deepResearch, handleStopSpeaking, isStreaming, modelMode, streamAssistantTurn, webSearch]
  );

  const handleEditSubmit = useCallback(
    async (userMessageId: string, newContent: string) => {
      if (!activeConversation || isStreaming) return;
      handleStopSpeaking();

      const idx = activeConversation.messages.findIndex((m) => m.id === userMessageId);
      if (idx < 0) return;

      const prior = activeConversation.messages.slice(0, idx);
      const editedUser: ChatMessage = {
        ...activeConversation.messages[idx],
        content: newContent,
        createdAt: Date.now(),
      };
      const newAssistantId = createId();
      const newAssistant: ChatMessage = {
        id: newAssistantId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        isStreaming: true,
      };

      const history = [...prior, editedUser];
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? { ...c, updatedAt: Date.now(), messages: [...history, newAssistant] }
            : c
        )
      );

      nearBottomRef.current = true;
      await streamAssistantTurn(activeConversation.id, history, newAssistantId, {
        webSearch,
        deepResearch,
        modelMode,
      });
    },
    [activeConversation, deepResearch, handleStopSpeaking, isStreaming, modelMode, streamAssistantTurn, webSearch]
  );

  const handleFeedback = useCallback(
    (messageId: string, feedback: 'up' | 'down') => {
      if (!activeId) return;
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== activeId) return c;
          return {
            ...c,
            messages: c.messages.map((m) =>
              m.id === messageId
                ? { ...m, feedback: m.feedback === feedback ? null : feedback }
                : m
            ),
          };
        })
      );
    },
    [activeId]
  );

  const handleCopy = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        showNotice('Could not copy to clipboard.');
      }
    },
    [showNotice]
  );

  const handleToggleSpeak = useCallback(
    (messageId: string, content: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        showNotice('Text-to-speech is not supported in this browser.');
        return;
      }

      if (speakingId === messageId) {
        window.speechSynthesis.cancel();
        setSpeakingId(null);
        return;
      }

      window.speechSynthesis.cancel();
      const plain = stripMarkdownForSpeech(content);
      if (!plain) return;

      const utterance = new SpeechSynthesisUtterance(plain);
      utterance.lang = getLanguageOption(language).speechCode;
      utterance.rate = 1.02;
      utterance.onend = () => setSpeakingId(null);
      utterance.onerror = () => setSpeakingId(null);
      setSpeakingId(messageId);
      window.speechSynthesis.speak(utterance);
    },
    [language, showNotice, speakingId]
  );

  const handleRenameConversation = useCallback((id: string, title: string) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
  }, []);

  const handleDeleteConversation = useCallback(
    (id: string) => {
      if (id === activeId) {
        abortRef.current?.abort();
        handleStopSpeaking();
        setIsStreaming(false);
      }
      setConversations((prev) => {
        const next = prev.filter((c) => c.id !== id);
        if (id === activeId) {
          setActiveId(next.length > 0 ? next[0].id : null);
        }
        return next;
      });
    },
    [activeId, handleStopSpeaking]
  );

  const handleClearAll = useCallback(() => {
    abortRef.current?.abort();
    handleStopSpeaking();
    setIsStreaming(false);
    setConversations([]);
    setActiveId(null);
  }, [handleStopSpeaking]);

  // Drag-and-drop file handlers
  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragCounterRef.current += 1;
    if (e.dataTransfer.types.includes('Files')) {
      setIsDragging(true);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDragging(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleAddFiles(e.dataTransfer.files);
    }
  };

  const lastAssistantId = activeConversation
    ? [...activeConversation.messages].reverse().find((m) => m.role === 'assistant')?.id ?? null
    : null;

  return (
    <div className="h-dvh w-full flex overflow-hidden bg-white dark:bg-[#0D0F12] text-zinc-900 dark:text-zinc-100">
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        theme={theme}
        isOpen={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
        onCollapseDesktop={() => setSidebarOpen(false)}
        onNewChat={handleNewChat}
        onSelectConversation={(id) => {
          handleStopSpeaking();
          setActiveId(id);
          nearBottomRef.current = true;
        }}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
        onClearAll={handleClearAll}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      />

      {/* Main chat pane */}
      <div
        className="relative flex-1 flex flex-col min-w-0 h-full"
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {/* Minimal top bar */}
        <header className="flex items-center justify-between gap-4 px-3 sm:px-5 h-14 border-b border-zinc-200/70 dark:border-zinc-800/70 shrink-0 bg-white/90 dark:bg-[#0D0F12]/90 backdrop-blur-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className={`inline-flex items-center justify-center w-9 h-9 rounded-lg text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0 ${
                sidebarOpen ? 'lg:hidden' : ''
              }`}
              aria-label="Toggle sidebar"
              title="Toggle sidebar"
            >
              {sidebarOpen ? (
                <Menu className="w-5 h-5" />
              ) : (
                <>
                  <Menu className="w-5 h-5 lg:hidden" />
                  <PanelLeftOpen className="w-4 h-4 hidden lg:block" />
                </>
              )}
            </button>

            <div className={`flex items-center gap-2 whitespace-nowrap shrink-0 ${sidebarOpen ? 'lg:hidden' : ''}`}>
              <MobixLogo size={24} />
              <span className="text-[15px] font-bold tracking-tight">MOBIX</span>
            </div>

            {activeConversation && (
              <span className="hidden lg:block text-sm font-medium text-zinc-700 dark:text-zinc-300 truncate max-w-[420px]">
                {activeConversation.title}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeConversation && (
              <button
                type="button"
                onClick={handleNewChat}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium text-zinc-700 hover:text-zinc-950 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
                title="New chat (Ctrl K)"
              >
                <MessageSquarePlus className="w-4 h-4" />
                <span className="hidden sm:inline">New chat</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Subtle notice toast */}
        {notice && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 max-w-[90vw] flex items-center gap-2.5 px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#191D26] shadow-lg text-xs text-zinc-800 dark:text-zinc-200">
            <span className="leading-snug">{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 shrink-0"
              aria-label="Dismiss notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Drag-and-drop overlay */}
        {isDragging && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-white/85 dark:bg-[#0D0F12]/85 backdrop-blur-sm border-2 border-dashed border-blue-500 m-3 rounded-2xl pointer-events-none">
            <div className="flex flex-col items-center gap-2 text-center px-4">
              <Upload className="w-8 h-8 text-blue-600 dark:text-blue-400" />
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Drop files or images to analyze
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                Images, PDF, DOCX, CSV, TXT, or code files
              </div>
            </div>
          </div>
        )}

        {/* Scrollable chat viewport */}
        <main
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto flex flex-col"
        >
          {!activeConversation || activeConversation.messages.length === 0 ? (
            <WelcomeScreen
              onSelectSuggestion={(prompt, options) => {
                void sendMessage(prompt, options);
              }}
            />
          ) : (
            <div className="mx-auto w-full max-w-[780px] px-4 sm:px-6 py-7 space-y-7">
              {activeConversation.messages.map((msg) => (
                <MessageItem
                  key={msg.id}
                  message={msg}
                  theme={theme}
                  isLatestAssistant={msg.id === lastAssistantId}
                  isSpeaking={speakingId === msg.id}
                  isStreamingGlobal={isStreaming}
                  onCopy={handleCopy}
                  onRegenerate={handleRegenerate}
                  onEditSubmit={handleEditSubmit}
                  onFeedback={handleFeedback}
                  onToggleSpeak={handleToggleSpeak}
                  onSelectFollowup={(q) => void sendMessage(q)}
                />
              ))}
              <div className="h-2" />
            </div>
          )}
        </main>

        {/* Bottom composer */}
        <ChatComposer
          input={input}
          attachments={attachments}
          isParsingFile={isParsingFile}
          isStreaming={isStreaming}
          modelMode={modelMode}
          language={language}
          webSearch={webSearch}
          deepResearch={deepResearch}
          onInputChange={setInput}
          onAddFiles={(files) => void handleAddFiles(files)}
          onRemoveAttachment={(id) =>
            setAttachments((prev) => prev.filter((a) => a.id !== id))
          }
          onModelModeChange={setModelMode}
          onLanguageChange={setLanguage}
          onToggleWebSearch={() => {
            setWebSearch((prev) => {
              const next = !prev;
              if (!next && deepResearch) setDeepResearch(false);
              return next;
            });
          }}
          onToggleDeepResearch={() => {
            setDeepResearch((prev) => {
              const next = !prev;
              if (next) setWebSearch(true);
              return next;
            });
          }}
          onSend={() => void sendMessage()}
          onStop={handleStop}
          onVoiceError={showNotice}
        />
      </div>
    </div>
  );
}
