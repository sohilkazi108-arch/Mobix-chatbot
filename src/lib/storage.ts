import type { Conversation, ModelMode, ThemeMode } from '../../shared/types.ts';

const CONVERSATIONS_KEY = 'mobix_conversations_v1';
const THEME_KEY = 'mobix_theme_v1';
const MODEL_MODE_KEY = 'mobix_model_mode_v1';
const LANGUAGE_KEY = 'mobix_language_v1';

export function loadLanguage(): string {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    if (saved && saved.length <= 40) return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'auto';
}

export function saveLanguage(language: string): void {
  try {
    localStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadModelMode(): ModelMode {
  try {
    const saved = localStorage.getItem(MODEL_MODE_KEY);
    if (saved === 'auto' || saved === 'fast' || saved === 'balanced' || saved === 'deep') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'auto';
}

export function saveModelMode(mode: ModelMode): void {
  try {
    localStorage.setItem(MODEL_MODE_KEY, mode);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (c): c is Conversation =>
          Boolean(c) &&
          typeof c.id === 'string' &&
          typeof c.title === 'string' &&
          Array.isArray(c.messages)
      )
      .map((c) => ({
        ...c,
        messages: c.messages.filter((m) => {
          if (!m || (m.role !== 'user' && m.role !== 'assistant')) return false;
          if (m.role === 'assistant') {
            const empty = typeof m.content !== 'string' || m.content.trim().length === 0;
            if (empty && (!m.error || /Missing text in content of type text/i.test(m.error))) {
              return false;
            }
          }
          return true;
        }),
      }));
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]): void {
  const cleaned = conversations.map((conv) => ({
    ...conv,
    messages: conv.messages.map((msg) => ({
      ...msg,
      isStreaming: false,
    })),
  }));

  try {
    localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(cleaned));
  } catch {
    // If large base64 attachments exceed quota, strip binary data before saving
    try {
      const stripped = cleaned.map((conv) => ({
        ...conv,
        messages: conv.messages.map((msg) => ({
          ...msg,
          attachments: msg.attachments?.map((att) => ({
            ...att,
            data: att.kind === 'image' && att.data && att.data.length > 200_000 ? undefined : att.data,
          })),
        })),
      }));
      localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(stripped));
    } catch {
      // Last resort: drop all binary attachment payloads so text history always persists
      try {
        const textOnly = cleaned.map((conv) => ({
          ...conv,
          messages: conv.messages.map((msg) => ({
            ...msg,
            attachments: msg.attachments?.map(({ data: _unused, ...rest }) => rest),
          })),
        }));
        localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(textOnly));
      } catch {
        // Ignore if storage is fully blocked
      }
    }
  }
}
