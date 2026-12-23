import { formatCurrency } from './formatCurrency.js'

const WEEKDAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const WEEKDAY_FULL = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật']

const compactDecimalFormatter = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 1,
})

const compactMillionFormatter = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 2,
})

export function formatShortDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value === null || value === undefined ? '—' : String(value)
  }
  const date = new Date(`${value}T00:00:00+07:00`)
  return date.toLocaleDateString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: 'numeric',
    month: 'numeric',
  })
}

export function formatFullDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value === null || value === undefined ? '—' : String(value)
  }
  const date = new Date(`${value}T00:00:00+07:00`)
  return date.toLocaleDateString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export function formatWeekdayLabel(weekday, { short = false } = {}) {
  const index = Number(weekday) - 1
  if (!Number.isInteger(index) || index < 0 || index > 6) {
    return weekday === null || weekday === undefined ? '—' : String(weekday)
  }
  return short ? WEEKDAY_SHORT[index] : WEEKDAY_FULL[index]
}

export function formatHourLabel(hour, { compact = false, range = false } = {}) {
  const numericHour = Number(hour)
  if (!Number.isInteger(numericHour) || numericHour < 0 || numericHour > 23) {
    return hour === null || hour === undefined ? '—' : String(hour)
  }
  if (range) {
    return `${numericHour}:00 – ${numericHour}:59`
  }
  if (compact) {
    return `${numericHour}h`
  }
  return `${numericHour}:00`
}

export function formatWeekTickLabel(label) {
  if (typeof label !== 'string') {
    return label === null || label === undefined ? '—' : String(label)
  }
  const parts = label.split('–')
  if (parts.length === 2 && parts[0] === parts[1]) {
    return parts[0]
  }
  return label
}

export function formatCompactVnd(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return ''
  }
  const num = Number(value)
  const abs = Math.abs(num)
  if (abs === 0) return '0'
  if (abs < 1000) {
    return formatCurrency(num, '')
  }
  if (abs < 1_000_000) {
    return `${compactDecimalFormatter.format(num / 1000)}k`
  }
  return `${compactMillionFormatter.format(num / 1_000_000)} tr`
}

export function formatYAxisTick(value, unit) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return ''
  }
  const num = Number(value)
  if (unit?.startsWith('VND')) {
    return formatCompactVnd(num)
  }
  const abs = Math.abs(num)
  if (abs >= 1_000_000) {
    return `${compactMillionFormatter.format(num / 1_000_000)} tr`
  }
  if (abs >= 1000) {
    return `${compactDecimalFormatter.format(num / 1000)}k`
  }
  return Math.round(num).toLocaleString('vi-VN', { maximumFractionDigits: 0 })
}

export function formatChartValue(value, unit) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return 'Chưa xác định'
  }
  if (unit?.startsWith('VND')) {
    return formatCurrency(value, unit === 'VND' ? 'đ' : unit)
  }
  const maxDigits = unit === 'lượt' ? 0 : 2
  const formatted = Number(value).toLocaleString('vi-VN', { maximumFractionDigits: maxDigits })
  return `${formatted} ${unit || ''}`.trim()
}

export function formatTooltipSeriesEntry(item, defaultUnit) {
  const dataKey = item?.dataKey
  const payload = item?.payload
  if (payload?.[`${dataKey}_incomplete`]) {
    return { text: 'Chưa đủ dữ liệu', isIncomplete: true }
  }
  const value = item?.value
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return { text: 'Chưa xác định', isIncomplete: true }
  }
  const unit = payload?.[`${dataKey}_unit`] || defaultUnit
  return {
    text: formatChartValue(value, unit),
    isIncomplete: false,
  }
}

export function formatDefaultTooltipTitle(label, xKey, payload) {
  const weeklyLabel = payload?.[0]?.payload?.tooltipLabel
  if (weeklyLabel) {
    return `Tuần ${weeklyLabel}`
  }
  if (xKey === 'hour') {
    return formatHourLabel(label, { range: true })
  }
  if (xKey === 'weekday') {
    return formatWeekdayLabel(label, { short: false })
  }
  if (xKey === 'date') {
    return formatFullDate(label)
  }
  return label === null || label === undefined ? '—' : String(label)
}

