import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import {
  aggregateRows,
  buildEfficiency,
  handleDashboardSummary,
  summarizeDaily,
} from '../src/dashboard.js'
import { getDashboardRanges } from '../src/dashboardTime.js'

function shift({
  status = 'completed',
  order_count = 0,
  fare = null,
  bonus = null,
  tip = null,
  fuel_cost = 0,
  distance_km = 10,
  fuel_consumed = 1,
  started_at = null,
  ended_at = null,
  local_date = '2026-12-03',
} = {}) {
  return {
    status,
    order_count,
    fare,
    bonus,
    tip,
    fuel_cost,
    distance_km,
    fuel_consumed,
    started_at,
    ended_at,
    local_date,
  }
}

function summaryEnv({
  currentRows = [],
  previousRows = currentRows,
  todayRows = currentRows,
  currentShift = null,
} = {}) {
  const completedRowsByQuery = [currentRows, previousRows, todayRows]
  let queryIndex = 0

  return {
    DB: {
      prepare: () => {
        const index = queryIndex++
        return {
          bind: () => ({
            all: async () => ({ results: completedRowsByQuery[index] || [] }),
            first: async () => currentShift,
          }),
        }
      },
    },
  }
}

function createSqliteDashboardEnv(beforeCompletedQuery) {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE shifts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      start_km REAL NOT NULL,
      end_km REAL,
      distance_km REAL,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      status TEXT NOT NULL,
      fuel_cost REAL,
      fuel_consumed REAL
    );
    CREATE TABLE shift_orders (
      id TEXT PRIMARY KEY,
      shift_id TEXT NOT NULL,
      fare INTEGER NOT NULL,
      bonus INTEGER NOT NULL,
      tip INTEGER NOT NULL,
      total_income INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `)

  let completedQueryIndex = 0
  const env = {
    DB: {
      prepare: (sql) => ({
        bind: (...values) => ({
          all: async () => {
            if (sql.includes('WITH eligible_shifts')) {
              beforeCompletedQuery?.(db, values, completedQueryIndex)
              completedQueryIndex += 1
            }
            return { results: db.prepare(sql).all(...values) }
          },
          first: async () => db.prepare(sql).get(...values) || null,
        }),
      }),
    },
  }

  return { db, env }
}

function insertShift(db, {
  id,
  userId = 'driver',
  status = 'completed',
  startedAt = '2026-12-03T00:00:00.000Z',
  endedAt = null,
  startKm = 100,
  endKm = 110,
  distanceKm = 10,
  fuelCost = 0,
  fuelConsumed = 1,
}) {
  db.prepare(`
    INSERT INTO shifts (
      id, user_id, start_km, end_km, distance_km, started_at,
      ended_at, status, fuel_cost, fuel_consumed
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    userId,
    startKm,
    endKm,
    distanceKm,
    startedAt,
    endedAt,
    status,
    fuelCost,
    fuelConsumed,
  )
}

