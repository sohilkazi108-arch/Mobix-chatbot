import { GoogleGenAI } from '@google/genai';
import type { AttachmentItem, IntentCategory, ModelMode, RouteMeta } from '../shared/types.ts';

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

const INTENT_LABELS: Record<IntentCategory, string> = {
  general: 'General',
  study: 'Study Assistant',
  coding: 'Coding',
  math: 'Mathematics',
  research: 'Research',
  news: 'Live News & Search',
  writing: 'Writing',
  translation: 'Translation',
  creative: 'Creative',
  data: 'Data Analysis',
  document: 'Document Assistant',
  vision: 'Image Understanding',
};

export const MODEL_LABELS: Record<string, string> = {
  'gemini-3.5-flash-lite': 'MOBIX Fast',
  'gemini-helium': 'MOBIX Balanced',
  'gemini-4-hydrogen': 'MOBIX Deep',
};

export interface RoutingDecision {
  meta: RouteMeta;
  thinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
  useGoogleSearch: boolean;
  useUrlContext: boolean;
  systemInstruction: string;
}

function hasHttpUrl(text: string): boolean {
  return /https?:\/\/[^\s<>"{}|\\^`[\]]+/i.test(text);
}

export function detectIntent(
  prompt: string,
  attachments: AttachmentItem[],
  webSearch: boolean,
  deepResearch: boolean
): IntentCategory {
  const lower = prompt.toLowerCase();

  if (deepResearch) return 'research';

  const hasImage = attachments.some((a) => a.kind === 'image');
  const hasDoc = attachments.some((a) => a.kind === 'pdf' || a.kind === 'docx' || a.kind === 'text');

  if (hasImage && /(image|photo|picture|screenshot|diagram|what is in|read this|ocr|look at|describe|ಚಿತ್ರ|फोटो|छवि|படம்|చిత్రం)/.test(lower)) {
    return 'vision';
  }
  if (hasImage && prompt.trim().length < 80) {
    return 'vision';
  }
  if (hasDoc) {
    if (/(chart|graph|plot|csv|dataset|analy[sz]e|average|median|trend|correlat|table|row|column)/.test(lower)) {
      return 'data';
    }
    return 'document';
  }

  if (
    webSearch ||
    /\b(latest|today|yesterday|this week|current|news|recent|right now|2025|2026|2027|stock price|weather|score|standings|who won|breaking|update on|samachar|suddi|taja|khabar)\b/i.test(lower) ||
    /(समाचार|ताज़ा|आज का|मौसम|ಸುದ್ದಿ|ಹವಾಮಾನ|செய்தி|వార్తలు|വാർത്ത|খবর|बातम्या|સમાચાર|ਖ਼ਬਰਾਂ)/.test(lower)
  ) {
    return 'news';
  }

  if (
    /(chart|bar chart|line chart|pie chart|area chart|plot |graph |visuali[sz]e|dataset|regression|statistics|variance|standard deviation|analyze data|csv)/.test(lower)
  ) {
    return 'data';
  }

  if (
    /(```|function |const |let |class |import |def |select |debug|bug|error|stack trace|typescript|javascript|python|react|node\.js|sql|css|html|api|refactor|regex|algorithm|compile|docker|git|c\+\+|java|rust|golang|build an app|write code|code for|\bpgm\b|\bprog\b|program|coding|script|arithmetic|operations|loop|array|pointer|oop)/.test(
      lower
    )
  ) {
    return 'coding';
  }

  if (
    /(solve|equation|integral|derivative|matrix|algebra|calculus|geometry|trigonometry|probability|theorem|proof|calculate|compute|simplify|factor|ganit|hisab|\d+\s*[\^*/+-]\s*\d+)/.test(
      lower
    )
  ) {
    return 'math';
  }

  if (
    /(translate|anuvad|anuvada|tarjuma|in hindi|in kannada|in telugu|in tamil|in malayalam|in marathi|in bengali|in gujarati|in punjabi|in odia|in assamese|in urdu|in sanskrit|in konkani|in sindhi|in nepali|in maithili|in dogri|in manipuri|in santali|in bodo|in kashmiri|in spanish|in french|in german|in japanese|in chinese|in arabic|in portuguese|how do you say|meaning in|in english)/.test(
      lower
    )
  ) {
    return 'translation';
  }

  if (/(email|essay|report|cover letter|resume|rewrite|proofread|summarize|proposal|linkedin|blog post|press release|memo|paragraph|draft|letter|application|nibandh|patra)/.test(lower)) {
    return 'writing';
  }

  if (/(research|deep dive|compare|comprehensive analysis|overview of|pros and cons|history of|literature|investigate|market analysis)/.test(lower)) {
    return 'research';
  }

  if (/(explain|teach me|study|quiz|flashcard|how does|why does|what is|learn|step by step|beginner|eli5|concept|lesson|samjhao|helu|artham|vilakkam|bujhao)/.test(lower)) {
    return 'study';
  }

  if (/(story|poem|brainstorm|creative|idea|slogan|tagline|script|dialogue|fiction|metaphor|name ideas|kahani|kavita|kathe|katha)/.test(lower)) {
    return 'creative';
  }

  return 'general';
}

export function clampThinkingLevel(
  model: string,
  level: 'minimal' | 'low' | 'medium' | 'high'
): 'minimal' | 'low' | 'medium' | 'high' {
  // gemini-4-hydrogen does not support 'minimal'
  if (model === 'gemini-4-hydrogen' && level === 'minimal') {
    return 'low';
  }
  return level;
}

export function isTransientError(err: unknown): boolean {
  const raw = err as { status?: number; statusCode?: number; message?: string } | undefined;
  const status = raw?.status ?? raw?.statusCode;
  const message = typeof raw?.message === 'string' ? raw.message : '';
  return (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    /UNAVAILABLE|DEADLINE_EXCEEDED|INTERNAL|ECONNRESET|ETIMEDOUT|fetch failed/i.test(message)
  );
}

export function routeRequest(
  prompt: string,
  attachments: AttachmentItem[],
  modelMode: ModelMode,
  webSearch: boolean,
  deepResearch: boolean,
  preferredLanguage?: string
): RoutingDecision {
  const intent = detectIntent(prompt, attachments, webSearch, deepResearch);
  const promptHasUrl = hasHttpUrl(prompt);

  // Use gemini-3.5-flash-lite with calibrated thinking_level as the fast, reliable default
  // so replies stream quickly without hitting low daily free-tier caps on heavier models.
  let model = 'gemini-3.5-flash-lite';
  let thinkingLevel: 'minimal' | 'low' | 'medium' | 'high' = 'minimal';
  let useGoogleSearch = webSearch || deepResearch;
  let useUrlContext = promptHasUrl && !useGoogleSearch;

  if (modelMode === 'fast') {
    model = 'gemini-3.5-flash-lite';
    thinkingLevel = 'minimal';
  } else if (modelMode === 'balanced') {
    model = 'gemini-3.5-flash-lite';
    thinkingLevel =
      intent === 'math' || intent === 'coding' || intent === 'data' || intent === 'research' || intent === 'document'
        ? 'low'
        : 'minimal';
  } else if (modelMode === 'deep') {
    model = 'gemini-4-hydrogen';
    thinkingLevel = 'medium';
  } else {
    // Intelligent Auto routing optimized for speed + accuracy
    switch (intent) {
      case 'research':
        model = 'gemini-3.5-flash-lite';
        thinkingLevel = 'medium';
        break;
      case 'coding':
      case 'math':
      case 'data':
      case 'document':
      case 'vision':
        model = 'gemini-3.5-flash-lite';
        thinkingLevel = 'low';
        break;
      case 'news':
        model = 'gemini-3.5-flash-lite';
        thinkingLevel = 'minimal';
        useGoogleSearch = true;
        useUrlContext = false;
        break;
      default:
        model = 'gemini-3.5-flash-lite';
        thinkingLevel = 'minimal';
        break;
    }
  }

  if (deepResearch) {
    model = 'gemini-3.5-flash-lite';
    thinkingLevel = 'medium';
    useGoogleSearch = true;
    useUrlContext = false;
  }

  const systemInstruction = buildSystemInstruction(intent, deepResearch, useGoogleSearch, preferredLanguage);

  return {
    meta: {
      intent,
      intentLabel: INTENT_LABELS[intent],
      model,
      modelLabel: MODEL_LABELS[model] ?? model,
      webSearchUsed: useGoogleSearch,
      deepResearchUsed: deepResearch,
    },
    thinkingLevel: clampThinkingLevel(model, thinkingLevel),
    useGoogleSearch,
    useUrlContext,
    systemInstruction,
  };
}

function buildSystemInstruction(
  intent: IntentCategory,
  deepResearch: boolean,
  useGoogleSearch: boolean,
  preferredLanguage?: string
): string {
  const modeGuidance: Record<IntentCategory, string> = {
    general: 'Answer directly, clearly, and concisely. Keep greetings and short questions brief.',
    study: 'Explain concepts step by step with simple analogies and one clear example.',
    coding: 'Write clean, runnable code with language tags and brief explanations. Understand shorthand like "pgm" (program).',
    math: 'Solve step by step using LaTeX ($...$ inline, $$...$$ block) and state the final answer clearly.',
    research: 'Synthesize rigorously with headings, key findings, trade-offs, and clear caveats about uncertainty.',
    news: 'Summarize current facts from live search results with dates. Never invent URLs or facts.',
    writing: 'Produce crisp, polished, natural prose matching the requested tone.',
    translation: 'Translate accurately preserving tone, idiom, and natural phrasing.',
    creative: 'Give original, well-structured creative ideas.',
    data: 'Analyze numbers accurately, note trends, and emit a chart block when visualization helps.',
    document: 'Answer strictly from the attached document and note if something is missing.',
    vision: 'Describe and answer accurately based strictly on visible details in the image.',
  };

  const languageRule =
    preferredLanguage && preferredLanguage !== 'auto'
      ? `Respond primarily in ${preferredLanguage} using its natural script (unless the user explicitly asks for another language or Romanized text). Code syntax stays in English.`
      : `Detect the user's language and script automatically and reply in the exact same language and script.`;

  const indianLanguageGuidance = `Indian Language Fluency: You fully understand and respond naturally in ALL 22 scheduled Indian languages — Hindi (हिन्दी), Kannada (ಕನ್ನಡ), Telugu (తెలుగు), Tamil (தமிழ்), Malayalam (മലയാളം), Marathi (मराठी), Bengali (বাংলা), Gujarati (ગુજરાતી), Punjabi (ਪੰਜਾਬੀ), Odia (ଓଡ଼ିଆ), Assamese (অসমীয়া), Urdu (اردو), Sanskrit (संस्कृतम्), Konkani (कोंकणी), Sindhi (سنڌي/सिंधी), Nepali (नेपाली), Maithili (मैथिली), Dogri (डोगरी), Manipuri/Meitei (মৈতৈলোন্), Santali (ᱥᱟᱱᱛᱟᱲᱤ), Bodo (बर'), and Kashmiri (कॉशुर/کٲشُر) — as well as Indian English and Romanized/code-mixed styles (Hinglish, Kanglish, Tanglish, Teluglish, Manglish, Benglish, Marathish, Gujlish). ${languageRule}`;

  const deepResearchBlock = deepResearch
    ? `\nDeep Research Mode: Structure with **Executive Summary**, **Key Findings**, **Trade-offs & Uncertainties**, and **Takeaways**.`
    : '';

  const searchBlock = useGoogleSearch
    ? `\nLive web search is enabled. Cite real search facts accurately and never fabricate URLs.`
    : '';

  return `You are MOBIX ("One AI. Every Answer. Unlimited Possibilities."), a fast, accurate, helpful AI assistant.

Focus: ${modeGuidance[intent]}${deepResearchBlock}${searchBlock}
${indianLanguageGuidance}

Formatting:
- Use clean Markdown (headings, bullets, bold terms, tables, fenced code blocks with language tags, LaTeX math).
- Be honest about uncertainty; never pretend an unperformed action succeeded.
- For data visualization requests, output a \`\`\`chart JSON block: {"type":"bar"|"line"|"area"|"pie","title":"...","xKey":"label","series":[{"key":"value","label":"..."}],"data":[{"label":"A","value":10}]}.
- For non-trivial answers, append 2–3 short follow-up questions in the user's language at the very end as: <followups>["Q1?","Q2?"]</followups>`;
}

export function extractTextFromThoughtSummary(summary: unknown): string {
  if (!Array.isArray(summary)) return '';
  return summary
    .filter(
      (item): item is { type: string; text: string } =>
        Boolean(item) &&
        typeof item === 'object' &&
        (item as { type?: string }).type === 'text' &&
        typeof (item as { text?: unknown }).text === 'string'
    )
    .map((item) => item.text)
    .join('');
}

export function isRateLimitError(err: unknown): boolean {
  const raw = err as { status?: number; statusCode?: number; message?: string } | undefined;
  const status = raw?.status ?? raw?.statusCode;
  const message = typeof raw?.message === 'string' ? raw.message : '';
  return status === 429 || /RESOURCE_EXHAUSTED|too_many_requests|rate limit|quota/i.test(message);
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err as { status?: number; statusCode?: number; code?: number | string; message?: string } | undefined;
  const message = typeof raw?.message === 'string' ? raw.message : 'Something went wrong while contacting the AI service.';
  const status = typeof raw?.status === 'number' ? raw.status : typeof raw?.statusCode === 'number' ? raw.statusCode : 500;

  if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(message) || status === 403) {
    return {
      status: 403,
      message: 'API key error. Please check your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (/GEMINI_API_KEY is not configured/i.test(message)) {
    return {
      status: 500,
      message: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.',
    };
  }
  if (isRateLimitError(err)) {
    return {
      status: 429,
      message: 'Rate limit reached on this model. Please try again in a moment or switch to Fast mode.',
    };
  }
  if (/NOT_FOUND|404/i.test(message) || status === 404) {
    return {
      status: 404,
      message: 'The selected AI model could not be found. Try switching to Fast or Balanced mode.',
    };
  }
  return { status: status >= 400 && status < 600 ? status : 500, message };
}
