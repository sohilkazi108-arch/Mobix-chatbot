import { useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileText,
  Pencil,
  RotateCcw,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from 'lucide-react';
import type { ChatMessage, ThemeMode } from '../../shared/types.ts';
import { formatFileSize, getHostname, isSafeUrl, parseFollowups } from '../lib/utils.ts';
import { MarkdownRenderer } from './MarkdownRenderer.tsx';
import { MobixLogo } from './MobixLogo.tsx';

interface MessageItemProps {
  message: ChatMessage;
  theme: ThemeMode;
  isLatestAssistant: boolean;
  isSpeaking: boolean;
  isStreamingGlobal: boolean;
  onCopy: (text: string) => void;
  onRegenerate: (messageId: string) => void;
  onEditSubmit: (messageId: string, newContent: string) => void;
  onFeedback: (messageId: string, feedback: 'up' | 'down') => void;
  onToggleSpeak: (messageId: string, content: string) => void;
  onSelectFollowup: (question: string) => void;
}

export function MessageItem({
  message,
  theme,
  isLatestAssistant,
  isSpeaking,
  isStreamingGlobal,
  onCopy,
  onRegenerate,
  onEditSubmit,
  onFeedback,
  onToggleSpeak,
  onSelectFollowup,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [thoughtOpen, setThoughtOpen] = useState(false);

  const handleCopy = () => {
    const { cleanText } = parseFollowups(message.content);
    onCopy(cleanText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (message.role === 'user') {
    return (
      <div className="flex flex-col items-end gap-2 mobix-enter">
        {/* Attachments */}
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2 max-w-[85%] sm:max-w-[75%]">
            {message.attachments.map((att) =>
              att.kind === 'image' && att.data ? (
                <div
                  key={att.id}
                  className="overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900"
                >
                  <img
                    src={`data:${att.mimeType};base64,${att.data}`}
                    alt={att.name}
                    className="max-h-52 max-w-[260px] object-cover block"
                  />
                </div>
              ) : (
                <div
                  key={att.id}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#161920] text-xs"
                >
                  <FileText className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-800 dark:text-zinc-200 truncate max-w-[180px]">
                      {att.name}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {formatFileSize(att.size)}
                    </div>
                  </div>
                </div>
              )
            )}
          </div>
        )}

        {isEditing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = draft.trim();
              if (!trimmed) return;
              setIsEditing(false);
              onEditSubmit(message.id, trimmed);
            }}
            className="w-full max-w-[88%] sm:max-w-[78%] rounded-2xl border border-blue-500 bg-white dark:bg-[#151820] p-3"
          >
            <textarea
              autoFocus
              rows={Math.min(8, Math.max(2, draft.split('\n').length))}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setIsEditing(false);
                  setDraft(message.content);
                }
              }}
              className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-zinc-900 dark:text-zinc-100 focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2 mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setDraft(message.content);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isStreamingGlobal || !draft.trim()}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white disabled:opacity-50 transition-colors"
              >
                Save & resend
              </button>
            </div>
          </form>
        ) : (
          <div className="group flex items-start justify-end gap-2 max-w-[88%] sm:max-w-[78%]">
            {!isStreamingGlobal && (
              <button
                type="button"
                onClick={() => {
                  setDraft(message.content);
                  setIsEditing(true);
                }}
                className="mt-2 p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 dark:hover:text-zinc-200 dark:hover:bg-zinc-800 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity shrink-0"
                aria-label="Edit message"
                title="Edit message"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
            <div className="rounded-2xl rounded-tr-md px-4 py-2.5 bg-zinc-100 dark:bg-[#1B1F27] text-zinc-900 dark:text-zinc-100 text-[15px] leading-relaxed whitespace-pre-wrap break-words">
              {message.content}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Assistant message
  const { cleanText, followups } = parseFollowups(message.content);
  const displayFollowups = message.followups && message.followups.length > 0 ? message.followups : followups;
  const hasContent = cleanText.trim().length > 0;

  return (
    <div className="flex items-start gap-3.5 mobix-enter">
      <div className="mt-0.5 shrink-0">
        <MobixLogo size={26} />
      </div>

      <div className="flex-1 min-w-0">
        {/* Quiet unboxed route metadata */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">MOBIX</span>
          {message.route && (
            <>
              <span aria-hidden="true">·</span>
              <span>{message.route.intentLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{message.route.modelLabel}</span>
              {message.route.webSearchUsed && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{message.route.deepResearchUsed ? 'Deep research' : 'Web search'}</span>
                </>
              )}
            </>
          )}
        </div>

        {/* Collapsible Thought Process when provided by Gemini */}
        {message.thought && message.thought.trim().length > 0 && (
          <div className="mb-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#13161C] overflow-hidden">
            <button
              type="button"
              onClick={() => setThoughtOpen((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors"
            >
              <span>Thought process</span>
              {thoughtOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {thoughtOpen && (
              <div className="px-3.5 pb-3 pt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400 border-t border-zinc-200/70 dark:border-zinc-800/70 whitespace-pre-wrap">
                {message.thought}
              </div>
            )}
          </div>
        )}

        {/* Streaming waiting state before first token */}
        {message.isStreaming && !hasContent && !message.error && (
          <div className="py-2 flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
            <span className="inline-flex gap-1" aria-hidden="true">
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 dark:bg-zinc-500 animate-bounce [animation-delay:-0.2s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 dark:bg-zinc-500 animate-bounce [animation-delay:-0.1s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 dark:bg-zinc-500 animate-bounce" />
            </span>
            <span>
              {message.route?.deepResearchUsed
                ? 'Researching across web sources...'
                : message.route?.webSearchUsed
                ? 'Searching the web...'
                : 'Thinking...'}
            </span>
          </div>
        )}

        {/* Stopped or empty response fallback */}
        {!message.isStreaming && !hasContent && !message.error && (
          <div className="py-1.5 flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
            <span>Response stopped before any text was received.</span>
            {!isStreamingGlobal && (
              <button
                type="button"
                onClick={() => onRegenerate(message.id)}
                className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        {/* Main response markdown */}
        {hasContent && (
          <MarkdownRenderer
            content={cleanText}
            theme={theme}
            isStreaming={Boolean(message.isStreaming)}
          />
        )}

        {/* Error notice */}
        {message.error && (
          <div className="mt-3 flex items-start gap-2.5 px-3.5 py-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="leading-snug">{message.error}</p>
              {!isStreamingGlobal && (
                <button
                  type="button"
                  onClick={() => onRegenerate(message.id)}
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium underline underline-offset-2 hover:opacity-80"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Try again</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Grounded Web Sources */}
        {!message.isStreaming && message.sources && message.sources.length > 0 && (
          <div className="mt-4 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">
              Sources · {message.sources.length}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {message.sources.map((src, idx) => {
                const safeUrl = isSafeUrl(src.url);
                if (!safeUrl) return null;
                return (
                  <a
                    key={`${safeUrl}-${idx}`}
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-start justify-between gap-2 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#13161C] hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors min-w-0"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                        {src.title || getHostname(safeUrl)}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        {getHostname(safeUrl)}
                      </div>
                    </div>
                    <ExternalLink className="w-3 h-3 text-zinc-400 group-hover:text-blue-500 shrink-0 mt-0.5" />
                  </a>
                );
              })}
            </div>
          </div>
        )}

        {/* Action bar */}
        {!message.isStreaming && hasContent && (
          <div className="mt-2.5 flex items-center gap-0.5 text-zinc-500 dark:text-zinc-400">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs hover:text-zinc-900 hover:bg-zinc-100 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              aria-label="Copy response"
              title="Copy"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSpeak(message.id, cleanText)}
              className={`inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs transition-colors ${
                isSpeaking
                  ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10'
                  : 'hover:text-zinc-900 hover:bg-zinc-100 dark:hover:text-zinc-100 dark:hover:bg-zinc-800'
              }`}
              aria-label={isSpeaking ? 'Stop reading aloud' : 'Read aloud'}
              title={isSpeaking ? 'Stop' : 'Read aloud'}
            >
              {isSpeaking ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isSpeaking ? 'Stop' : 'Listen'}</span>
            </button>

            {!isStreamingGlobal && (
              <button
                type="button"
                onClick={() => onRegenerate(message.id)}
                className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs hover:text-zinc-900 hover:bg-zinc-100 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                aria-label="Regenerate response"
                title="Regenerate"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Regenerate</span>
              </button>
            )}

            <div className="w-px h-3.5 bg-zinc-200 dark:bg-zinc-800 mx-1" aria-hidden="true" />

            <button
              type="button"
              onClick={() => onFeedback(message.id, 'up')}
              className={`p-1.5 rounded-lg transition-colors ${
                message.feedback === 'up'
                  ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10'
                  : 'hover:text-zinc-900 hover:bg-zinc-100 dark:hover:text-zinc-100 dark:hover:bg-zinc-800'
              }`}
              aria-label="Helpful response"
              title="Helpful"
            >
              <ThumbsUp className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onFeedback(message.id, 'down')}
              className={`p-1.5 rounded-lg transition-colors ${
                message.feedback === 'down'
                  ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10'
                  : 'hover:text-zinc-900 hover:bg-zinc-100 dark:hover:text-zinc-100 dark:hover:bg-zinc-800'
              }`}
              aria-label="Unhelpful response"
              title="Needs improvement"
            >
              <ThumbsDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Follow-up suggestions (shown only on latest completed assistant turn) */}
        {isLatestAssistant && !message.isStreaming && displayFollowups.length > 0 && !isStreamingGlobal && (
          <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800/70">
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">
              Suggested follow-ups
            </div>
            <div className="flex flex-col gap-1.5">
              {displayFollowups.map((q, idx) => (
                <button
                  key={`${q}-${idx}`}
                  type="button"
                  onClick={() => onSelectFollowup(q)}
                  className="text-left px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] hover:bg-zinc-50 dark:hover:bg-[#191D26] hover:border-zinc-300 dark:hover:border-zinc-700 text-[13px] text-zinc-700 dark:text-zinc-300 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
