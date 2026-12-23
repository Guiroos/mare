'use client'

import {
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { formatMonthShort } from '@/lib/utils/date'
import { usePrivacyMode } from '@/components/providers/PrivacyMode'
import { formatAxisCurrency } from '@/lib/utils/currency'
import { AXIS_TICK, TOOLTIP_THEME } from './chart-theme'

type DataPoint = { month: string; total: number; aporte?: number }

export function PatrimonyChart({ data }: { data: DataPoint[] }) {
  const { mask, maskFormat } = usePrivacyMode()
  if (data.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center text-small text-text-secondary">
        Nenhum dado ainda.
      </div>
    )
  }

  const hasAporte = data.some((d) => d.aporte !== undefined)
  const chartData = data.map((d) => ({
    month: formatMonthShort(d.month),
    total: d.total,
    ...(hasAporte ? { aporte: d.aporte } : {}),
  }))

  return (
    <ResponsiveContainer width="100%" height={200}>
      <ComposedChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="patrimonyAreaFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" style={{ stopColor: 'var(--accent)', stopOpacity: 0.22 }} />
            <stop offset="100%" style={{ stopColor: 'var(--accent)', stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
        <XAxis dataKey="month" tick={AXIS_TICK} tickLine={false} axisLine={false} />
        <YAxis
          tickFormatter={maskFormat(formatAxisCurrency)}
          tick={AXIS_TICK}
          tickLine={false}
          axisLine={false}
          width={64}
        />
        <Tooltip
          {...TOOLTIP_THEME}
          formatter={(value: number, name: string) => [
            mask(value),
            name === 'total' ? 'Patrimônio total' : 'Capital alocado',
          ]}
          labelFormatter={(label) => `Mês: ${label}`}
        />
        {hasAporte && (
          <Line
            type="monotone"
            dataKey="aporte"
            strokeWidth={1.5}
            strokeDasharray="4 4"
            dot={false}
            activeDot={{ r: 3 }}
            stroke="var(--text-tertiary)"
          />
        )}
        <Area
          type="monotone"
          dataKey="total"
          tooltipType="none"
          stroke="none"
          fill="url(#patrimonyAreaFill)"
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="total"
          strokeWidth={2.2}
          dot={false}
          activeDot={{ r: 4 }}
          stroke="var(--accent)"
        />
      </ComposedChart>
    </ResponsiveContainer>
  )
}
