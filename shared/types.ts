export type ModelMode = 'auto' | 'fast' | 'balanced' | 'deep';

export type IntentCategory =
  | 'general'
  | 'study'
  | 'coding'
  | 'math'
  | 'research'
  | 'news'
  | 'writing'
  | 'translation'
  | 'creative'
  | 'data'
  | 'document'
  | 'vision';

export type ThemeMode = 'light' | 'dark';

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'docx' | 'text';
  /** Base64 data without data: URL prefix (images and PDFs). */
  data?: string;
  /** Extracted plain text (TXT, CSV, JSON, MD, code, or parsed DOCX). */
  textContent?: string;
}

export interface SourceCitation {
  url: string;
  title: string;
}

export interface RouteMeta {
  intent: IntentCategory;
  intentLabel: string;
  model: string;
  modelLabel: string;
  webSearchUsed: boolean;
  deepResearchUsed: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  attachments?: AttachmentItem[];
  sources?: SourceCitation[];
  thought?: string;
  followups?: string[];
  route?: RouteMeta;
  feedback?: 'up' | 'down' | null;
  error?: string;
  isStreaming?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface ChatRequestPayload {
  messages: Array<{
    role: 'user' | 'assistant';
    content: string;
    attachments?: AttachmentItem[];
  }>;
  modelMode: ModelMode;
  webSearch: boolean;
  deepResearch: boolean;
  language?: string;
}

export interface ChartConfig {
  type: 'bar' | 'line' | 'area' | 'pie';
  title?: string;
  description?: string;
  xKey: string;
  series: Array<{
    key: string;
    label?: string;
    color?: string;
  }>;
  data: Array<Record<string, string | number>>;
}

export type StreamEvent =
  | { type: 'meta'; data: RouteMeta }
  | { type: 'thought'; text: string }
  | { type: 'delta'; text: string }
  | { type: 'sources'; sources: SourceCitation[] }
  | { type: 'done' }
  | { type: 'error'; message: string };
