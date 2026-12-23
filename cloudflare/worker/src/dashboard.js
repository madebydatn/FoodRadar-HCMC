import { getDashboardRanges } from './dashboardTime.js'

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })

const fail = (message, status = 400) => json({ error: message }, status)

function numberOrNull(value) {
  if (value === null || value === undefined) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function getOrderCount(row) {
  const count = row.order_count
  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) {
    throw new Error('D1 returned an invalid order count.')
  }
  return count
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0)
}

function resultRows(result) {
  if (!result || !Array.isArray(result.results)) {
    throw new Error('D1 did not return a result set.')
  }
  return result.results
}

function aggregateCount(value) {
  if (typeof value !== 'number') {
    throw new Error('D1 returned an invalid aggregate count.')
  }
  const count = value
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error('D1 returned an invalid aggregate count.')
  }
  return count
}

function round(value, digits = 2) {
  const scale = 10 ** digits
  return Math.round((value + Number.EPSILON) * scale) / scale
}

function getIncome(row) {
  if (getOrderCount(row) === 0) {
    return row.status === 'completed' ? 0 : null
  }
  return Number(row.fare || 0) + Number(row.bonus || 0) + Number(row.tip || 0)
}

function getShiftHours(row) {
  if (row.status !== 'completed') return null
  if (typeof row.started_at !== 'string' || typeof row.ended_at !== 'string') return null
  if (!row.started_at.trim() || !row.ended_at.trim()) return null

  const startMs = Date.parse(row.started_at)
  const endMs = Date.parse(row.ended_at)
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return null
  }

  return (endMs - startMs) / 3_600_000
}

function getCoverage(eligibleShifts, validShifts) {
  return {
    valid_shifts: validShifts,
    eligible_shifts: eligibleShifts,
    missing_shifts: Math.max(0, eligibleShifts - validShifts),
    coverage_percent: eligibleShifts === 0
      ? null
      : round((validShifts / eligibleShifts) * 100),
  }
}

function metric(rows, unit, isValid, numerator, denominator) {
  const eligible = rows.length
  const validRows = rows.filter(isValid)
  const top = sum(validRows.map(numerator))
  const bottom = denominator ? sum(validRows.map(denominator)) : validRows.length

  return {
    value: bottom > 0 ? round(top / bottom, 2) : null,
    unit,
    coverage: getCoverage(eligible, validRows.length),
  }
}