export function getYAxisWidth(data = [], seriesKeys = [], unit = '', chartWidth = 360) {
  let maxLen = 2
  for (const row of data) {
    for (const key of seriesKeys) {
      const val = row?.[key]
      if (Number.isFinite(Number(val))) {
        const len = formatYAxisTick(val, unit).length
        if (len > maxLen) maxLen = len
      }
    }
  }
  const base = chartWidth < 360 ? 34 : 38
  return Math.min(58, Math.max(base, maxLen * 7 + 12))
}

export function getXAxisConfig({
  xKey,
  dataLength = 0,
  chartWidth = 360,
  type = 'line',
  isWeekly = false,
}) {
  const isCompact = chartWidth < 400
  const tickFontSize = chartWidth < 360 ? 10 : 11
  const isCombo = type === 'combo'

  if (xKey === 'weekday') {
    return {
      interval: 0,
      minTickGap: 4,
      ticks: undefined,
      tickFontSize,
      padding: isCombo ? { left: 4, right: 4 } : { left: 12, right: 12 },
    }
  }

  if (xKey === 'hour') {
    const ticks = chartWidth < 360
      ? [0, 6, 12, 18, 23]
      : chartWidth < 560
        ? [0, 4, 8, 12, 16, 20, 23]
        : [0, 3, 6, 9, 12, 15, 18, 21, 23]
    return {
      interval: 0,
      minTickGap: 8,
      ticks,
      tickFontSize,
      padding: isCombo ? { left: 4, right: 4 } : { left: 12, right: 14 },
    }
  }

  if (dataLength <= 1) {
    return {
      interval: 0,
      minTickGap: 8,
      ticks: undefined,
      tickFontSize,
      padding: isCombo ? { left: 4, right: 4 } : { left: 18, right: 18 },
    }
  }

  if (isWeekly) {
    return {
      interval: 'preserveStartEnd',
      minTickGap: isCompact ? 26 : 16,
      ticks: undefined,
      tickFontSize,
      padding: isCombo ? { left: 4, right: 4 } : { left: 14, right: 16 },
    }
  }

  if (dataLength <= 7) {
    return {
      interval: chartWidth < 320 ? 'preserveStartEnd' : 0,
      minTickGap: 10,
      ticks: undefined,
      tickFontSize,
      padding: isCombo ? { left: 4, right: 4 } : { left: 12, right: 14 },
    }
  }

  return {
    interval: 'preserveStartEnd',
    minTickGap: isCompact ? 30 : 22,
    ticks: undefined,
    tickFontSize,
    padding: isCombo ? { left: 4, right: 4 } : { left: 12, right: 14 },
  }
}

export function selectVisiblePointLabelIndices(data = [], key, chartWidth = 360) {
  const validIndices = []
  for (let i = 0; i < data.length; i += 1) {
    const row = data[i]
    const value = row?.[key]
    if (!row?.[`${key}_incomplete`] && value !== null && value !== undefined && Number.isFinite(Number(value))) {
      validIndices.push(i)
    }
  }
  if (validIndices.length === 0) return new Set()

  const plotWidth = Math.max(180, chartWidth - 56)
  const minLabelSpacing = chartWidth < 400 ? 44 : 48
  const maxLabels = Math.max(2, Math.floor(plotWidth / minLabelSpacing))
  if (validIndices.length <= maxLabels) {
    return new Set(validIndices)
  }

  const step = Math.max(2, Math.ceil(data.length / maxLabels))
  const selected = new Set([validIndices[0]])
  let lastSelected = validIndices[0]
  const lastValid = validIndices[validIndices.length - 1]

  for (let idx = 1; idx < validIndices.length - 1; idx += 1) {
    const i = validIndices[idx]
    if (i - lastSelected >= step && lastValid - i >= Math.ceil(step * 0.6)) {
      selected.add(i)
      lastSelected = i
    }
  }
  selected.add(lastValid)
  return selected
}
