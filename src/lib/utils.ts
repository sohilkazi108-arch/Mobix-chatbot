import type { Conversation } from '../../shared/types.ts';

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isSafeUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function getHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Splits trailing <followups>[...]</followups> JSON array from an assistant response
 * so follow-up buttons render cleanly below the message prose.
 */
export function parseFollowups(raw: string): { cleanText: string; followups: string[] } {
  const regex = /\s*<followups>([\s\S]*?)<\/followups>\s*$/;
  const match = raw.match(regex);
  if (!match) {
    // Also hide a partially streamed trailing <followups> tag mid-generation
    const partialIdx = raw.lastIndexOf('<followups>');
    if (partialIdx !== -1 && raw.indexOf('</followups>', partialIdx) === -1) {
      return { cleanText: raw.slice(0, partialIdx).trimEnd(), followups: [] };
    }
    return { cleanText: raw, followups: [] };
  }

  const cleanText = raw.slice(0, match.index).trimEnd();
  try {
    const parsed = JSON.parse(match[1].trim());
    if (Array.isArray(parsed)) {
      const followups = parsed
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((s) => s.trim())
        .slice(0, 3);
      return { cleanText, followups };
    }
  } catch {
    // Ignore malformed trailing JSON
  }
  return { cleanText, followups: [] };
}

/**
 * Converts Markdown content into smooth, speakable plain text for browser Text-to-Speech.
 */
export function stripMarkdownForSpeech(markdown: string): string {
  return markdown
    .replace(/```chart[\s\S]*?```/g, 'Chart omitted from audio.')
    .replace(/```[\s\S]*?```/g, 'Code block omitted.')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\$\$[\s\S]*?\$\$/g, 'equation')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>-]{1,3}\s*/g, ' ')
    .replace(/\|/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ConversationGroup {
  label: string;
  items: Conversation[];
}

export function groupConversationsByDate(conversations: Conversation[]): ConversationGroup[] {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOf7Days = startOfToday - 7 * 86_400_000;

  const today: Conversation[] = [];
  const yesterday: Conversation[] = [];
  const previous7: Conversation[] = [];
  const older: Conversation[] = [];

  const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);

  for (const conv of sorted) {
    const ts = conv.updatedAt;
    if (ts >= startOfToday) {
      today.push(conv);
    } else if (ts >= startOfYesterday) {
      yesterday.push(conv);
    } else if (ts >= startOf7Days) {
      previous7.push(conv);
    } else {
      older.push(conv);
    }
  }

  const groups: ConversationGroup[] = [];
  if (today.length) groups.push({ label: 'Today', items: today });
  if (yesterday.length) groups.push({ label: 'Yesterday', items: yesterday });
  if (previous7.length) groups.push({ label: 'Previous 7 days', items: previous7 });
  if (older.length) groups.push({ label: 'Older', items: older });
  return groups;
}
