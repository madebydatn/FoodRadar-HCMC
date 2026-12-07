import { useId, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatCurrency } from '../formatCurrency'

function formatValue(value, unit) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return 'Chưa xác định'
  if (unit?.startsWith('VND')) {
    return formatCurrency(value, unit === 'VND' ? 'đ' : unit)
  }
  const formatted = Number(value).toLocaleString('vi-VN', { maximumFractionDigits: 2 })
  return `${formatted} ${unit || ''}`.trim()
}

function ChartTooltip({ active, payload, label, unit, formatTooltipLabel }) {
  if (!active || !payload?.length) return null
  return (
    <div className="dashboard-chart-tooltip">
      <strong>{formatTooltipLabel ? formatTooltipLabel(label, payload) : label}</strong>
      {payload.map((item) => (
        <div key={item.dataKey} style={{ color: item.color }}>
          {item.name}:{' '}
          {item.payload?.[`${item.dataKey}_incomplete`]
            ? 'Chưa đủ dữ liệu'
            : formatValue(item.value, item.payload?.[`${item.dataKey}_unit`] || unit)}
        </div>
      ))}
    </div>
  )
}

export default function AreaLineChart({
  data,
  xKey,
  series,
  type = 'area',
  unit,
  formatX,
  formatTooltipLabel,
}) {
  const [visible, setVisible] = useState(() =>
    Object.fromEntries(series.map((item) => [item.key, true]))
  )
  const gradientId = `dashboard-gradient-${useId().replace(/:/g, '')}`
  const Chart = type === 'combo'
    ? ComposedChart
    : type === 'line'
      ? LineChart
      : AreaChart
  const chartData = type === 'combo'
    ? data.map((point) => series.reduce((next, item) => {
      if (item.type !== 'line' || !point[`${item.key}_incomplete`]) return next
      return { ...next, [item.key]: null }
    }, point))
    : data

  return (
    <div className="dashboard-chart">
      <div className="dashboard-chart-legend" aria-label="Chuỗi dữ liệu">
        {series.map((item) => (
          <button
            key={item.key}
            className={visible[item.key] ? 'is-visible' : ''}
            type="button"
            data-series-type={type === 'combo' ? item.type : undefined}
            aria-pressed={Boolean(visible[item.key])}
            onClick={() => setVisible((previous) => ({
              ...previous,
              [item.key]: !previous[item.key],
            }))}
          >
            <span style={{ '--series-color': item.color }} />
            {item.label}
          </button>
        ))}
      </div>
      <div className="dashboard-chart-plot">
        <ResponsiveContainer width="100%" height="100%">
          <Chart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              {series.map((item) => (
                <linearGradient key={item.key} id={`${gradientId}-${item.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={item.color} stopOpacity={0.32} />
                  <stop offset="100%" stopColor={item.color} stopOpacity={0.02} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid stroke="var(--border-strong)" strokeDasharray="3 4" vertical={false} />
            <XAxis
              dataKey={xKey}
              tickFormatter={formatX}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis
              width={unit?.startsWith('VND') ? 64 : 48}
              tick={{ fill: 'var(--muted)', fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(value) => unit?.startsWith('VND')
                ? formatCurrency(value, '')
                : Number(value).toLocaleString('vi-VN', { notation: 'compact' })}
            />
            <Tooltip
              filterNull={false}
              content={<ChartTooltip unit={unit} formatTooltipLabel={formatTooltipLabel} />}
            />
            {series.filter((item) => visible[item.key]).map((item) => (
              type === 'combo' && item.type === 'bar'
                ? (
                  <Bar
                    key={item.key}
                    dataKey={item.key}
                    name={item.label}
                    fill={item.color}
                    isAnimationActive={false}
                  />
                )
                : type === 'line' || type === 'combo'
                ? (
                  <Line
                    key={item.key}
                    type="monotone"
                    dataKey={item.key}
                    name={item.label}
                    stroke={item.color}
                    strokeWidth={2.5}
                    dot={item.dot ?? (item.qualityKey
                      ? (props) => (
                        <circle
                          cx={props.cx}
                          cy={props.cy}
                          r={3}
                          fill={props.payload?.[item.qualityKey] ? '#dc2626' : item.color}
                        />
                      )
                      : { r: 3, fill: item.color, stroke: item.color, strokeWidth: 0 })}
                    activeDot={{ r: 5, strokeWidth: 0 }}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                )
                : (
                  <Area
                    key={item.key}
                    type="monotone"
                    dataKey={item.key}
                    name={item.label}
                    stroke={item.color}
                    strokeWidth={2.5}
                    fill={`url(#${gradientId}-${item.key})`}
                    dot={false}
                    activeDot={{ r: 5, strokeWidth: 0 }}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                )
            ))}
          </Chart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
