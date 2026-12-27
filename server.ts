import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import mammoth from 'mammoth';
import path from 'path';
import { fileURLToPath } from 'url';
import type { AttachmentItem, ChatRequestPayload, ModelMode, SourceCitation } from './shared/types.ts';
import {
  MODEL_LABELS,
  clampThinkingLevel,
  extractTextFromThoughtSummary,
  formatGeminiError,
  getGeminiClient,
  isRateLimitError,
  isTransientError,
  routeRequest,
} from './server/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);

const PORT = Number(process.env.PORT) || 3000;
const MAX_BODY_SIZE = '25mb';
const MAX_MESSAGES = 40;
const MAX_TEXT_LENGTH = 80_000;
const MAX_ATTACHMENTS_PER_MESSAGE = 5;
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
const ALLOWED_DOC_MIMES = new Set(['application/pdf']);
const VALID_MODES = new Set<ModelMode>(['auto', 'fast', 'balanced', 'deep']);

app.use(express.json({ limit: MAX_BODY_SIZE }));

// Return clean JSON errors for malformed JSON or oversized attachment payloads
app.use((err: { type?: string; status?: number }, _req: Request, res: Response, next: NextFunction) => {
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    res.status(413).json({ error: 'Uploaded file is too large. Please keep attachments under 15 MB.' });
    return;
  }
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid request payload.' });
    return;
  }
  next(err);
});

// Lightweight in-memory per-IP rate limiter for AI endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 40;

function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    next();
    return;
  }
  if (bucket.count >= RATE_MAX_REQUESTS) {
    res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
    return;
  }
  bucket.count += 1;
  next();
}

// Periodically clear expired buckets so memory stays bounded
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets.entries()) {
    if (now >= bucket.resetAt) rateBuckets.delete(key);
  }
}, 5 * 60_000).unref();

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidBase64(data: string): boolean {
  if (!data || data.length > 18_000_000) return false;
  return /^[A-Za-z0-9+/=\r\n]+$/.test(data);
}

