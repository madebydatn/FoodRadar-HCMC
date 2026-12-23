import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatChartValue,
  formatCompactVnd,
  formatDefaultTooltipTitle,
  formatFullDate,
  formatHourLabel,
  formatShortDate,
  formatTooltipSeriesEntry,
  formatWeekTickLabel,
  formatWeekdayLabel,
  formatYAxisTick,
  getXAxisConfig,
  getYAxisWidth,
  selectVisiblePointLabelIndices,
} from './chartFormatters.js'

test('formats daily and full Vietnamese dates cleanly', () => {
  assert.equal(formatShortDate('2026-12-07'), '7/12')
  assert.equal(formatShortDate('2026-01-15'), '15/1')
  assert.equal(formatFullDate('2026-12-07'), '07/12/2026')
  assert.equal(formatShortDate(null), '—')
})

test('formats weekly tick labels including single-day partial weeks', () => {
  assert.equal(formatWeekTickLabel('9/11–15/11'), '9/11–15/11')
  assert.equal(formatWeekTickLabel('7/12–7/12'), '7/12')
})

test('formats hourly and weekday labels for axis and tooltip', () => {
  assert.equal(formatHourLabel(0), '0:00')
  assert.equal(formatHourLabel(14, { compact: true }), '14h')
  assert.equal(formatHourLabel(23, { range: true }), '23:00 – 23:59')

  assert.equal(formatWeekdayLabel(1, { short: true }), 'T2')
  assert.equal(formatWeekdayLabel(7, { short: true }), 'CN')
  assert.equal(formatWeekdayLabel(1, { short: false }), 'Thứ 2')
  assert.equal(formatWeekdayLabel(7, { short: false }), 'Chủ nhật')
})

test('formats large, small, zero, and null Y-axis values without unnecessary decimals', () => {
  assert.equal(formatCompactVnd(-15000), '-15k')
  assert.equal(formatCompactVnd(0), '0')
  assert.equal(formatCompactVnd(500), '500')
  assert.equal(formatCompactVnd(5000), '5k')
  assert.equal(formatCompactVnd(12500), '12,5k')
  assert.equal(formatCompactVnd(500000), '500k')
  assert.equal(formatCompactVnd(1500000), '1,5 tr')
  assert.equal(formatCompactVnd(12000000), '12 tr')
  assert.equal(formatCompactVnd(null), '')

  assert.equal(formatYAxisTick(0, 'lượt'), '0')
  assert.equal(formatYAxisTick(42, 'lượt'), '42')
  assert.equal(formatYAxisTick(1200, 'lượt'), '1,2k')
  assert.equal(formatYAxisTick(25000, 'VND/km'), '25k')
  assert.equal(formatYAxisTick(-15000, 'VND/giờ'), '-15k')
})

test('formats tooltip values and preserves null and incomplete states', () => {
  assert.equal(formatChartValue(0, 'VND'), '0 đ')
  assert.equal(formatChartValue(150000, 'VND'), '150.000 đ')
  assert.equal(formatChartValue(25000, 'VND/km'), '25.000 VND/km')
  assert.equal(formatChartValue(12, 'lượt'), '12 lượt')
  assert.equal(formatChartValue(null, 'VND'), 'Chưa xác định')

  const completeEntry = formatTooltipSeriesEntry(
    { dataKey: 'total_income', value: 250000, payload: { total_income_incomplete: false } },
    'VND',
  )
  assert.deepEqual(completeEntry, { text: '250.000 đ', isIncomplete: false })

  const incompleteEntry = formatTooltipSeriesEntry(
    { dataKey: 'income_after_fuel', value: null, payload: { income_after_fuel_incomplete: true } },
    'VND',
  )
  assert.deepEqual(incompleteEntry, { text: 'Chưa đủ dữ liệu', isIncomplete: true })

  const zeroEntry = formatTooltipSeriesEntry(
    { dataKey: 'fuel_cost', value: 0, payload: { fuel_cost_incomplete: false } },
    'VND',
  )
  assert.deepEqual(zeroEntry, { text: '0 đ', isIncomplete: false })

  const nullWithoutFlag = formatTooltipSeriesEntry(
    { dataKey: 'income_after_fuel_per_km', value: null, payload: {} },
    'VND/km',
  )
  assert.deepEqual(nullWithoutFlag, { text: 'Chưa xác định', isIncomplete: true })
})

test('formats tooltip titles for daily, weekly, hourly, and weekday charts', () => {
  assert.equal(formatDefaultTooltipTitle('2026-12-07', 'date', []), '07/12/2026')
  assert.equal(
    formatDefaultTooltipTitle('1/12–6/12', 'date', [{ payload: { tooltipLabel: '1/12/2026–6/12/2026' } }]),
    'Tuần 1/12/2026–6/12/2026',
  )
  assert.equal(formatDefaultTooltipTitle(9, 'hour', []), '9:00 – 9:59')
  assert.equal(formatDefaultTooltipTitle(7, 'weekday', []), 'Chủ nhật')
})

test('adapts X-axis tick density and Y-axis width for mobile and desktop viewports', () => {
  const mobileHourly = getXAxisConfig({ xKey: 'hour', dataLength: 24, chartWidth: 320 })
  assert.deepEqual(mobileHourly.ticks, [0, 6, 12, 18, 23])

  const desktopHourly = getXAxisConfig({ xKey: 'hour', dataLength: 24, chartWidth: 640 })
  assert.deepEqual(desktopHourly.ticks, [0, 3, 6, 9, 12, 15, 18, 21, 23])

  const mobileWeekday = getXAxisConfig({ xKey: 'weekday', dataLength: 7, chartWidth: 320 })
  assert.equal(mobileWeekday.interval, 0)

  const mobileDaily30 = getXAxisConfig({ xKey: 'date', dataLength: 30, chartWidth: 340 })
  assert.equal(mobileDaily30.interval, 'preserveStartEnd')
  assert.ok(mobileDaily30.minTickGap >= 28)

  const yWidthCompact = getYAxisWidth([{ total_income: 1500000 }], ['total_income'], 'VND', 340)
  assert.ok(yWidthCompact >= 34 && yWidthCompact <= 58)
})

test('selectVisiblePointLabelIndices reduces density on narrow screens and skips incomplete/null points', () => {
  const sevenDays = Array.from({ length: 7 }, (_, i) => ({
    income_per_hour: i === 3 ? null : (i + 1) * 20000,
    income_per_hour_incomplete: i === 3,
  }))
  const desktopSet = selectVisiblePointLabelIndices(sevenDays, 'income_per_hour', 520)
  assert.equal(desktopSet.has(3), false)
  assert.equal(desktopSet.size, 6)

  const thirtyDays = Array.from({ length: 30 }, (_, i) => ({
    income_per_hour: (i + 1) * 10000,
    income_per_hour_incomplete: false,
  }))
  const mobileSet = selectVisiblePointLabelIndices(thirtyDays, 'income_per_hour', 320)
  assert.ok(mobileSet.size <= 8)
  assert.equal(mobileSet.has(0), true)
  assert.equal(mobileSet.has(29), true)
})