export function aggregateRows(rows) {
  const eligible = rows.length
  const incomeRows = rows.filter((row) => getIncome(row) !== null)
  const orderedIncomeRows = incomeRows.filter((row) => getOrderCount(row) > 0)
  const fuelRows = rows.filter((row) => numberOrNull(row.fuel_cost) !== null)
  const distanceRows = rows.filter((row) => numberOrNull(row.distance_km) !== null)
  const literRows = rows.filter((row) =>
    numberOrNull(row.distance_km) !== null &&
    numberOrNull(row.fuel_consumed) !== null
  )
  const recordedIncomes = incomeRows.map(getIncome)
  const knownIncome = sum(recordedIncomes)
  const knownFare = sum(orderedIncomeRows.map((row) => Number(row.fare || 0)))
  const knownBonus = sum(orderedIncomeRows.map((row) => Number(row.bonus || 0)))
  const knownTip = sum(orderedIncomeRows.map((row) => Number(row.tip || 0)))
  const knownFuelCost = sum(fuelRows.map((row) => Number(row.fuel_cost)))
  const knownDistance = sum(distanceRows.map((row) => Number(row.distance_km)))
  const knownFuelConsumed = sum(literRows.map((row) => Number(row.fuel_consumed)))
  const totalOrders = sum(rows.map(getOrderCount))
  const missingIncome = eligible - incomeRows.length
  const missingFuel = eligible - fuelRows.length

  const totalIncome = eligible === 0
    ? 0
    : missingIncome > 0 ? null : knownIncome
  const fuelCost = eligible === 0
    ? 0
    : missingFuel > 0 ? null : knownFuelCost
  const distanceKm = eligible === 0
    ? 0
    : distanceRows.length < eligible ? null : knownDistance

  const afterFuelRows = rows.filter((row) =>
    getIncome(row) !== null &&
    numberOrNull(row.fuel_cost) !== null
  )
  const knownSubsetAfterFuel = sum(afterFuelRows.map((row) =>
    getIncome(row) - Number(row.fuel_cost)
  ))
  const incomeAfterFuel = eligible === 0
    ? 0
    : missingIncome === 0 && missingFuel === 0
      ? knownIncome - knownFuelCost
      : null

  const incomeCoverage = getCoverage(eligible, incomeRows.length)
  const fuelCoverage = getCoverage(eligible, fuelRows.length)
  const distanceCoverage = getCoverage(eligible, distanceRows.length)
  const fuelConsumedCoverage = getCoverage(eligible, literRows.length)

  return {
    total_income: totalIncome,
    total_income_known_subset: eligible === 0 || incomeRows.length > 0
      ? knownIncome
      : null,
    fare: missingIncome === 0 ? knownFare : null,
    bonus: missingIncome === 0 ? knownBonus : null,
    tip: missingIncome === 0 ? knownTip : null,
    fare_known_subset: eligible === 0 || incomeRows.length > 0 ? knownFare : null,
    bonus_known_subset: eligible === 0 || incomeRows.length > 0 ? knownBonus : null,
    tip_known_subset: eligible === 0 || incomeRows.length > 0 ? knownTip : null,
    fuel_cost: fuelCost,
    fuel_cost_known_subset: eligible === 0 || fuelRows.length > 0
      ? knownFuelCost
      : null,
    income_after_fuel: incomeAfterFuel,
    income_after_fuel_known_subset: eligible === 0 || afterFuelRows.length > 0
      ? knownSubsetAfterFuel
      : null,
    distance_km: distanceKm,
    distance_known_subset: eligible === 0 || distanceRows.length > 0
      ? knownDistance
      : null,
    completed_shifts: rows.filter((row) => row.status === 'completed').length,
    total_orders: totalOrders,
    income_coverage: incomeCoverage,
    fuel_coverage: fuelCoverage,
    distance_coverage: distanceCoverage,
    fuel_consumed_coverage: fuelConsumedCoverage,
    warnings: [
      ...(eligible > 0 && missingFuel > 0
        ? ['Một số ca chưa có dữ liệu chi phí nhiên liệu nên chưa thể tổng hợp đầy đủ chi phí.']
        : []),
    ],
  }
}

export function buildEfficiency(rows) {
  const withRecordedIncome = (row) => getIncome(row) !== null
  const hasPositiveDistance = (row) => {
    const distance = numberOrNull(row.distance_km)
    return distance !== null && distance > 0
  }
  const hasFuelCost = (row) => numberOrNull(row.fuel_cost) !== null
  const hasPositiveFuelConsumed = (row) => {
    const fuelConsumed = numberOrNull(row.fuel_consumed)
    return fuelConsumed !== null && fuelConsumed > 0
  }
  const incomeAndDistance = (row) => withRecordedIncome(row) && hasPositiveDistance(row)
  const fuelAndDistance = (row) => hasFuelCost(row) && hasPositiveDistance(row)
  const afterFuelAndDistance = (row) =>
    withRecordedIncome(row) && hasFuelCost(row) && hasPositiveDistance(row)
  const distanceAndLiters = (row) =>
    hasPositiveDistance(row) && hasPositiveFuelConsumed(row)
  const afterFuelAndHours = (row) =>
    withRecordedIncome(row) && hasFuelCost(row) && getShiftHours(row) !== null
  const getAfterFuel = (row) => getIncome(row) - Number(row.fuel_cost)

  const validHourRows = rows.filter(afterFuelAndHours)
  const hourlyTotalAfterFuel = validHourRows.length > 0
    ? sum(validHourRows.map(getAfterFuel))
    : null
  const hourlyTotalHours = validHourRows.length > 0
    ? round(sum(validHourRows.map(getShiftHours)), 2)
    : null

  return {
    income_per_hour: {
      ...metric(
        rows,
        'VND/giờ',
        afterFuelAndHours,
        getAfterFuel,
        getShiftHours,
      ),
      total_after_fuel: hourlyTotalAfterFuel,
      total_hours: hourlyTotalHours,
    },
    income_per_km: metric(
      rows,
      'VND/km',
      incomeAndDistance,
      getIncome,
      (row) => Number(row.distance_km),
    ),
    fuel_cost_per_km: metric(
      rows,
      'VND/km',
      fuelAndDistance,
      (row) => Number(row.fuel_cost),
      (row) => Number(row.distance_km),
    ),
    after_fuel_per_km: metric(
      rows,
      'VND/km',
      afterFuelAndDistance,
      (row) => getIncome(row) - Number(row.fuel_cost),
      (row) => Number(row.distance_km),
    ),
    fuel_economy: metric(
      rows,
      'km/lít',
      distanceAndLiters,
      (row) => Number(row.distance_km),
      (row) => Number(row.fuel_consumed),
    ),
    fuel_cost_per_shift: metric(
      rows,
      'VND/ca',
      hasFuelCost,
      (row) => Number(row.fuel_cost),
    ),
  }
}

