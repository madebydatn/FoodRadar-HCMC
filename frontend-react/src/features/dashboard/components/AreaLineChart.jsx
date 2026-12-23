import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  formatCompactVnd,
  formatDefaultTooltipTitle,
  formatHourLabel,
  formatShortDate,
  formatTooltipSeriesEntry,
  formatWeekTickLabel,
  formatWeekdayLabel,
  formatYAxisTick,
  getXAxisConfig,
  getYAxisWidth,
  selectVisiblePointLabelIndices,
} from '../chartFormatters'

function ChartTooltip({
  active,
  payload,
  label,
  unit,
  xKey,
  formatTooltipLabel,
  getTooltipExtras,
}) {
  if (!active || !payload?.length) return null
  const title = formatTooltipLabel
    ? formatTooltipLabel(label, payload)
    : formatDefaultTooltipTitle(label, xKey, payload)
  const extras = getTooltipExtras ? getTooltipExtras(payload[0]?.payload) : []

  return (
    <div className="dashboard-chart-tooltip">
      <strong>{title}</strong>
      {payload.map((item) => {
        const entry = formatTooltipSeriesEntry(item, unit)
        return (
          <div key={item.dataKey} className="dashboard-chart-tooltip-row">
            <span className="dashboard-chart-tooltip-name">
              <span
                className="dashboard-chart-tooltip-swatch"
                style={{ background: item.color }}
                aria-hidden="true"
              />
              {item.name}
            </span>
            <span className={`dashboard-chart-tooltip-value${entry.isIncomplete ? ' is-incomplete' : ''}`}>
              {entry.text}
            </span>
          </div>
        )
      })}
      {extras.map((extra) => (
        <div key={extra.label} className="dashboard-chart-tooltip-row">
          <span className="dashboard-chart-tooltip-name">{extra.label}</span>
          <span className={`dashboard-chart-tooltip-value${extra.isIncomplete ? ' is-incomplete' : ''}`}>
            {extra.value}
          </span>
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
  isWeekly = false,
  formatX,
  formatTooltipLabel,
  getTooltipExtras,
}) {
  const [visible, setVisible] = useState(() =>
    Object.fromEntries(series.map((item) => [item.key, true]))
  )
  const plotRef = useRef(null)
  const [chartWidth, setChartWidth] = useState(360)
  const gradientId = `dashboard-gradient-${useId().replace(/:/g, '')}`

  useEffect(() => {
    const node = plotRef.current
    if (!node) return undefined

    const updateWidth = (nextWidth) => {
      if (nextWidth > 0) {
        setChartWidth((prev) => (Math.abs(prev - nextWidth) >= 4 ? nextWidth : prev))
      }
    }

    updateWidth(node.getBoundingClientRect().width)
    if (typeof ResizeObserver === 'undefined') return undefined

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateWidth(entry.contentRect.width)
      }
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const Chart = type === 'combo'
    ? ComposedChart
    : type === 'line'
      ? LineChart
      : AreaChart

  const chartData = useMemo(() => (
    type === 'combo'
      ? data.map((point) => series.reduce((next, item) => {
        if (item.type !== 'line' || !point[`${item.key}_incomplete`]) return next
        return { ...next, [item.key]: null }
      }, point))
      : data
  ), [data, series, type])

  const visibleSeries = series.filter((item) => visible[item.key])
  const visibleKeys = (visibleSeries.length > 0 ? visibleSeries : series).map((item) => item.key)
  const hasPointLabels = visibleSeries.some((item) => item.showPointLabels)
  const xAxisConfig = getXAxisConfig({
    xKey,
    dataLength: chartData.length,
    chartWidth,
    type,
    isWeekly,
  })
  const yAxisWidth = getYAxisWidth(chartData, visibleKeys, unit, chartWidth)

  const defaultFormatX = (value) => {
    if (xKey === 'hour') return formatHourLabel(value, { compact: chartWidth < 420 })
    if (xKey === 'weekday') return formatWeekdayLabel(value, { short: true })
    if (xKey === 'date') return isWeekly ? formatWeekTickLabel(value) : formatShortDate(value)
    return value
  }
  const tickFormatter = formatX || defaultFormatX
  const unitDisplay = unit === 'VND' ? 'đ' : unit

  return (
    <div className="dashboard-chart">
      <div className="dashboard-chart-header">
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
        {unitDisplay && (
          <span className="dashboard-chart-unit">Đơn vị: {unitDisplay}</span>
        )}
      </div>
      <div className="dashboard-chart-plot" ref={plotRef}>
        <ResponsiveContainer width="100%" height="100%">
          <Chart data={chartData} margin={{ top: hasPointLabels ? 20 : 8, right: 16, bottom: 2, left: 0 }}>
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
              tickFormatter={tickFormatter}
              tick={{ fill: 'var(--muted)', fontSize: xAxisConfig.tickFontSize }}
              axisLine={false}
              tickLine={false}
              interval={xAxisConfig.interval}
              minTickGap={xAxisConfig.minTickGap}
              ticks={xAxisConfig.ticks}
              padding={xAxisConfig.padding}
            />
            <YAxis
              width={yAxisWidth}
              allowDecimals={unit !== 'lượt'}
              tick={{ fill: 'var(--muted)', fontSize: chartWidth < 360 ? 10 : 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(value) => formatYAxisTick(value, unit)}
            />
            <Tooltip
              filterNull={false}
              allowEscapeViewBox={{ x: false, y: false }}
              wrapperStyle={{ maxWidth: 'min(260px, calc(100vw - 40px))', zIndex: 20, pointerEvents: 'none' }}
              content={
                <ChartTooltip
                  unit={unit}
                  xKey={xKey}
                  formatTooltipLabel={formatTooltipLabel}
                  getTooltipExtras={getTooltipExtras}
                />
              }
            />
            {visibleSeries.map((item) => (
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
                    >
                      {item.showPointLabels && (() => {
                        const visibleLabelIndices = selectVisiblePointLabelIndices(chartData, item.key, chartWidth)
                        const fontSize = chartWidth < 360 ? 10 : 11
                        return (
                          <LabelList
                            dataKey={item.key}
                            content={(props) => {
                              const { x, y, value, index } = props
                              if (!visibleLabelIndices.has(index) || value === null || value === undefined) {
                                return null
                              }
                              const text = formatCompactVnd(value)
                              if (!text) return null
                              const textAnchor = index === 0
                                ? 'start'
                                : index === chartData.length - 1
                                  ? 'end'
                                  : 'middle'
                              const dy = y < 22 ? 15 : -10
                              return (
                                <text
                                  x={x}
                                  y={y}
                                  dy={dy}
                                  textAnchor={textAnchor}
                                  fill="var(--text-strong)"
                                  stroke="var(--surface)"
                                  strokeWidth={3}
                                  paintOrder="stroke"
                                  fontSize={fontSize}
                                  fontWeight={600}
                                >
                                  {text}
                                </text>
                              )
                            }}
                          />
                        )
                      })()}
                    </Line>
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
