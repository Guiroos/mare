'use client'

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'

type Props = {
  data: { month: string; groups: { groupId: string; groupName: string; total: number }[] }[]
  allGroupNames: string[]
}

const COLORS = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#84cc16',
]

import { formatMonthShort } from '@/lib/utils/date'
import { usePrivacyMode } from '@/components/providers/PrivacyMode'
import { formatAxisCurrency } from '@/lib/utils/currency'
import { AXIS_TICK, BAR_CURSOR, TOOLTIP_THEME } from './chart-theme'

export function AnnualStackedChart({ data, allGroupNames }: Props) {
  const { mask, maskFormat } = usePrivacyMode()
  if (data.length === 0) {
    return (
      <div className="flex h-60 items-center justify-center text-small text-text-secondary">
        Nenhum dado ainda.
      </div>
    )
  }

  const chartData = data.map((d) => {
    const row: Record<string, string | number> = { month: formatMonthShort(d.month) }
    for (const groupName of allGroupNames) {
      const match = d.groups.find((g) => g.groupName === groupName)
      row[groupName] = match ? match.total : 0
    }
    return row
  })

  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart
        accessibilityLayer
        title="Gastos por grupo, por mês"
        data={chartData}
        margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
      >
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
          cursor={BAR_CURSOR}
          formatter={mask}
          labelFormatter={(label) => `Mês: ${label}`}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {allGroupNames.map((groupName, index) => (
          <Bar
            key={groupName}
            dataKey={groupName}
            stackId="a"
            fill={COLORS[index % COLORS.length]}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}