async function getCompletedShifts(env, userId, range) {
  const result = await env.DB.prepare(`
    WITH eligible_shifts AS (
      SELECT
        id, status, start_km, end_km, distance_km, started_at, ended_at,
        fuel_cost, fuel_consumed,
        strftime('%Y-%m-%d', datetime(ended_at, '+7 hours')) AS local_date
      FROM shifts
      WHERE user_id = ?
        AND status = 'completed'
        AND ended_at >= ?
        AND ended_at < ?
    ),
    orders_by_shift AS (
      SELECT
        shift_id,
        COUNT(*) AS order_count,
        SUM(fare) AS fare,
        SUM(bonus) AS bonus,
        SUM(tip) AS tip
      FROM shift_orders
      WHERE shift_id IN (SELECT id FROM eligible_shifts)
      GROUP BY shift_id
    )
    SELECT
      s.*,
      COALESCE(o.order_count, 0) AS order_count,
      o.fare,
      o.bonus,
      o.tip
    FROM eligible_shifts s
    LEFT JOIN orders_by_shift o ON o.shift_id = s.id
    ORDER BY s.ended_at ASC
  `).bind(userId, range.startUtc, range.endUtc).all()

  return resultRows(result)
}

async function getCurrentShift(env, userId) {
  return env.DB.prepare(`
    WITH active_shift AS (
      SELECT id, start_km, started_at, status
      FROM shifts
      WHERE user_id = ? AND status = 'active'
      LIMIT 1
    ),
    orders_by_shift AS (
      SELECT shift_id, COUNT(*) AS order_count, SUM(fare) AS fare,
        SUM(bonus) AS bonus, SUM(tip) AS tip
      FROM shift_orders
      WHERE shift_id IN (SELECT id FROM active_shift)
      GROUP BY shift_id
    )
    SELECT s.*, COALESCE(o.order_count, 0) AS order_count,
      o.fare, o.bonus, o.tip
    FROM active_shift s
    LEFT JOIN orders_by_shift o ON o.shift_id = s.id
  `).bind(userId).first()
}

export function summarizeDaily(rows, dates) {
  const byDate = new Map()
  for (const row of rows) {
    if (!byDate.has(row.local_date)) byDate.set(row.local_date, [])
    byDate.get(row.local_date).push(row)
  }

  return dates.map((date) => {
    const shifts = byDate.get(date) || []
    const totals = aggregateRows(shifts)
    const dailyEfficiency = buildEfficiency(shifts)
    const dailyAfterFuelPerKm = dailyEfficiency.after_fuel_per_km
    const dailyIncomePerHour = dailyEfficiency.income_per_hour
    const dailyIncomeAfterFuel = shifts.length === 0
      ? 0
      : totals.income_after_fuel
    return {
      date,
      total_income: totals.total_income,
      total_income_known_subset: totals.total_income_known_subset,
      fare: totals.fare,
      bonus: totals.bonus,
      tip: totals.tip,
      fuel_cost: totals.fuel_cost,
      fuel_cost_known_subset: totals.fuel_cost_known_subset,
      income_after_fuel: dailyIncomeAfterFuel,
      income_after_fuel_known_subset: totals.income_after_fuel_known_subset,
      distance_km: totals.distance_km,
      income_after_fuel_per_km: dailyAfterFuelPerKm.value,
      income_after_fuel_per_km_coverage: dailyAfterFuelPerKm.coverage,
      income_per_hour: dailyIncomePerHour.value,
      income_per_hour_total_after_fuel: dailyIncomePerHour.total_after_fuel,
      income_per_hour_total_hours: dailyIncomePerHour.total_hours,
      income_per_hour_coverage: dailyIncomePerHour.coverage,
      completed_shifts: totals.completed_shifts,
      order_count: totals.total_orders,
      data_quality: {
        income: { coverage: totals.income_coverage },
        fuel: { coverage: totals.fuel_coverage },
        distance: { coverage: totals.distance_coverage },
      },
    }
  })
}

