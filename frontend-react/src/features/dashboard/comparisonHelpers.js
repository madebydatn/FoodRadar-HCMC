const DATE_RANGE_UNAVAILABLE = 'Chưa có thông tin khoảng thời gian'

const dateTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function hasCoverageDenominator(coverage) {
  return Number.isSafeInteger(coverage?.valid_shifts) &&
    Number.isSafeInteger(coverage?.eligible_shifts) &&
    coverage.eligible_shifts > 0 &&
    coverage.valid_shifts >= 0 &&
    coverage.valid_shifts <= coverage.eligible_shifts
}

export function hasSameCoverage(current, previous) {
  if (!hasCoverageDenominator(current) || !hasCoverageDenominator(previous)) {
    return false
  }
  return BigInt(current.valid_shifts) * BigInt(previous.eligible_shifts) ===
    BigInt(previous.valid_shifts) * BigInt(current.eligible_shifts)
}

export function assessComparisonPercent(comparison, coveragePairs) {
  if (
    !comparison ||
    !Number.isFinite(comparison.current) ||
    !Number.isFinite(comparison.previous)
  ) {
    return { status: 'insufficient' }
  }

  if (
    !Array.isArray(coveragePairs) ||
    coveragePairs.length === 0 ||
    coveragePairs.some(([current, previous]) =>
      !hasCoverageDenominator(current) || !hasCoverageDenominator(previous)
    )
  ) {
    return { status: 'insufficient' }
  }

  if (coveragePairs.some(([current, previous]) => !hasSameCoverage(current, previous))) {
    return { status: 'coverage-mismatch' }
  }

  if (comparison.previous === 0) {
    return { status: 'previous-zero' }
  }

  if (!Number.isFinite(comparison.change_percent)) {
    return { status: 'insufficient' }
  }

  return { status: 'value', value: comparison.change_percent }
}

export function formatComparisonPercent(comparison, coveragePairs, formatPercent) {
  const result = assessComparisonPercent(comparison, coveragePairs)

  if (result.status === 'coverage-mismatch') {
    return 'Không so sánh % do Coverage khác nhau'
  }
  if (result.status === 'previous-zero') {
    return 'Không tính được % vì kỳ trước bằng 0'
  }
  if (result.status === 'insufficient') {
    return 'Chưa đủ dữ liệu để so sánh %'
  }
  return formatPercent(result.value)
}

function formatDateTimeRange(from, to) {
  if (typeof from !== 'string' || typeof to !== 'string') {
    return DATE_RANGE_UNAVAILABLE
  }

  const start = new Date(from)
  const end = new Date(to)
  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    end < start
  ) {
    return DATE_RANGE_UNAVAILABLE
  }

  return `${dateTimeFormatter.format(start)} – ${dateTimeFormatter.format(end)}`
}

function formatDateOnlyRange(startDate, endDate) {
  const isValidDate = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false
    }
    const parsed = new Date(`${value}T00:00:00Z`)
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
  }

  if (!isValidDate(startDate) || !isValidDate(endDate) || endDate < startDate) {
    return DATE_RANGE_UNAVAILABLE
  }

  const start = new Date(`${startDate}T00:00:00+07:00`)
  const end = new Date(`${endDate}T00:00:00+07:00`)
  return `${dateFormatter.format(start)} – ${dateFormatter.format(end)}`
}

export function formatComparisonPeriods(period, currentRange, previousPeriod) {
  return {
    current: formatDateTimeRange(currentRange?.from, currentRange?.to),
    previous: period === 'month'
      ? formatDateOnlyRange(previousPeriod?.start_date, previousPeriod?.end_date)
      : formatDateTimeRange(previousPeriod?.from, previousPeriod?.to),
  }
}
