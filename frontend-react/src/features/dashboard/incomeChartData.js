const INCOME_SERIES_KEYS = ['total_income', 'fuel_cost', 'income_after_fuel']

function getWeekStart(date) {
  const [year, month, day] = date.split('-').map(Number)
  const weekStart = new Date(Date.UTC(year, month - 1, day))
  const daysSinceMonday = (weekStart.getUTCDay() + 6) % 7
  weekStart.setUTCDate(weekStart.getUTCDate() - daysSinceMonday)
  return weekStart.toISOString().slice(0, 10)
}

function formatDisplayDate(date, includeYear = false) {
  const [year, month, day] = date.split('-')
  const shortDate = `${Number(day)}/${Number(month)}`
  return includeYear ? `${shortDate}/${year}` : shortDate
}

function sumCompleteValues(days, key) {
  const incompleteKey = `${key}_incomplete`
  const incomplete = days.some((day) =>
    Boolean(day[incompleteKey]) || !Number.isFinite(day[key])
  )

  return {
    value: incomplete
      ? null
      : days.reduce((total, day) => total + day[key], 0),
    incomplete,
  }
}

export function aggregateDailyByWeek(daily) {
  const orderedDaily = [...daily].sort((a, b) => a.date.localeCompare(b.date))
  const weeks = new Map()

  for (const day of orderedDaily) {
    const weekStart = getWeekStart(day.date)
    if (!weeks.has(weekStart)) weeks.set(weekStart, [])
    weeks.get(weekStart).push(day)
  }

  return [...weeks.values()].map((days) => {
    const startDate = days[0].date
    const endDate = days[days.length - 1].date
    const totals = Object.fromEntries(INCOME_SERIES_KEYS.map((key) => [
      key,
      sumCompleteValues(days, key),
    ]))

    return {
      date: `${formatDisplayDate(startDate)}–${formatDisplayDate(endDate)}`,
      startDate,
      endDate,
      tooltipLabel: `${formatDisplayDate(startDate, true)}–${formatDisplayDate(endDate, true)}`,
      ...Object.fromEntries(INCOME_SERIES_KEYS.flatMap((key) => [
        [key, totals[key].value],
        [`${key}_incomplete`, totals[key].incomplete],
      ])),
    }
  })
}

export function prepareIncomeChartData(daily, period) {
  const dailyWithCoverage = daily.map((day) => {
    const incomeCoverage = day.data_quality?.income?.coverage
    const fuelCoverage = day.data_quality?.fuel?.coverage
    const hasShifts = (incomeCoverage?.eligible_shifts ?? 0) > 0

    return {
      ...day,
      total_income_incomplete: hasShifts && incomeCoverage.missing_shifts > 0,
      fuel_cost_incomplete: hasShifts && fuelCoverage?.missing_shifts > 0,
      income_after_fuel_incomplete: hasShifts && (
        incomeCoverage.missing_shifts > 0 ||
        fuelCoverage?.missing_shifts > 0
      ),
    }
  })

  return period === '30d' || period === 'month'
    ? aggregateDailyByWeek(dailyWithCoverage)
    : dailyWithCoverage
}

export function prepareDailyHourlyIncomeData(daily = []) {
  return daily.map((day) => {
    const metric = day.income_per_hour
    const coverage = day.income_per_hour_coverage
    const eligibleShifts = coverage?.eligible_shifts ?? day.completed_shifts ?? 0
    const hasCompleteCoverage = Number.isSafeInteger(coverage?.valid_shifts) &&
      Number.isSafeInteger(coverage?.eligible_shifts) &&
      coverage.valid_shifts === coverage.eligible_shifts
    const incomplete = eligibleShifts > 0 &&
      (metric === null || metric === undefined || !hasCompleteCoverage)

    if (eligibleShifts === 0) {
      return {
        ...day,
        income_per_hour: 0,
        income_per_hour_total_after_fuel: 0,
        income_per_hour_total_hours: 0,
        income_per_hour_incomplete: false,
      }
    }

    return {
      ...day,
      income_per_hour: incomplete ? null : metric,
      income_per_hour_total_after_fuel: incomplete ? null : day.income_per_hour_total_after_fuel,
      income_per_hour_total_hours: incomplete ? null : day.income_per_hour_total_hours,
      income_per_hour_incomplete: incomplete,
    }
  })
}