function compareMetric(current, previous) {
  return {
    current,
    previous,
    change_percent: current === null || previous === null || previous === 0
      ? null
      : round(((current - previous) / Math.abs(previous)) * 100),
  }
}

function buildSummaryBlock(rows) {
  const totals = aggregateRows(rows)
  return {
    total_income: totals.total_income,
    total_income_known_subset: totals.total_income_known_subset,
    fare: totals.fare,
    bonus: totals.bonus,
    tip: totals.tip,
    fuel_cost: totals.fuel_cost,
    fuel_cost_known_subset: totals.fuel_cost_known_subset,
    income_after_fuel: totals.income_after_fuel,
    income_after_fuel_known_subset: totals.income_after_fuel_known_subset,
    distance_km: totals.distance_km,
    distance_known_subset: totals.distance_known_subset,
    completed_shifts: totals.completed_shifts,
    total_orders: totals.total_orders,
    income_coverage: totals.income_coverage,
    fuel_coverage: totals.fuel_coverage,
    distance_coverage: totals.distance_coverage,
  }
}

function buildCurrentShift(shift) {
  if (!shift) {
    return {
      active: false,
      started_at: null,
      start_km: null,
      current_km: null,
      distance_km: null,
      total_income: null,
      fuel_cost: null,
      income_after_fuel: null,
      status: 'idle',
      data_quality: { missing: [] },
    }
  }

  const hasRecordedOrders = getOrderCount(shift) > 0
  const income = hasRecordedOrders ? getIncome(shift) : null
  const missing = ['current_km', 'distance_km', 'fuel_cost', 'income_after_fuel']
  if (!hasRecordedOrders) missing.push('income')

  return {
    active: true,
    started_at: shift.started_at,
    start_km: numberOrNull(shift.start_km),
    current_km: null,
    distance_km: null,
    total_income: income,
    fuel_cost: null,
    income_after_fuel: null,
    status: 'running',
    data_quality: {
      missing,
      income_status: hasRecordedOrders ? 'recorded_unverified' : 'unknown',
    },
  }
}

