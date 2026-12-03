import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assessComparisonPercent,
  formatComparisonPercent,
  formatComparisonPeriods,
  hasCoverageDenominator,
  hasSameCoverage,
} from './comparisonHelpers.js'

const coverage = (valid, eligible, coveragePercent = (valid / eligible) * 100) => ({
  valid_shifts: valid,
  eligible_shifts: eligible,
  missing_shifts: eligible - valid,
  coverage_percent: coveragePercent,
})

const equalCoverage = [
  [coverage(8, 10), coverage(4, 5)],
]

const formatPercent = (value) => `${value > 0 ? '+' : ''}${value}%`

test('coverage requires a positive denominator and valid integer counts', () => {
  assert.equal(hasCoverageDenominator(coverage(0, 1)), true)
  assert.equal(hasCoverageDenominator(coverage(0, 0, null)), false)
  assert.equal(hasCoverageDenominator(coverage(2, 1)), false)
  assert.equal(hasCoverageDenominator(coverage(1.5, 2)), false)
  assert.equal(hasCoverageDenominator(null), false)
})

test('coverage equivalence compares exact ratios, not rounded percentages', () => {
  assert.equal(hasSameCoverage(coverage(8, 10), coverage(4, 5)), true)
  assert.equal(hasSameCoverage(coverage(1, 3, 33.3), coverage(333, 1000, 33.3)), false)
})

test('equal valid coverage permits positive, negative, and zero percent values', () => {
  assert.deepEqual(
    assessComparisonPercent({ current: 5, previous: 4, change_percent: 25 }, equalCoverage),
    { status: 'value', value: 25 },
  )
  assert.equal(
    formatComparisonPercent({ current: 3, previous: 4, change_percent: -25 }, equalCoverage, formatPercent),
    '-25%',
  )
  assert.equal(
    formatComparisonPercent({ current: 4, previous: 4, change_percent: 0 }, equalCoverage, formatPercent),
    '0%',
  )
})

test('missing values or invalid coverage take priority over mismatch and zero', () => {
  assert.equal(
    formatComparisonPercent(
      { current: null, previous: 0, change_percent: null },
      [[coverage(8, 10), coverage(4, 6)]],
      formatPercent,
    ),
    'Chưa đủ dữ liệu để so sánh %',
  )
  assert.equal(
    formatComparisonPercent(
      { current: 1, previous: null, change_percent: null },
      equalCoverage,
      formatPercent,
    ),
    'Chưa đủ dữ liệu để so sánh %',
  )
  assert.equal(
    formatComparisonPercent(
      { current: 1, previous: 0, change_percent: null },
      [[coverage(0, 0, null), coverage(1, 2)]],
      formatPercent,
    ),
    'Chưa đủ dữ liệu để so sánh %',
  )
})

test('different ratios are identified even when valid counts or eligible counts match', () => {
  const validCountsMatch = [[coverage(4, 10), coverage(4, 8)]]
  const eligibleCountsMatch = [[coverage(4, 8), coverage(5, 8)]]

  assert.equal(
    assessComparisonPercent({ current: 1, previous: 1, change_percent: 0 }, validCountsMatch).status,
    'coverage-mismatch',
  )
  assert.equal(
    assessComparisonPercent({ current: 1, previous: 1, change_percent: 0 }, eligibleCountsMatch).status,
    'coverage-mismatch',
  )
})

test('previous zero is reported only after both coverage values match', () => {
  assert.equal(
    formatComparisonPercent(
      { current: 4, previous: 0, change_percent: null },
      equalCoverage,
      formatPercent,
    ),
    'Không tính được % vì kỳ trước bằng 0',
  )
  assert.equal(
    formatComparisonPercent(
      { current: 4, previous: 0, change_percent: null },
      [[coverage(8, 10), coverage(3, 5)]],
      formatPercent,
    ),
    'Không so sánh % do Coverage khác nhau',
  )
})

test('net comparison requires both income and fuel coverage pairs to match', () => {
  const result = assessComparisonPercent(
    { current: -30, previous: -40, change_percent: 25 },
    [
      [coverage(8, 10), coverage(4, 5)],
      [coverage(7, 10), coverage(4, 5)],
    ],
  )
  const invalidIncome = assessComparisonPercent(
    { current: -30, previous: -40, change_percent: 25 },
    [
      [coverage(0, 0, null), coverage(4, 5)],
      [coverage(8, 10), coverage(4, 5)],
    ],
  )

  assert.equal(result.status, 'coverage-mismatch')
  assert.equal(invalidIncome.status, 'insufficient')
})

test('comparison period formatting uses Vietnam time and the full prior month date', () => {
  const periods = formatComparisonPeriods(
    'month',
    {
      from: '2026-12-01T00:00:00+07:00',
      to: '2026-12-03T14:30:00+07:00',
    },
    {
      from: '2026-11-01T00:00:00+07:00',
      to: '2026-12-01T00:00:00+07:00',
      start_date: '2026-11-01',
      end_date: '2026-11-30',
    },
  )

  assert.match(periods.current, /00:00 01\/12\/2026.*14:30 03\/12\/2026/)
  assert.match(periods.previous, /01\/11\/2026.*30\/11\/2026/)
  assert.doesNotMatch(periods.previous, /01\/12\/2026/)
})

test('comparison period formatting handles other periods and incomplete API dates safely', () => {
  const today = formatComparisonPeriods(
    'today',
    { from: '2026-12-03T00:00:00+07:00', to: '2026-12-03T14:30:00+07:00' },
    { from: '2026-12-02T00:00:00+07:00', to: '2026-12-02T14:30:00+07:00' },
  )
  const missingMonthEnd = formatComparisonPeriods(
    'month',
    { from: null, to: 'not-a-date' },
    { from: '2026-11-01T00:00:00+07:00', to: '2026-12-01T00:00:00+07:00' },
  )

  assert.match(today.previous, /00:00 02\/12\/2026.*14:30 02\/12\/2026/)
  assert.equal(today.current.includes('Invalid Date'), false)
  assert.equal(missingMonthEnd.current, 'Chưa có thông tin khoảng thời gian')
  assert.equal(missingMonthEnd.previous, 'Chưa có thông tin khoảng thời gian')
})
