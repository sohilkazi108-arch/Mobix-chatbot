import { useEffect, useRef, useState, type ChangeEvent, type ClipboardEvent, type KeyboardEvent } from 'react';
import {
  ArrowUp,
  ChevronDown,
  FileText,
  Globe,
  Languages,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  Square,
  Telescope,
  X,
} from 'lucide-react';
import type { AttachmentItem, ModelMode } from '../../shared/types.ts';
import { INDIAN_LANGUAGES, getLanguageOption } from '../lib/languages.ts';
import { formatFileSize } from '../lib/utils.ts';

const MODEL_OPTIONS: Array<{ id: ModelMode; label: string; detail: string }> = [
  { id: 'auto', label: 'Auto', detail: 'Fast smart routing' },
  { id: 'fast', label: 'Fast', detail: 'Instant replies' },
  { id: 'balanced', label: 'Balanced', detail: 'Reasoning, code & vision' },
  { id: 'deep', label: 'Deep', detail: 'Complex analysis & math' },
];

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface ChatComposerProps {
  input: string;
  attachments: AttachmentItem[];
  isParsingFile: boolean;
  isStreaming: boolean;
  modelMode: ModelMode;
  language: string;
  webSearch: boolean;
  deepResearch: boolean;
  onInputChange: (value: string) => void;
  onAddFiles: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  onModelModeChange: (mode: ModelMode) => void;
  onLanguageChange: (language: string) => void;
  onToggleWebSearch: () => void;
  onToggleDeepResearch: () => void;
  onSend: () => void;
  onStop: () => void;
  onVoiceError: (message: string) => void;
}