export async function handleDashboardSummary(env, user, period) {
  let ranges
  try {
    ranges = getDashboardRanges(period)
  } catch {
    return fail('Khoảng thời gian không hợp lệ.')
  }

  const [currentRows, previousRows, todayRows, currentShift] = await Promise.all([
    getCompletedShifts(env, user.id, ranges.current),
    getCompletedShifts(env, user.id, ranges.previous),
    getCompletedShifts(env, user.id, ranges.today),
    getCurrentShift(env, user.id),
  ])
  const current = aggregateRows(currentRows)
  const previous = aggregateRows(previousRows)
  const today = buildSummaryBlock(todayRows)

  return json({
    success: true,
    period,
    timezone: ranges.timezone,
    generated_at: ranges.generatedAt,
    range: {
      from: ranges.current.from,
      to: ranges.current.to,
      start_date: ranges.current.startDate,
      end_date: ranges.current.endDate,
    },
    today: {
      total_income: today.total_income,
      total_income_known_subset: today.total_income_known_subset,
      fuel_cost: today.fuel_cost,
      income_after_fuel: today.income_after_fuel,
      income_after_fuel_known_subset: today.income_after_fuel_known_subset,
      completed_shifts: today.completed_shifts,
      distance_km: today.distance_km,
      distance_known_subset: today.distance_known_subset,
      order_count: today.total_orders,
      data_quality: {
        income: { coverage: today.income_coverage },
        fuel: { coverage: today.fuel_coverage },
        distance: { coverage: today.distance_coverage },
      },
    },
    current_shift: buildCurrentShift(currentShift),
    period_summary: {
      total_income: current.total_income,
      total_income_known_subset: current.total_income_known_subset,
      fare: current.fare,
      bonus: current.bonus,
      tip: current.tip,
      fuel_cost: current.fuel_cost,
      fuel_cost_known_subset: current.fuel_cost_known_subset,
      income_after_fuel: current.income_after_fuel,
      income_after_fuel_known_subset: current.income_after_fuel_known_subset,
      distance_km: current.distance_km,
      distance_known_subset: current.distance_known_subset,
      completed_shifts: current.completed_shifts,
      total_orders: current.total_orders,
      average_income_per_day: current.total_income === null
        ? null
        : round(current.total_income / ranges.daily.length),
      average_fuel_cost_per_day: current.fuel_cost === null
        ? null
        : round(current.fuel_cost / ranges.daily.length),
      data_quality: {
        income: { coverage: current.income_coverage },
        fuel: { coverage: current.fuel_coverage },
        distance: { coverage: current.distance_coverage },
        fuel_consumed: { coverage: current.fuel_consumed_coverage },
      },
    },
    comparison: {
      previous_period: {
        from: ranges.previous.from,
        to: ranges.previous.to,
        start_date: ranges.previous.startDate,
        end_date: ranges.previous.endDate,
      },
      total_income: {
        ...compareMetric(current.total_income, previous.total_income),
        current_coverage: current.income_coverage,
        previous_coverage: previous.income_coverage,
      },
      fuel_cost: {
        ...compareMetric(current.fuel_cost, previous.fuel_cost),
        current_coverage: current.fuel_coverage,
        previous_coverage: previous.fuel_coverage,
      },
      income_after_fuel: {
        ...compareMetric(current.income_after_fuel, previous.income_after_fuel),
        current_income_coverage: current.income_coverage,
        previous_income_coverage: previous.income_coverage,
        current_fuel_coverage: current.fuel_coverage,
        previous_fuel_coverage: previous.fuel_coverage,
      },
    },
    daily: summarizeDaily(currentRows, ranges.daily),
    income_breakdown: {
      fare: current.fare,
      bonus: current.bonus,
      tip: current.tip,
      total_income: current.total_income,
      known_subset: {
        fare: current.fare_known_subset,
        bonus: current.bonus_known_subset,
        tip: current.tip_known_subset,
        total_income: current.total_income_known_subset,
      },
      data_quality: {
        status: current.income_coverage.missing_shifts > 0
          ? 'partial'
          : current.completed_shifts === 0 ? 'empty' : 'recorded_unverified',
        completeness_verifiable: false,
        coverage: current.income_coverage,
      },
    },
    efficiency: buildEfficiency(currentRows),
    data_quality: {
      total_completed_shifts: current.completed_shifts,
      income: {
        coverage: current.income_coverage,
        completeness_verifiable: false,
        status: current.income_coverage.missing_shifts > 0
          ? 'partial'
          : current.completed_shifts === 0 ? 'empty' : 'recorded_unverified',
      },
      fuel: { coverage: current.fuel_coverage },
      distance: { coverage: current.distance_coverage },
      fuel_consumed: { coverage: current.fuel_consumed_coverage },
      warnings: current.warnings,
      income_completeness_verifiable: false,
    },
    insights: [],
  })
}

function weekdayExpression(timestampExpression) {
  return `((CAST(strftime('%w', datetime(${timestampExpression}, '+7 hours')) AS INTEGER) + 6) % 7) + 1`
}

async function demandQuery(env, sql, range) {
  const result = await env.DB.prepare(sql).bind(range.startUtc, range.endUtc).all()
  resultRows(result)
  return result
}

