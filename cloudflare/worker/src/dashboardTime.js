const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const SUPPORTED_PERIODS = new Set(['today', '7d', '30d', 'month'])

function vietnamParts(date) {
  const shifted = new Date(date.getTime() + VIETNAM_OFFSET_MS)
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    millisecond: shifted.getUTCMilliseconds(),
  }
}

function vietnamDate(parts) {
  return new Date(Date.UTC(
    parts.year,
    parts.month,
    parts.day,
    parts.hour || 0,
    parts.minute || 0,
    parts.second || 0,
    parts.millisecond || 0,
  ))
}

function toUtc(parts) {
  return new Date(vietnamDate(parts).getTime() - VIETNAM_OFFSET_MS)
}

function formatVietnamIso(utcDate) {
  return new Date(utcDate.getTime() + VIETNAM_OFFSET_MS)
    .toISOString()
    .replace('Z', '+07:00')
}

function addCalendarDays(parts, amount) {
  const shifted = vietnamDate(parts)
  shifted.setUTCDate(shifted.getUTCDate() + amount)
  return {
    ...parts,
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
  }
}

function buildRange(fromParts, toParts, endDateParts = toParts) {
  const from = toUtc(fromParts)
  const to = toUtc(toParts)
  return {
    from: formatVietnamIso(from),
    to: formatVietnamIso(to),
    startUtc: from.toISOString(),
    endUtc: to.toISOString(),
    startDate: `${fromParts.year}-${String(fromParts.month + 1).padStart(2, '0')}-${String(fromParts.day).padStart(2, '0')}`,
    endDate: `${endDateParts.year}-${String(endDateParts.month + 1).padStart(2, '0')}-${String(endDateParts.day).padStart(2, '0')}`,
  }
}

export function getDashboardRanges(period, now = new Date()) {
  if (!SUPPORTED_PERIODS.has(period)) {
    throw new Error('Khoảng thời gian không hợp lệ.')
  }

  const current = vietnamParts(now)
  const todayStart = { ...current, hour: 0, minute: 0, second: 0, millisecond: 0 }
  const todayRange = buildRange(todayStart, current)

  let currentStart
  let previousStart
  let previousEnd
  let previousEndDate

  if (period === 'today') {
    currentStart = todayStart
    previousStart = addCalendarDays(todayStart, -1)
    previousEnd = addCalendarDays(current, -1)
  } else if (period === '7d' || period === '30d') {
    const days = period === '7d' ? 7 : 30
    currentStart = addCalendarDays(todayStart, -(days - 1))
    previousStart = addCalendarDays(currentStart, -days)
    previousEnd = addCalendarDays(current, -days)
  } else {
    currentStart = { ...todayStart, day: 1 }

    const previousMonth = new Date(Date.UTC(
      current.year,
      current.month - 1,
      1,
    ))

    const previousMonthLastDay = new Date(Date.UTC(
      previousMonth.getUTCFullYear(),
      previousMonth.getUTCMonth() + 1,
      0,
    )).getUTCDate()

    previousStart = {
      ...current,
      year: previousMonth.getUTCFullYear(),
      month: previousMonth.getUTCMonth(),
      day: 1,
      hour: 0,
      minute: 0,
      second: 0,
      millisecond: 0,
    }

    // Mốc kết thúc truy vấn là đầu tháng kế tiếp
    const nextMonth = new Date(Date.UTC(
      previousMonth.getUTCFullYear(),
      previousMonth.getUTCMonth() + 1,
      1,
    ))

    previousEnd = {
      ...current,
      year: nextMonth.getUTCFullYear(),
      month: nextMonth.getUTCMonth(),
      day: 1,
      hour: 0,
      minute: 0,
      second: 0,
      millisecond: 0,
    }

    // Ngày cuối tháng trước để hiển thị
    previousEndDate = {
      year: previousMonth.getUTCFullYear(),
      month: previousMonth.getUTCMonth(),
      day: previousMonthLastDay,
    }
  }

  const currentRange = buildRange(currentStart, current)
  const previousRange = buildRange(
    previousStart,
    previousEnd,
    previousEndDate || previousEnd,
  )
  const startDay = vietnamDate({ ...currentStart, hour: 0, minute: 0, second: 0, millisecond: 0 })
  const daily = []

  for (let cursor = startDay; cursor.getTime() <= vietnamDate(current).getTime(); cursor = new Date(cursor.getTime() + DAY_MS)) {
    daily.push(`${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}-${String(cursor.getUTCDate()).padStart(2, '0')}`)
  }

  return {
    timezone: 'Asia/Ho_Chi_Minh',
    period,
    generatedAt: formatVietnamIso(now),
    current: currentRange,
    previous: previousRange,
    today: todayRange,
    daily,
  }
}