export function ChatComposer({
  input,
  attachments,
  isParsingFile,
  isStreaming,
  modelMode,
  language,
  webSearch,
  deepResearch,
  onInputChange,
  onAddFiles,
  onRemoveAttachment,
  onModelModeChange,
  onLanguageChange,
  onToggleWebSearch,
  onToggleDeepResearch,
  onSend,
  onStop,
  onVoiceError,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const modelMenuRef = useRef<HTMLDivElement | null>(null);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const baseInputRef = useRef('');

  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input]);

  // Close menus on outside click
  useEffect(() => {
    if (!modelMenuOpen && !langMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [modelMenuOpen, langMenuOpen]);

  // Stop recognition on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
    };
  }, []);

  const canSend = !isStreaming && !isParsingFile && (input.trim().length > 0 || attachments.length > 0);
  const activeModel = MODEL_OPTIONS.find((m) => m.id === modelMode) ?? MODEL_OPTIONS[0];
  const activeLang = getLanguageOption(language);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canSend) onSend();
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onAddFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData.items);
    const files: File[] = [];
    for (const item of items) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      onAddFiles(files);
    }
  };

  const toggleVoice = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      onVoiceError('Voice input is not supported in this browser. Try Chrome, Edge, or Safari.');
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = language === 'auto' ? (navigator.language || 'en-IN') : activeLang.speechCode;
      baseInputRef.current = input.trim() ? `${input.trim()} ` : '';

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i += 1) {
          transcript += event.results[i][0].transcript;
        }
        onInputChange(`${baseInputRef.current}${transcript}`);
      };

      recognition.onerror = (event: { error: string }) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          onVoiceError('Microphone access was denied. Please allow microphone permissions to use voice input.');
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          onVoiceError(`Voice input error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      onVoiceError('Could not start voice input. Please try again.');
    }
  };

  return (
    <div className="px-3 sm:px-6 pb-4 pt-2 bg-gradient-to-t from-white via-white to-white/0 dark:from-[#0D0F12] dark:via-[#0D0F12] dark:to-[#0D0F12]/0">
      <div className="mx-auto w-full max-w-[780px]">
        <div className="rounded-[22px] border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-[#151820] shadow-[0_6px_24px_-12px_rgba(0,0,0,0.12)] dark:shadow-[0_8px_28px_-14px_rgba(0,0,0,0.65)] transition-colors focus-within:border-zinc-400 dark:focus-within:border-zinc-500">
          {/* Attachment previews */}
          {(attachments.length > 0 || isParsingFile) && (
            <div className="flex flex-wrap items-center gap-2 px-3.5 pt-3">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="group relative flex items-center gap-2 pl-1.5 pr-2 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#1C2029] text-xs"
                >
                  {att.kind === 'image' && att.data ? (
                    <img
                      src={`data:${att.mimeType};base64,${att.data}`}
                      alt={att.name}
                      className="w-8 h-8 rounded-lg object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-8 h-8 rounded-lg bg-zinc-200/70 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 text-zinc-600 dark:text-zinc-300" />
                    </span>
                  )}
                  <div className="min-w-0 max-w-[140px]">
                    <div className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                      {att.name}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {formatFileSize(att.size)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveAttachment(att.id)}
                    className="ml-0.5 p-1 rounded-md text-zinc-400 hover:text-zinc-900 hover:bg-zinc-200 dark:hover:text-white dark:hover:bg-zinc-700 transition-colors"
                    aria-label={`Remove ${att.name}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {isParsingFile && (
                <div className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Reading file...</span>
                </div>
              )}
            </div>
          )}

          {/* Textarea */}
          <div className="px-4 pt-3.5 pb-1.5">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => onInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder={
                isListening
                  ? `Listening (${activeLang.label})...`
                  : language !== 'auto'
                  ? `Ask MOBIX in ${activeLang.label}...`
                  : 'Ask MOBIX anything in any language...'
              }
              className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none max-h-[200px]"
              aria-label="Message MOBIX"
            />
          </div>

          {/* Bottom toolbar */}
          <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5 pt-1">
            <div className="flex items-center gap-1">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.docx,.txt,.md,.csv,.json,.js,.ts,.tsx,.jsx,.py,.html,.css,.sql,.xml,.yaml,.yml,.log"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
                aria-label="Attach files or images"
                title="Attach images, PDF, DOCX, CSV, TXT, or code"
              >
                <Paperclip className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                onClick={onToggleWebSearch}
                className={`inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  webSearch || deepResearch
                    ? 'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 border border-transparent'
                }`}
                aria-pressed={webSearch || deepResearch}
                title="Search the live web with citations"
              >
                <Globe className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Search</span>
              </button>

              <button
                type="button"
                onClick={onToggleDeepResearch}
                className={`inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  deepResearch
                    ? 'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 border border-transparent'
                }`}
                aria-pressed={deepResearch}
                title="Multi-angle deep research synthesis with web grounding"
              >
                <Telescope className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Deep research</span>
              </button>

              {/* Language selector (supports all 22 Indian languages + Auto) */}
              <div ref={langMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setLangMenuOpen((prev) => !prev);
                    setModelMenuOpen(false);
                  }}
                  className={`inline-flex items-center gap-1 h-9 px-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    language !== 'auto'
                      ? 'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30'
                      : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 border border-transparent'
                  }`}
                  aria-haspopup="listbox"
                  aria-expanded={langMenuOpen}
                  title="Select reply & voice language (all Indian languages supported)"
                >
                  <Languages className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">{language === 'auto' ? 'Lang' : activeLang.label}</span>
                  <ChevronDown className="w-3 h-3 opacity-70" />
                </button>

                {langMenuOpen && (
                  <div
                    role="listbox"
                    className="absolute bottom-full left-0 mb-2 w-56 max-h-72 overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#181C24] shadow-lg p-1.5 z-20"
                  >
                    {INDIAN_LANGUAGES.map((opt) => {
                      const selected = opt.code === language;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            onLanguageChange(opt.code);
                            setLangMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2 text-left px-2.5 py-2 rounded-lg text-xs transition-colors ${
                            selected
                              ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white font-semibold'
                              : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                          }`}
                        >
                          <span className="truncate">{opt.label}</span>
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
                            {opt.native}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Model selector */}
              <div ref={modelMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setModelMenuOpen((prev) => !prev);
                    setLangMenuOpen(false);
                  }}
                  className="inline-flex items-center gap-1 h-9 px-2.5 rounded-xl text-xs font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
                  aria-haspopup="listbox"
                  aria-expanded={modelMenuOpen}
                >
                  <span>{activeModel.label}</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                </button>

                {modelMenuOpen && (
                  <div
                    role="listbox"
                    className="absolute bottom-full left-0 mb-2 w-56 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#181C24] shadow-lg p-1.5 z-20"
                  >
                    {MODEL_OPTIONS.map((opt) => {
                      const selected = opt.id === modelMode;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            onModelModeChange(opt.id);
                            setModelMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg transition-colors ${
                            selected
                              ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white'
                              : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                          }`}
                        >
                          <div className="text-xs font-semibold">{opt.label}</div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {opt.detail}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleVoice}
                className={`inline-flex items-center justify-center w-9 h-9 rounded-xl transition-colors shrink-0 ${
                  isListening
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800'
                }`}
                aria-label={isListening ? 'Stop voice input' : 'Voice input'}
                title={isListening ? 'Stop listening' : `Voice input (${activeLang.label})`}
              >
                {isListening ? <MicOff className="w-[18px] h-[18px]" /> : <Mic className="w-[18px] h-[18px]" />}
              </button>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStop}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white transition-colors shrink-0"
                  aria-label="Stop generating"
                  title="Stop generating"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSend}
                  disabled={!canSend}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:bg-zinc-200 disabled:text-zinc-400 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-600 transition-colors shrink-0"
                  aria-label="Send message"
                  title="Send message"
                >
                  <ArrowUp className="w-[18px] h-[18px]" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Quiet capability hint */}
        <p className="mt-2.5 text-center text-[11px] text-zinc-500 dark:text-zinc-400">
          MOBIX supports all 22 Indian languages & English · Images, PDF, DOCX, CSV, code, voice, and web search.
        </p>
      </div>
    </div>
  );
}