export async function handleDashboardDemand(env, period) {
  let ranges
  try {
    ranges = getDashboardRanges(period)
  } catch {
    return fail('Khoảng thời gian không hợp lệ.')
  }

  const weekday = weekdayExpression('created_at')
  const [summary, dailyRows, hourlyRows, weekdayRows, matrixRows, cellRows] = await Promise.all([
    env.DB.prepare(`
      SELECT COUNT(*) AS total_reports,
        COUNT(DISTINCT user_id) AS unique_drivers
      FROM order_location_reports
      WHERE created_at >= ? AND created_at < ?
    `).bind(ranges.current.startUtc, ranges.current.endUtc).first(),
    demandQuery(env, `
      SELECT strftime('%Y-%m-%d', datetime(created_at, '+7 hours')) AS date,
        COUNT(*) AS reports
      FROM order_location_reports
      WHERE created_at >= ? AND created_at < ?
      GROUP BY date
    `, ranges.current),
    demandQuery(env, `
      SELECT CAST(strftime('%H', datetime(created_at, '+7 hours')) AS INTEGER) AS hour,
        COUNT(*) AS reports
      FROM order_location_reports
      WHERE created_at >= ? AND created_at < ?
      GROUP BY hour
    `, ranges.current),
    demandQuery(env, `
      SELECT ${weekday} AS weekday, COUNT(*) AS reports
      FROM order_location_reports
      WHERE created_at >= ? AND created_at < ?
      GROUP BY weekday
    `, ranges.current),
    demandQuery(env, `
      SELECT ${weekday} AS weekday,
        CAST(strftime('%H', datetime(created_at, '+7 hours')) AS INTEGER) AS hour,
        COUNT(*) AS reports
      FROM order_location_reports
      WHERE created_at >= ? AND created_at < ?
      GROUP BY weekday, hour
    `, ranges.current),
    env.DB.prepare(`
      SELECT COUNT(*) AS total_cells
      FROM (
        SELECT cell_lat, cell_lng
        FROM order_location_reports
        WHERE created_at >= ? AND created_at < ?
        GROUP BY cell_lat, cell_lng
      )
    `).bind(ranges.current.startUtc, ranges.current.endUtc).first(),
  ])

  if (!summary || !cellRows) throw new Error('D1 did not return aggregate counts.')
  const reportCount = aggregateCount(summary.total_reports)
  const uniqueDrivers = aggregateCount(summary.unique_drivers)
  const totalCells = aggregateCount(cellRows.total_cells)
  const dailyMap = new Map(resultRows(dailyRows).map((row) => [
    row.date,
    aggregateCount(row.reports),
  ]))
  const hourlyMap = new Map(resultRows(hourlyRows).map((row) => [
    aggregateCount(row.hour),
    aggregateCount(row.reports),
  ]))
  const weekdayMap = new Map(resultRows(weekdayRows).map((row) => [
    aggregateCount(row.weekday),
    aggregateCount(row.reports),
  ]))
  const matrixMap = new Map(resultRows(matrixRows).map((row) => [
    `${aggregateCount(row.weekday)}-${aggregateCount(row.hour)}`,
    aggregateCount(row.reports),
  ]))

  return json({
    success: true,
    period,
    timezone: ranges.timezone,
    generated_at: ranges.generatedAt,
    range: {
      from: ranges.current.from,
      to: ranges.current.to,
      start_date: ranges.current.startDate,
      end_date: ranges.current.endDate,
    },
    summary: {
      total_reports: reportCount,
      avg_reports_per_day: round(reportCount / ranges.daily.length, 2),
      unique_drivers: uniqueDrivers,
      total_cells: totalCells,
    },
    daily: ranges.daily.map((date) => ({
      date,
      reports: dailyMap.get(date) || 0,
    })),
    hourly: Array.from({ length: 24 }, (_, hour) => ({
      hour,
      reports: hourlyMap.get(hour) || 0,
    })),
    weekday: Array.from({ length: 7 }, (_, index) => ({
      weekday: index + 1,
      reports: weekdayMap.get(index + 1) || 0,
    })),
    weekday_hour: Array.from({ length: 7 }, (_, index) =>
      Array.from({ length: 24 }, (_, hour) => ({
        weekday: index + 1,
        hour,
        reports: matrixMap.get(`${index + 1}-${hour}`) || 0,
      }))
    ).flat(),
    data_quality: {
      status: reportCount === 0 ? 'empty' : 'recorded',
      meaning: 'Lượt ghi nhận vị trí, không phải số đơn thực tế.',
    },
    insights: [],
  })
}
