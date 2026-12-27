import { BookOpen, Code2, Globe, PenLine } from 'lucide-react';
import { MobixLogo } from './MobixLogo.tsx';

interface SuggestionCard {
  id: string;
  title: string;
  description: string;
  prompt: string;
  webSearch?: boolean;
  deepResearch?: boolean;
  icon: typeof BookOpen;
}

const SUGGESTIONS: SuggestionCard[] = [
  {
    id: 'learn',
    title: 'Learn Something',
    description: 'Explain any topic simply with examples.',
    prompt: 'Explain how transformers work in modern AI using a clear step-by-step analogy and a quick mathematical intuition.',
    icon: BookOpen,
  },
  {
    id: 'write',
    title: 'Write Anything',
    description: 'Draft crisp emails, essays, and reports.',
    prompt: 'Draft a concise, confident executive summary announcing the launch of a new customer support portal.',
    icon: PenLine,
  },
  {
    id: 'code',
    title: 'Code Assistant',
    description: 'Build, debug, and refactor code cleanly.',
    prompt: 'Write a clean, reusable TypeScript debounce hook for React with proper cleanup and an example usage.',
    icon: Code2,
  },
  {
    id: 'research',
    title: 'Research Anything',
    description: 'Explore live web insights with sources.',
    prompt: 'What are the most notable advances in solid-state EV batteries recently? Include key trade-offs and sources.',
    webSearch: true,
    deepResearch: true,
    icon: Globe,
  },
];

interface WelcomeScreenProps {
  onSelectSuggestion: (prompt: string, options?: { webSearch?: boolean; deepResearch?: boolean }) => void;
}

export function WelcomeScreen({ onSelectSuggestion }: WelcomeScreenProps) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 pt-8 pb-4 mobix-enter">
      <div className="w-full max-w-[760px] flex flex-col items-center text-center">
        <div className="mb-5">
          <MobixLogo size={44} />
        </div>

        <h1 className="text-[clamp(1.75rem,3.6vw,2.5rem)] font-bold tracking-[-0.025em] leading-[1.15] text-zinc-900 dark:text-zinc-50 text-balance">
          What can I help you with?
        </h1>
        <p className="mt-2.5 text-[15px] text-zinc-500 dark:text-zinc-400 max-w-md leading-relaxed">
          One AI. Every Answer. Unlimited Possibilities.
        </p>

        <div className="mt-9 w-full grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
          {SUGGESTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  onSelectSuggestion(item.prompt, {
                    webSearch: item.webSearch,
                    deepResearch: item.deepResearch,
                  })
                }
                className="group flex items-start gap-3.5 p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-[#13161C] hover:bg-zinc-100/80 dark:hover:bg-[#181C24] hover:border-zinc-300 dark:hover:border-zinc-700 transition-all duration-150"
              >
                <span className="mt-0.5 flex items-center justify-center w-9 h-9 rounded-xl bg-white dark:bg-[#1D222C] border border-zinc-200/80 dark:border-zinc-700/70 text-zinc-700 dark:text-zinc-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {item.title}
                  </span>
                  <span className="block text-[13px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                    {item.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
