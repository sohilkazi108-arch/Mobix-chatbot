import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { Check, Copy, ExternalLink } from 'lucide-react';
import type { ThemeMode } from '../../shared/types.ts';
import { isSafeUrl } from '../lib/utils.ts';
import { ChartBlock } from './ChartBlock.tsx';

interface CodeBlockProps {
  language: string;
  code: string;
}

function CodeBlock({ language, code }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="my-3.5 rounded-xl overflow-hidden border border-zinc-800 bg-[#14171D]">
      <div className="flex items-center justify-between px-4 py-2 bg-[#1B1F27] border-b border-zinc-800/80 text-xs text-zinc-400">
        <span className="font-mono lowercase">{language || 'text'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-zinc-300 hover:text-white hover:bg-zinc-700/60 transition-colors whitespace-nowrap shrink-0"
          aria-label="Copy code"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <div className="overflow-x-auto">
        <SyntaxHighlighter
          style={oneDark}
          language={language || 'text'}
          PreTag="div"
          customStyle={{
            margin: 0,
            padding: '1rem',
            background: '#14171D',
            fontSize: '0.84rem',
            lineHeight: 1.6,
            fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
          }}
          codeTagProps={{
            style: {
              fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
            },
          }}
        >
          {code}
        </SyntaxHighlighter>
      </div>
    </div>
  );
}

interface MarkdownRendererProps {
  content: string;
  theme: ThemeMode;
  isStreaming?: boolean;
}

export function MarkdownRenderer({ content, theme, isStreaming = false }: MarkdownRendererProps) {
  return (
    <div className={`mobix-prose text-zinc-800 dark:text-zinc-200 ${isStreaming ? 'mobix-cursor' : ''}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          a({ href, children }) {
            const safeHref = isSafeUrl(href);
            if (!safeHref) {
              return <span>{children}</span>;
            }
            return (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-baseline gap-0.5 font-medium text-blue-600 dark:text-blue-400 underline decoration-blue-600/30 dark:decoration-blue-400/30 hover:decoration-blue-600 dark:hover:decoration-blue-400 transition-colors"
              >
                <span>{children}</span>
                <ExternalLink className="w-3 h-3 shrink-0 self-center opacity-70" />
              </a>
            );
          },
          table({ children }) {
            return (
              <div className="my-4 overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
                <table>{children}</table>
              </div>
            );
          },
          pre({ children }) {
            return <>{children}</>;
          },
          code({ className, children, ...rest }) {
            const match = /language-([\w-]+)/.exec(className || '');
            const language = match?.[1]?.toLowerCase() ?? '';
            const raw = String(children).replace(/\n$/, '');
            const isBlock = Boolean(match) || raw.includes('\n');

            if (isBlock && language === 'chart') {
              return <ChartBlock rawJson={raw} theme={theme} />;
            }
            if (isBlock) {
              return <CodeBlock language={language} code={raw} />;
            }

            return (
              <code
                {...rest}
                className="px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800/90 text-zinc-800 dark:text-zinc-200 font-mono text-[0.85em]"
              >
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