function insertOrder(db, {
  id,
  shiftId,
  fare,
  bonus = 0,
  tip = 0,
}) {
  db.prepare(`
    INSERT INTO shift_orders (id, shift_id, fare, bonus, tip, total_income, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, shiftId, fare, bonus, tip, fare + bonus + tip, '2026-12-03T00:00:00.000Z')
}

async function getTodaySummary(env) {
  const response = await handleDashboardSummary(env, { id: 'driver' }, 'today')
  return response.json()
}

test('completed shift with orders keeps fare, bonus and tip totals', () => {
  const totals = aggregateRows([
    shift({ order_count: 5, fare: 450000, bonus: 25000, tip: 25000 }),
  ])

  assert.equal(totals.total_income, 500000)
  assert.equal(totals.income_coverage.valid_shifts, 1)
  assert.equal(totals.income_coverage.missing_shifts, 0)
})

test('completed shift without orders is valid zero income', () => {
  const totals = aggregateRows([shift()])

  assert.equal(totals.total_income, 0)
  assert.equal(totals.total_income_known_subset, 0)
  assert.equal(totals.income_coverage.valid_shifts, 1)
  assert.equal(totals.income_coverage.missing_shifts, 0)
  assert.equal(totals.income_after_fuel, 0)
})

test('missing income data is tracked without showing an income warning', () => {
  const missingIncome = aggregateRows([
    shift({ status: 'active', fuel_cost: 0 }),
  ])
  const complete = aggregateRows([shift()])

  assert.equal(missingIncome.income_coverage.missing_shifts, 1)
  assert.deepEqual(missingIncome.warnings, [])
  assert.deepEqual(complete.warnings, [])
})

test('fuel warning appears only when a fuel snapshot is missing', () => {
  const missingFuel = aggregateRows([shift({ fuel_cost: null })])
  const complete = aggregateRows([shift()])

  assert.equal(missingFuel.fuel_cost, null)
  assert.equal(missingFuel.fuel_cost_known_subset, null)
  assert.deepEqual(missingFuel.warnings, [
    'Một số ca chưa có dữ liệu chi phí nhiên liệu nên chưa thể tổng hợp đầy đủ chi phí.',
  ])
  assert.deepEqual(complete.warnings, [])
})

test('partial fuel and distance totals stay unknown while known subsets remain available', () => {
  const totals = aggregateRows([
    shift({ fuel_cost: 100000, distance_km: 10 }),
    shift({ fuel_cost: null, distance_km: null }),
  ])

  assert.equal(totals.fuel_cost, null)
  assert.equal(totals.fuel_cost_known_subset, 100000)
  assert.equal(totals.fuel_coverage.valid_shifts, 1)
  assert.equal(totals.fuel_coverage.missing_shifts, 1)
  assert.equal(totals.distance_km, null)
  assert.equal(totals.distance_known_subset, 10)
  assert.equal(totals.distance_coverage.valid_shifts, 1)
  assert.equal(totals.distance_coverage.missing_shifts, 1)
  assert.equal(totals.income_after_fuel, null)
})

test('an empty period has zero totals, including net income', () => {
  const totals = aggregateRows([])
  const daily = summarizeDaily([], ['2026-12-03'])[0]

  assert.equal(totals.total_income, 0)
  assert.equal(totals.fuel_cost, 0)
  assert.equal(totals.distance_km, 0)
  assert.equal(totals.income_after_fuel, 0)
  assert.equal(totals.income_after_fuel_known_subset, 0)
  assert.equal(daily.total_income, 0)
  assert.equal(daily.fuel_cost, 0)
  assert.equal(daily.income_after_fuel, 0)
})

test('active shift without orders remains missing income', () => {
  const totals = aggregateRows([
    shift({ status: 'active', fuel_cost: null, distance_km: null, fuel_consumed: null }),
  ])

  assert.equal(totals.total_income, null)
  assert.equal(totals.total_income_known_subset, null)
  assert.equal(totals.income_coverage.valid_shifts, 0)
  assert.equal(totals.income_coverage.missing_shifts, 1)
  assert.equal(totals.income_after_fuel, null)
})

test('active shift with orders uses the recorded order total', () => {
  const totals = aggregateRows([
    shift({
      status: 'active',
      order_count: 1,
      fare: 40000,
      bonus: 5000,
      tip: 3000,
    }),
  ])

  assert.equal(totals.total_income, 48000)
  assert.equal(totals.income_coverage.missing_shifts, 0)
})

test('completed zero-order shifts count toward complete totals and net income', () => {
  const totals = aggregateRows([
    shift({ order_count: 2, fare: 500000, fuel_cost: 100000 }),
    shift({ fuel_cost: 50000 }),
  ])

  assert.equal(totals.total_income, 500000)
  assert.equal(totals.income_coverage.valid_shifts, 2)
  assert.equal(totals.income_coverage.missing_shifts, 0)
  assert.equal(totals.fuel_cost, 150000)
  assert.equal(totals.income_after_fuel, 350000)
})

test('active zero-order shifts make mixed known income incomplete', () => {
  const totals = aggregateRows([
    shift({ order_count: 1, fare: 500000, fuel_cost: 100000 }),
    shift({ status: 'active', fuel_cost: null, distance_km: null, fuel_consumed: null }),
  ])

  assert.equal(totals.total_income, null)
  assert.equal(totals.total_income_known_subset, 500000)
  assert.equal(totals.income_coverage.valid_shifts, 1)
  assert.equal(totals.income_coverage.eligible_shifts, 2)
  assert.equal(totals.income_coverage.missing_shifts, 1)
  assert.equal(totals.income_after_fuel, null)
})

test('two completed shifts aggregate zero income and per-kilometre coverage', () => {
  const rows = [
    shift({ order_count: 1, fare: 500000, fuel_cost: 100000, distance_km: 100 }),
    shift({ fuel_cost: 50000, distance_km: 50 }),
  ]
  const totals = aggregateRows(rows)
  const efficiency = buildEfficiency(rows)

  assert.equal(totals.total_income, 500000)
  assert.equal(totals.completed_shifts, 2)
  assert.equal(totals.income_after_fuel, 350000)
  assert.equal(efficiency.income_per_km.value, 3333.33)
  assert.equal(efficiency.income_per_km.coverage.valid_shifts, 2)
  assert.equal(efficiency.after_fuel_per_km.coverage.missing_shifts, 0)
})

test('per-kilometre and fuel economy metrics exclude zero denominators from coverage', () => {
  const efficiency = buildEfficiency([
    shift({
      order_count: 1,
      fare: 500000,
      fuel_cost: 100000,
      distance_km: 0,
      fuel_consumed: 0,
    }),
  ])

  assert.equal(efficiency.income_per_km.value, null)
  assert.equal(efficiency.income_per_km.coverage.valid_shifts, 0)
  assert.equal(efficiency.income_per_km.coverage.missing_shifts, 1)
  assert.equal(efficiency.fuel_cost_per_km.value, null)
  assert.equal(efficiency.after_fuel_per_km.value, null)
  assert.equal(efficiency.fuel_economy.value, null)
  assert.equal(efficiency.fuel_economy.coverage.valid_shifts, 0)
})

test('daily net income requires complete income and fuel coverage', () => {
  const rows = [
    shift({ order_count: 1, fare: 500000, fuel_cost: 100000 }),
    shift({ status: 'active', fuel_cost: 50000 }),
  ]
  const daily = summarizeDaily(rows, ['2026-12-03'])[0]

  assert.equal(daily.total_income, null)
  assert.equal(daily.total_income_known_subset, 500000)
  assert.equal(daily.income_after_fuel, null)
  assert.equal(daily.data_quality.income.coverage.missing_shifts, 1)
})

test('daily net income includes a completed zero-order shift when fuel is complete', () => {
  const rows = [
    shift({ order_count: 1, fare: 500000, fuel_cost: 100000 }),
    shift({ fuel_cost: 50000 }),
  ]
  const daily = summarizeDaily(rows, ['2026-12-03'])[0]

  assert.equal(daily.total_income, 500000)
  assert.equal(daily.fuel_cost, 150000)
  assert.equal(daily.income_after_fuel, 350000)
})

test('daily summaries keep historical and multi-day shift totals separate', () => {
  const rows = [
    shift({ fuel_cost: 25000, local_date: '2026-12-01' }),
    shift({
      order_count: 1,
      fare: 80000,
      fuel_cost: 20000,
      local_date: '2026-12-02',
    }),
  ]
  const daily = summarizeDaily(rows, [
    '2026-12-01',
    '2026-12-02',
    '2026-12-03',
  ])

  assert.deepEqual(
    daily.map(({ total_income, income_after_fuel }) => [total_income, income_after_fuel]),
    [[0, -25000], [80000, 60000], [0, 0]],
  )
})

test('dashboard summary keeps active shifts separate from completed-period statistics', async () => {
  const today = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const completedRows = [
    shift({
      order_count: 1,
      fare: 500000,
      fuel_cost: 100000,
      local_date: today,
    }),
    shift({ fuel_cost: 50000, local_date: today }),
  ]
  const activeShift = {
    id: 'active-shift',
    status: 'active',
    order_count: 0,
    fare: null,
    bonus: null,
    tip: null,
    start_km: 100,
    started_at: new Date().toISOString(),
  }
  const response = await handleDashboardSummary(
    summaryEnv({
      currentRows: completedRows,
      previousRows: completedRows,
      todayRows: completedRows,
      currentShift: activeShift,
    }),
    { id: 'driver' },
    'today',
  )
  const summary = await response.json()

  assert.equal(summary.period_summary.total_income, 500000)
  assert.equal(summary.period_summary.total_income_known_subset, 500000)
  assert.deepEqual(summary.period_summary.data_quality.income.coverage, {
    valid_shifts: 2,
    eligible_shifts: 2,
    missing_shifts: 0,
    coverage_percent: 100,
  })
  assert.equal(summary.period_summary.completed_shifts, 2)
  assert.equal(summary.period_summary.fuel_cost, 150000)
  assert.equal(summary.period_summary.income_after_fuel, 350000)
  assert.equal(summary.daily[0].total_income, 500000)
  assert.equal(summary.daily[0].income_after_fuel, 350000)
  assert.equal(summary.current_shift.active, true)
  assert.equal(summary.current_shift.total_income, null)
  assert.deepEqual(summary.comparison.total_income.current_coverage, summary.period_summary.data_quality.income.coverage)
  assert.deepEqual(summary.comparison.total_income.previous_coverage, summary.period_summary.data_quality.income.coverage)
  assert.deepEqual(summary.comparison.fuel_cost.current_coverage, summary.period_summary.data_quality.fuel.coverage)
  assert.deepEqual(summary.comparison.fuel_cost.previous_coverage, summary.period_summary.data_quality.fuel.coverage)
  assert.deepEqual(summary.comparison.income_after_fuel.current_income_coverage, summary.period_summary.data_quality.income.coverage)
  assert.deepEqual(summary.comparison.income_after_fuel.previous_income_coverage, summary.period_summary.data_quality.income.coverage)
  assert.deepEqual(summary.comparison.income_after_fuel.current_fuel_coverage, summary.period_summary.data_quality.fuel.coverage)
  assert.deepEqual(summary.comparison.income_after_fuel.previous_fuel_coverage, summary.period_summary.data_quality.fuel.coverage)
  assert.match(summary.comparison.previous_period.start_date, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(summary.comparison.previous_period.start_date, summary.comparison.previous_period.end_date)
  assert.deepEqual(JSON.parse(JSON.stringify(summary.comparison)), summary.comparison)
})

test('empty comparison periods keep zero values and serialize zero-denominator coverage', async () => {
  const response = await handleDashboardSummary(summaryEnv(), { id: 'driver' }, 'today')
  const summary = await response.json()

  assert.equal(summary.comparison.total_income.current, 0)
  assert.equal(summary.comparison.total_income.previous, 0)
  assert.equal(summary.comparison.total_income.change_percent, null)
  assert.deepEqual(summary.comparison.total_income.current_coverage, {
    valid_shifts: 0,
    eligible_shifts: 0,
    missing_shifts: 0,
    coverage_percent: null,
  })
  assert.equal(summary.comparison.income_after_fuel.current, 0)
  assert.equal(summary.comparison.income_after_fuel.previous, 0)
  assert.deepEqual(
    summary.comparison.income_after_fuel.current_fuel_coverage,
    summary.comparison.total_income.current_coverage,
  )
})

test('negative net income comparison retains the existing percentage formula', async () => {
  const currentRows = [shift({ order_count: 1, fare: 70, fuel_cost: 100 })]
  const previousRows = [shift({ order_count: 1, fare: 60, fuel_cost: 100 })]
  const response = await handleDashboardSummary(
    summaryEnv({ currentRows, previousRows, todayRows: currentRows }),
    { id: 'driver' },
    'today',
  )
  const summary = await response.json()

  assert.equal(summary.comparison.income_after_fuel.current, -30)
  assert.equal(summary.comparison.income_after_fuel.previous, -40)
  assert.equal(summary.comparison.income_after_fuel.change_percent, 25)
})

test('SQLite-backed Dashboard query counts only completed shifts within the half-open period', async (t) => {
  const ranges = getDashboardRanges('today')
  const { db, env } = createSqliteDashboardEnv((database, values, queryIndex) => {
    if (queryIndex === 0) {
      insertShift(database, {
        id: 'at-period-end',
        endedAt: values[2],
      })
    }
  })
  t.after(() => db.close())

  insertShift(db, { id: 'at-period-start', endedAt: ranges.current.startUtc })
  insertShift(db, {
    id: 'outside-period',
    endedAt: new Date(Date.parse(ranges.current.startUtc) - 1).toISOString(),
  })
  insertShift(db, {
    id: 'active-shift',
    status: 'active',
    startedAt: ranges.current.startUtc,
    endedAt: null,
    endKm: null,
    distanceKm: null,
    fuelCost: null,
    fuelConsumed: null,
  })

  const summary = await getTodaySummary(env)

  assert.equal(summary.period_summary.completed_shifts, 1)
  assert.equal(summary.period_summary.total_orders, 0)
})

test('SQLite-backed completed zero-order shift has zero income and complete income coverage', async (t) => {
  const ranges = getDashboardRanges('today')
  const { db, env } = createSqliteDashboardEnv()
  t.after(() => db.close())
  insertShift(db, {
    id: 'completed-without-orders',
    endedAt: new Date(Date.parse(ranges.current.startUtc) + 1).toISOString(),
    fuelCost: 0,
  })

  const summary = await getTodaySummary(env)

  assert.equal(summary.period_summary.completed_shifts, 1)
  assert.equal(summary.period_summary.total_orders, 0)
  assert.equal(summary.period_summary.total_income, 0)
  assert.deepEqual(summary.period_summary.data_quality.income.coverage, {
    valid_shifts: 1,
    eligible_shifts: 1,
    missing_shifts: 0,
    coverage_percent: 100,
  })
})

test('SQLite-backed multi-shift summary preserves order totals and incomplete fuel coverage', async (t) => {
  const ranges = getDashboardRanges('today')
  const { db, env } = createSqliteDashboardEnv()
  t.after(() => db.close())
  const endedAt = new Date(Date.parse(ranges.current.startUtc) + 1).toISOString()

  insertShift(db, { id: 'ordered-with-fuel', endedAt, fuelCost: 10000 })
  insertShift(db, { id: 'zero-orders-with-fuel', endedAt, fuelCost: 5000 })
  insertShift(db, { id: 'ordered-without-fuel', endedAt, fuelCost: null })
  insertOrder(db, { id: 'order-1', shiftId: 'ordered-with-fuel', fare: 25000, bonus: 2000, tip: 3000 })
  insertOrder(db, { id: 'order-2', shiftId: 'ordered-with-fuel', fare: 5000, bonus: 1000, tip: 1000 })
  insertOrder(db, { id: 'order-3', shiftId: 'ordered-without-fuel', fare: 5000 })

  const summary = await getTodaySummary(env)

  assert.equal(summary.period_summary.completed_shifts, 3)
  assert.equal(summary.period_summary.total_orders, 3)
  assert.equal(summary.period_summary.total_income, 42000)
  assert.equal(summary.period_summary.fuel_cost, null)
  assert.equal(summary.period_summary.fuel_cost_known_subset, 15000)
  assert.deepEqual(summary.period_summary.data_quality.income.coverage, {
    valid_shifts: 3,
    eligible_shifts: 3,
    missing_shifts: 0,
    coverage_percent: 100,
  })
  assert.deepEqual(summary.period_summary.data_quality.fuel.coverage, {
    valid_shifts: 2,
    eligible_shifts: 3,
    missing_shifts: 1,
    coverage_percent: 66.67,
  })
  assert.equal(summary.period_summary.income_after_fuel, null)
})

test('income_per_hour uses total net income after fuel divided by total working hours rather than averaging shift rates', () => {
  const single = buildEfficiency([
    shift({
      order_count: 1,
      fare: 200000,
      fuel_cost: 20000,
      started_at: '2026-12-03T01:00:00.000Z',
      ended_at: '2026-12-03T03:00:00.000Z',
    }),
  ])
  assert.equal(single.income_per_hour.value, 90000)
  assert.equal(single.income_per_hour.total_after_fuel, 180000)
  assert.equal(single.income_per_hour.total_hours, 2)

  const rows = [
    shift({
      order_count: 1,
      fare: 115000,
      fuel_cost: 15000,
      started_at: '2026-12-03T01:00:00.000Z',
      ended_at: '2026-12-03T02:00:00.000Z',
      local_date: '2026-12-03',
    }),
    shift({
      order_count: 1,
      fare: 340000,
      fuel_cost: 40000,
      started_at: '2026-12-03T03:00:00.000Z',
      ended_at: '2026-12-03T07:00:00.000Z',
      local_date: '2026-12-03',
    }),
  ]

  // Shift 1: (115k - 15k) / 1h = 100k/h; Shift 2: (340k - 40k) / 4h = 75k/h.
  // Mean of shift rates would be 87,500; true total/total = 400k / 5h = 80,000.
  const efficiency = buildEfficiency(rows)
  assert.equal(efficiency.income_per_hour.value, 80000)
  assert.equal(efficiency.income_per_hour.total_after_fuel, 400000)
  assert.equal(efficiency.income_per_hour.total_hours, 5)
  assert.equal(efficiency.income_per_hour.unit, 'VND/giờ')
  assert.deepEqual(efficiency.income_per_hour.coverage, {
    valid_shifts: 2,
    eligible_shifts: 2,
    missing_shifts: 0,
    coverage_percent: 100,
  })
})

test('income_per_hour excludes shifts with missing fuel, missing timestamps, zero/invalid duration, or active status and preserves negative net', () => {
  const rows = [
    shift({
      order_count: 1,
      fare: 200000,
      fuel_cost: 20000,
      started_at: '2026-12-03T01:00:00.000Z',
      ended_at: '2026-12-03T03:00:00.000Z',
    }),
    shift({
      order_count: 1,
      fare: 50000,
      fuel_cost: null,
      started_at: '2026-12-03T03:00:00.000Z',
      ended_at: '2026-12-03T04:00:00.000Z',
    }),
    shift({
      order_count: 1,
      fare: 50000,
      fuel_cost: 0,
      started_at: null,
      ended_at: '2026-12-03T04:00:00.000Z',
    }),
    shift({
      order_count: 1,
      fare: 50000,
      fuel_cost: 0,
      started_at: '2026-12-03T04:00:00.000Z',
      ended_at: '2026-12-03T04:00:00.000Z',
    }),
    shift({
      order_count: 1,
      fare: 50000,
      fuel_cost: 0,
      started_at: '2026-12-03T05:00:00.000Z',
      ended_at: '2026-12-03T04:00:00.000Z',
    }),
    shift({
      status: 'active',
      order_count: 1,
      fare: 50000,
      fuel_cost: 0,
      started_at: '2026-12-03T06:00:00.000Z',
      ended_at: '2026-12-03T07:00:00.000Z',
    }),
  ]

  const efficiency = buildEfficiency(rows)
  assert.equal(efficiency.income_per_hour.value, 90000)
  assert.equal(efficiency.income_per_hour.total_after_fuel, 180000)
  assert.equal(efficiency.income_per_hour.total_hours, 2)
  assert.deepEqual(efficiency.income_per_hour.coverage, {
    valid_shifts: 1,
    eligible_shifts: 6,
    missing_shifts: 5,
    coverage_percent: 16.67,
  })

  const negative = buildEfficiency([
    shift({
      order_count: 1,
      fare: 10000,
      fuel_cost: 40000,
      started_at: '2026-12-03T01:00:00.000Z',
      ended_at: '2026-12-03T03:00:00.000Z',
    }),
  ])
  assert.equal(negative.income_per_hour.value, -15000)
  assert.equal(negative.income_per_hour.total_after_fuel, -30000)
  assert.equal(negative.income_per_hour.total_hours, 2)
})

test('summarizeDaily computes daily net income_per_hour independently and keeps empty days distinct from missing data', () => {
  const rows = [
    shift({
      order_count: 1,
      fare: 130000,
      fuel_cost: 10000,
      started_at: '2026-12-01T01:00:00.000Z',
      ended_at: '2026-12-01T02:30:00.000Z',
      local_date: '2026-12-01',
    }),
    shift({
      order_count: 1,
      fare: 75000,
      fuel_cost: 15000,
      started_at: '2026-12-01T04:00:00.000Z',
      ended_at: '2026-12-01T05:30:00.000Z',
      local_date: '2026-12-01',
    }),
    shift({
      order_count: 1,
      fare: 50000,
      fuel_cost: null,
      started_at: '2026-12-02T01:00:00.000Z',
      ended_at: '2026-12-02T02:00:00.000Z',
      local_date: '2026-12-02',
    }),
  ]

  const daily = summarizeDaily(rows, ['2026-12-01', '2026-12-02', '2026-12-03'])

  assert.equal(daily[0].income_per_hour, 60000)
  assert.equal(daily[0].income_per_hour_total_after_fuel, 180000)
  assert.equal(daily[0].income_per_hour_total_hours, 3)
  assert.equal(daily[0].income_per_hour_coverage.valid_shifts, 2)
  assert.equal(daily[0].income_per_hour_coverage.eligible_shifts, 2)

  assert.equal(daily[1].income_per_hour, null)
  assert.equal(daily[1].income_per_hour_coverage.valid_shifts, 0)
  assert.equal(daily[1].income_per_hour_coverage.eligible_shifts, 1)

  assert.equal(daily[2].income_per_hour, null)
  assert.equal(daily[2].completed_shifts, 0)
  assert.equal(daily[2].income_per_hour_coverage.eligible_shifts, 0)
})

test('SQLite-backed handleDashboardSummary returns net income_per_hour across period filters in Vietnam time', async () => {
  for (const period of ['today', '7d', '30d', 'month']) {
    const { db, env } = createSqliteDashboardEnv()
    const ranges = getDashboardRanges(period)
    const startMs = Date.parse(ranges.current.startUtc) + 60_000
    const endMs = startMs + 2 * 3_600_000

    insertShift(db, {
      id: `shift-${period}`,
      startedAt: new Date(startMs).toISOString(),
      endedAt: new Date(endMs).toISOString(),
      fuelCost: 20000,
    })
    insertOrder(db, { id: `order-${period}`, shiftId: `shift-${period}`, fare: 150000, bonus: 10000 })

    const response = await handleDashboardSummary(env, { id: 'driver' }, period)
    const body = await response.json()

    assert.equal(body.success, true)
    assert.equal(body.efficiency.income_per_hour.value, 70000)
    assert.equal(body.efficiency.income_per_hour.total_after_fuel, 140000)
    assert.equal(body.efficiency.income_per_hour.total_hours, 2)
    assert.equal(body.daily.length, ranges.daily.length)
  }
})
