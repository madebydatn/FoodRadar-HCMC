import assert from 'node:assert/strict'
import test from 'node:test'
import {
  aggregateRows,
  buildEfficiency,
  handleDashboardSummary,
  summarizeDaily,
} from '../src/dashboard.js'

function shift({
  status = 'completed',
  order_count = 0,
  fare = null,
  bonus = null,
  tip = null,
  fuel_cost = 0,
  distance_km = 10,
  fuel_consumed = 1,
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
    local_date,
  }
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
  const preparedStatements = []
  const env = {
    DB: {
      prepare: (statement) => {
        preparedStatements.push(statement)
        return {
          bind: () => ({
            all: async () => ({ results: completedRows }),
            first: async () => activeShift,
          }),
        }
      },
    },
  }

  const response = await handleDashboardSummary(env, { id: 'driver' }, 'today')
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
  assert.ok(preparedStatements.some((statement) =>
    /SELECT\s+id,\s*status,\s*start_km,\s*end_km,\s*distance_km,\s*started_at,\s*ended_at/i.test(statement)
  ))
})