function sanitizeFilename(name: string): string {
  return name.replace(/[\r\n<>"]/g, '').slice(0, 120) || 'file';
}

function buildContentBlocks(
  text: string,
  attachments: AttachmentItem[] | undefined
): Array<Record<string, unknown>> {
  const blocks: Array<Record<string, unknown>> = [];

  if (Array.isArray(attachments)) {
    const safeAttachments = attachments.slice(0, MAX_ATTACHMENTS_PER_MESSAGE);
    for (const att of safeAttachments) {
      const safeName = sanitizeFilename(att.name || 'attachment');
      const mime = (att.mimeType || '').toLowerCase();

      if (att.kind === 'image' && att.data && isValidBase64(att.data)) {
        const normalizedMime = mime === 'image/jpg' ? 'image/jpeg' : mime;
        if (ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
          blocks.push({
            type: 'image',
            mime_type: normalizedMime,
            data: att.data,
          });
        }
      } else if (att.kind === 'pdf' && att.data && isValidBase64(att.data)) {
        if (ALLOWED_DOC_MIMES.has(mime)) {
          blocks.push({
            type: 'document',
            mime_type: 'application/pdf',
            data: att.data,
          });
        }
      } else if ((att.kind === 'text' || att.kind === 'docx') && typeof att.textContent === 'string') {
        const clipped = att.textContent.slice(0, 60_000);
        blocks.push({
          type: 'text',
          text: `[Attached file: ${safeName}]\n---\n${clipped}\n---`,
        });
      }
    }
  }

  const trimmed = (text || '').slice(0, MAX_TEXT_LENGTH);
  if (trimmed || blocks.length === 0) {
    blocks.push({
      type: 'text',
      text: trimmed || 'Please examine the attached file.',
    });
  }

  return blocks;
}

function writeSse(res: Response, payload: unknown): void {
  if (res.writableEnded || res.destroyed) return;
  try {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  } catch {
    // Client socket closed mid-write
  }
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post('/api/parse-file', rateLimit, async (req: Request, res: Response) => {
  try {
    const body = req.body as { name?: unknown; mimeType?: unknown; data?: unknown };
    const name = typeof body?.name === 'string' ? sanitizeFilename(body.name) : 'document.docx';
    const data = typeof body?.data === 'string' ? body.data : '';

    if (!isValidBase64(data)) {
      res.status(400).json({ error: 'Invalid or oversized file data.' });
      return;
    }

    const buffer = Buffer.from(data, 'base64');
    if (buffer.byteLength > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'DOCX files must be under 10 MB.' });
      return;
    }

    const result = await mammoth.extractRawText({ buffer });
    const text = (result.value || '').trim().slice(0, 60_000);

    if (!text) {
      res.status(400).json({ error: `Could not extract readable text from ${name}.` });
      return;
    }

    res.json({ text, name });
  } catch {
    res.status(400).json({ error: 'Unable to parse DOCX document. Please make sure the file is valid.' });
  }
});

app.post('/api/title', rateLimit, async (req: Request, res: Response) => {
  try {
    const body = req.body as { prompt?: unknown };
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim().slice(0, 500) : '';
    if (!prompt) {
      res.json({ title: 'New Chat' });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: `Create a crisp 3 to 5 word conversation title summarizing this user message. Return only the title with no quotes, no trailing punctuation, and no markdown.\n\nMessage: ${prompt}`,
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });

    const rawTitle = (interaction.output_text ?? '')
      .replace(/["'`*#]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);

    res.json({ title: rawTitle || prompt.slice(0, 42) });
  } catch {
    const fallback = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 42) : 'New Chat';
    res.json({ title: fallback || 'New Chat' });
  }
});

app.post('/api/chat', rateLimit, async (req: Request, res: Response) => {
  const payload = req.body as Partial<ChatRequestPayload> | undefined;
  const rawMessages = Array.isArray(payload?.messages) ? payload.messages : [];

  if (rawMessages.length === 0) {
    res.status(400).json({ error: 'Please include at least one message.' });
    return;
  }

  // Keep the most recent 20 valid, non-empty turns so responses stay fast and avoid 400 empty-text errors
  const recentMessages = rawMessages
    .filter((m) => {
      if (!m || (m.role !== 'user' && m.role !== 'assistant')) return false;
      const hasText = typeof m.content === 'string' && m.content.trim().length > 0;
      const hasAttachments = Array.isArray(m.attachments) && m.attachments.length > 0;
      if (m.role === 'assistant') return hasText;
      return hasText || hasAttachments;
    })
    .slice(-Math.min(MAX_MESSAGES, 20));

  if (recentMessages.length === 0) {
    res.status(400).json({ error: 'Invalid conversation messages.' });
    return;
  }

  const lastUserMessage = [...recentMessages].reverse().find((m) => m.role === 'user');
  if (!lastUserMessage) {
    res.status(400).json({ error: 'A user message is required.' });
    return;
  }

  const modelMode: ModelMode =
    payload?.modelMode && VALID_MODES.has(payload.modelMode) ? payload.modelMode : 'auto';
  const webSearch = Boolean(payload?.webSearch);
  const deepResearch = Boolean(payload?.deepResearch);
  const preferredLanguage =
    typeof payload?.language === 'string' && payload.language.trim().length <= 40
      ? payload.language.trim()
      : 'auto';

  const routing = routeRequest(
    lastUserMessage.content || '',
    lastUserMessage.attachments ?? [],
    modelMode,
    webSearch,
    deepResearch,
    preferredLanguage
  );

  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  // IMPORTANT: Listen on `res`, NOT `req`. On Node 18+/22+ with Express,
  // `req.on('close')` fires immediately once the POST JSON body is parsed!
  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  writeSse(res, { type: 'meta', data: routing.meta });

  const runStream = async (modelId: string, thinkingLevel: 'minimal' | 'low' | 'medium' | 'high') => {
    const ai = getGeminiClient();

    // Build stateless multi-turn input array, collapsing consecutive same-role entries
    // (which can occur when old empty/failed assistant turns were filtered out).
    const rawSteps = recentMessages
      .map((msg) => {
        if (msg.role === 'user') {
          const blocks = buildContentBlocks(msg.content || '', msg.attachments);
          return { type: 'user_input' as const, content: blocks };
        }
        const safeText = (msg.content || '').trim().slice(0, MAX_TEXT_LENGTH);
        if (!safeText) return null;
        return {
          type: 'model_output' as const,
          content: [{ type: 'text' as const, text: safeText }],
        };
      })
      .filter((step): step is NonNullable<typeof step> => step !== null);

    const inputSteps: Array<{ type: 'user_input' | 'model_output'; content: Array<Record<string, unknown>> }> = [];
    for (const step of rawSteps) {
      const prev = inputSteps[inputSteps.length - 1];
      if (prev && prev.type === step.type) {
        prev.content.push(...step.content);
      } else {
        inputSteps.push({ type: step.type, content: [...step.content] });
      }
    }

    // Ensure conversation history always starts with a user_input turn
    while (inputSteps.length > 0 && inputSteps[0].type !== 'user_input') {
      inputSteps.shift();
    }

    if (inputSteps.length === 0) {
      inputSteps.push({
        type: 'user_input',
        content: buildContentBlocks(lastUserMessage.content || '', lastUserMessage.attachments),
      });
    }

    const tools: Array<{ type: 'google_search' } | { type: 'url_context' }> = [];
    if (routing.useGoogleSearch) {
      tools.push({ type: 'google_search' });
    } else if (routing.useUrlContext) {
      tools.push({ type: 'url_context' });
    }

    const safeThinkingLevel = clampThinkingLevel(modelId, thinkingLevel);
    const requestParams: Record<string, unknown> = {
      model: modelId,
      input:
        inputSteps.length === 1 && inputSteps[0].type === 'user_input'
          ? inputSteps[0].content
          : inputSteps,
      system_instruction: routing.systemInstruction,
      generation_config: {
        thinking_level: safeThinkingLevel,
      },
      stream: true,
      store: false,
    };

    if (tools.length > 0) {
      requestParams.tools = tools;
    }

    const stream = await ai.interactions.create(
      requestParams as unknown as Parameters<typeof ai.interactions.create>[0]
    );

    const seenUrls = new Map<string, SourceCitation>();
    let emittedText = false;

    const collectSourcesFromBlock = (block: unknown) => {
      if (!block || typeof block !== 'object') return;
      const b = block as { type?: string; annotations?: Array<{ type?: string; url?: string; title?: string }> };
      if (b.type !== 'text' || !Array.isArray(b.annotations)) return;
      for (const ann of b.annotations) {
        if (ann.type === 'url_citation' && ann.url && isSafeHttpUrl(ann.url) && !seenUrls.has(ann.url)) {
          let fallbackTitle = ann.url;
          try {
            fallbackTitle = new URL(ann.url).hostname.replace(/^www\./, '');
          } catch {
            fallbackTitle = ann.url;
          }
          seenUrls.set(ann.url, {
            url: ann.url,
            title: (ann.title || fallbackTitle).trim().slice(0, 140),
          });
        }
      }
    };

    for await (const rawEvent of stream as AsyncIterable<Record<string, unknown>>) {
      if (clientClosed) break;

      const eventType = rawEvent.event_type;

      if (eventType === 'step.delta') {
        const delta = rawEvent.delta as
          | { type?: string; text?: string; annotations?: Array<{ type?: string; url?: string; title?: string }> }
          | undefined;
        if (!delta) continue;

        if (delta.type === 'text' && typeof delta.text === 'string' && delta.text.length > 0) {
          emittedText = true;
          writeSse(res, { type: 'delta', text: delta.text });
        } else if ((delta.type === 'thought_summary' || delta.type === 'thought') && typeof delta.text === 'string' && delta.text.length > 0) {
          writeSse(res, { type: 'thought', text: delta.text });
        }

        if (Array.isArray(delta.annotations)) {
          collectSourcesFromBlock({ type: 'text', annotations: delta.annotations });
        }
      } else if (eventType === 'step.stop') {
        const step = rawEvent.step as { type?: string; content?: unknown[]; summary?: unknown } | undefined;
        if (step?.type === 'model_output' && Array.isArray(step.content)) {
          for (const block of step.content) {
            collectSourcesFromBlock(block);
          }
        } else if (step?.type === 'thought') {
          const text = extractTextFromThoughtSummary(step.summary);
          if (text) {
            writeSse(res, { type: 'thought', text });
          }
        }
      } else if (eventType === 'interaction.completed') {
        const interaction = rawEvent.interaction as {
          steps?: Array<{ type?: string; content?: unknown[]; summary?: unknown }>;
        } | undefined;
        for (const step of interaction?.steps ?? []) {
          if (step.type === 'model_output' && Array.isArray(step.content)) {
            for (const block of step.content) {
              collectSourcesFromBlock(block);
            }
          }
        }
      }
    }

    return { seenUrls, emittedText };
  };

  try {
    let result: { seenUrls: Map<string, SourceCitation>; emittedText: boolean };
    try {
      result = await runStream(routing.meta.model, routing.thinkingLevel);
    } catch (firstErr) {
      if (clientClosed) throw firstErr;

      // If a heavier model hits a free-tier rate limit, seamlessly fall back to real gemini-3.5-flash-lite
      // using higher thinking depth when the user requested Deep mode.
      if (isRateLimitError(firstErr) && routing.meta.model !== 'gemini-3.5-flash-lite') {
        const fallbackLevel = modelMode === 'deep' ? 'high' : 'low';
        const fallbackMeta = {
          ...routing.meta,
          model: 'gemini-3.5-flash-lite',
          modelLabel: MODEL_LABELS['gemini-3.5-flash-lite'],
        };
        writeSse(res, { type: 'meta', data: fallbackMeta });
        result = await runStream('gemini-3.5-flash-lite', fallbackLevel);
      } else if (isTransientError(firstErr)) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        if (clientClosed) throw firstErr;
        result = await runStream(routing.meta.model, routing.thinkingLevel);
      } else {
        throw firstErr;
      }
    }

    if (!clientClosed) {
      if (result.seenUrls.size > 0) {
        writeSse(res, { type: 'sources', sources: Array.from(result.seenUrls.values()) });
      }
      if (!result.emittedText) {
        writeSse(res, {
          type: 'error',
          message: 'No response text was returned. Please try again.',
        });
      } else {
        writeSse(res, { type: 'done' });
      }
    }
  } catch (err) {
    if (!clientClosed) {
      const formatted = formatGeminiError(err);
      writeSse(res, { type: 'error', message: formatted.message });
    }
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

// Serve Vite in dev mode or static build in production
async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.use((req: Request, res: Response, next: NextFunction) => {
        if (req.method === 'GET' && !req.path.startsWith('/api/')) {
          res.sendFile(path.resolve(distPath, 'index.html'));
          return;
        }
        next();
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MOBIX server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MOBIX server:', err);
  process.exit(1);
});
