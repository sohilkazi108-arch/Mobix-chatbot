import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { BarChart3, Code2 } from 'lucide-react';
import type { ChartConfig, ThemeMode } from '../../shared/types.ts';

const PALETTE = ['#2563eb', '#0891b2', '#16a34a', '#d97706', '#dc2626', '#6366f1'];

interface ChartBlockProps {
  rawJson: string;
  theme: ThemeMode;
}

function parseChartConfig(rawJson: string): ChartConfig | null {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') return null;
    if (!['bar', 'line', 'area', 'pie'].includes(parsed.type)) return null;
    if (!Array.isArray(parsed.data) || parsed.data.length === 0) return null;
    if (typeof parsed.xKey !== 'string' || !parsed.xKey) return null;
    if (!Array.isArray(parsed.series) || parsed.series.length === 0) return null;
    const validSeries = parsed.series.filter(
      (s: unknown): s is { key: string; label?: string; color?: string } =>
        Boolean(s) && typeof (s as { key?: unknown }).key === 'string'
    );
    if (validSeries.length === 0) return null;
    return {
      type: parsed.type,
      title: typeof parsed.title === 'string' ? parsed.title : undefined,
      description: typeof parsed.description === 'string' ? parsed.description : undefined,
      xKey: parsed.xKey,
      series: validSeries,
      data: parsed.data,
    };
  } catch {
    return null;
  }
}

export function ChartBlock({ rawJson, theme }: ChartBlockProps) {
  const [showData, setShowData] = useState(false);
  const config = useMemo(() => parseChartConfig(rawJson), [rawJson]);

  if (!config) {
    return (
      <div className="my-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#14171D] p-4">
        <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">
          Chart data preview
        </div>
        <pre className="text-xs font-mono text-zinc-700 dark:text-zinc-300 overflow-x-auto whitespace-pre-wrap">
          {rawJson}
        </pre>
      </div>
    );
  }

  const isDark = theme === 'dark';
  const gridColor = isDark ? '#27272a' : '#e4e4e7';
  const axisColor = isDark ? '#a1a1aa' : '#52525b';
  const tooltipStyle = {
    backgroundColor: isDark ? '#181b22' : '#ffffff',
    border: `1px solid ${isDark ? '#27272a' : '#e4e4e7'}`,
    borderRadius: '10px',
    fontSize: '12px',
    color: isDark ? '#f4f4f5' : '#18181b',
  };

  return (
    <div className="my-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161C] overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80">
        <div className="min-w-0">
          {config.title ? (
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {config.title}
            </h4>
          ) : (
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Generated Chart
            </h4>
          )}
          {config.description && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
              {config.description}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowData((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
        >
          {showData ? <BarChart3 className="w-3.5 h-3.5" /> : <Code2 className="w-3.5 h-3.5" />}
          <span>{showData ? 'Chart' : 'JSON'}</span>
        </button>
      </div>

      {showData ? (
        <pre className="p-4 text-xs font-mono text-zinc-700 dark:text-zinc-300 bg-zinc-50 dark:bg-[#0F1217] overflow-x-auto max-h-72 tabular-nums">
          {JSON.stringify(config, null, 2)}
        </pre>
      ) : (
        <div className="p-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {config.type === 'bar' ? (
              <BarChart data={config.data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey={config.xKey} tick={{ fill: axisColor, fontSize: 12 }} axisLine={{ stroke: gridColor }} tickLine={false} />
                <YAxis tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                {config.series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
                {config.series.map((s, idx) => (
                  <Bar
                    key={s.key}
                    dataKey={s.key}
                    name={s.label || s.key}
                    fill={s.color || PALETTE[idx % PALETTE.length]}
                    radius={[6, 6, 0, 0]}
                  />
                ))}
              </BarChart>
            ) : config.type === 'line' ? (
              <LineChart data={config.data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey={config.xKey} tick={{ fill: axisColor, fontSize: 12 }} axisLine={{ stroke: gridColor }} tickLine={false} />
                <YAxis tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                {config.series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
                {config.series.map((s, idx) => (
                  <Line
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label || s.key}
                    stroke={s.color || PALETTE[idx % PALETTE.length]}
                    strokeWidth={2.2}
                    dot={{ r: 3.5 }}
                    activeDot={{ r: 5 }}
                  />
                ))}
              </LineChart>
            ) : config.type === 'area' ? (
              <AreaChart data={config.data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey={config.xKey} tick={{ fill: axisColor, fontSize: 12 }} axisLine={{ stroke: gridColor }} tickLine={false} />
                <YAxis tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                {config.series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
                {config.series.map((s, idx) => {
                  const color = s.color || PALETTE[idx % PALETTE.length];
                  return (
                    <Area
                      key={s.key}
                      type="monotone"
                      dataKey={s.key}
                      name={s.label || s.key}
                      stroke={color}
                      fill={color}
                      fillOpacity={0.14}
                      strokeWidth={2}
                    />
                  );
                })}
              </AreaChart>
            ) : (
              <PieChart>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Pie
                  data={config.data}
                  dataKey={config.series[0].key}
                  nameKey={config.xKey}
                  cx="50%"
                  cy="48%"
                  innerRadius="42%"
                  outerRadius="74%"
                  paddingAngle={2}
                >
                  {config.data.map((_, idx) => (
                    <Cell key={`cell-${idx}`} fill={PALETTE[idx % PALETTE.length]} />
                  ))}
                </Pie>
              </PieChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
