import { useId, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

function formatValue(value, unit) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return 'Chưa xác định'
  const formatted = Number(value).toLocaleString('vi-VN', { maximumFractionDigits: 2 })
  return unit === 'VND' ? `${formatted} đ` : `${formatted} ${unit || ''}`.trim()
}

function ChartTooltip({ active, payload, label, unit }) {
  if (!active || !payload?.length) return null
  return (
    <div className="dashboard-chart-tooltip">
      <strong>{label}</strong>
      {payload.map((item) => (
        <div key={item.dataKey} style={{ color: item.color }}>
          {item.name}: {formatValue(item.value, item.payload?.[`${item.dataKey}_unit`] || unit)}
          {item.payload?.[`${item.dataKey}_incomplete`] ? ' · Dữ liệu chưa đầy đủ' : ''}
        </div>
      ))}
    </div>
  )
}

function QualityLineShape({ points = [], qualityKey, stroke, strokeWidth }) {
  return (
    <g>
      {points.slice(1).map((point, index) => {
        const previous = points[index]
        if (
          !Number.isFinite(previous.x) ||
          !Number.isFinite(previous.y) ||
          !Number.isFinite(point.x) ||
          !Number.isFinite(point.y)
        ) {
          return null
        }

        const incomplete = previous.payload?.[qualityKey] || point.payload?.[qualityKey]
        return (
          <path
            key={`${previous.x}-${point.x}`}
            d={`M${previous.x},${previous.y}L${point.x},${point.y}`}
            fill="none"
            stroke={incomplete ? '#dc2626' : stroke}
            strokeWidth={strokeWidth}
          />
        )
      })}
    </g>
  )
}

export default function AreaLineChart({
  data,
  xKey,
  series,
  type = 'area',
  unit,
  formatX,
}) {
  const [visible, setVisible] = useState(() =>
    Object.fromEntries(series.map((item) => [item.key, true]))
  )
  const gradientId = `dashboard-gradient-${useId().replace(/:/g, '')}`
  const Chart = type === 'line' ? LineChart : AreaChart

  return (
    <div className="dashboard-chart">
      <div className="dashboard-chart-legend" aria-label="Chuỗi dữ liệu">
        {series.map((item) => (
          <button
            key={item.key}
            className={visible[item.key] ? 'is-visible' : ''}
            type="button"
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
          <Chart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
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
              width={48}
              tick={{ fill: 'var(--muted)', fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(value) => Number(value).toLocaleString('vi-VN', { notation: 'compact' })}
            />
            <Tooltip content={<ChartTooltip unit={unit} />} />
            {series.filter((item) => visible[item.key]).map((item) => (
              type === 'line'
                ? (
                  <Line
                    key={item.key}
                    type="monotone"
                    dataKey={item.key}
                    name={item.label}
                    stroke={item.color}
                    strokeWidth={2.5}
                    shape={item.qualityKey
                      ? (props) => (
                        <QualityLineShape
                          {...props}
                          qualityKey={item.qualityKey}
                        />
                      )
                      : undefined}
                    dot={item.qualityKey
                      ? (props) => (
                        <circle
                          cx={props.cx}
                          cy={props.cy}
                          r={3}
                          fill={props.payload?.[item.qualityKey] ? '#dc2626' : item.color}
                        />
                      )
                      : { r: 3, fill: item.color, stroke: item.color, strokeWidth: 0 }}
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
