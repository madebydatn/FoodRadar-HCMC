import assert from 'node:assert/strict'
import test from 'node:test'
import { aggregateDailyByWeek, prepareDailyHourlyIncomeData, prepareIncomeChartData } from './incomeChartData.js'

function daily(date, values = {}, coverage = {}) {
  return {
    date,
    total_income: 0,
    fuel_cost: 0,
    income_after_fuel: 0,
    ...values,
    data_quality: {
      income: {
        coverage: {
          eligible_shifts: 0,
          missing_shifts: 0,
          ...coverage.income,
        },
      },
      fuel: {
        coverage: {
          eligible_shifts: 0,
          missing_shifts: 0,
          ...coverage.fuel,
        },
      },
    },
  }
}

test('aggregates Monday through Sunday into one calendar week and sums each currency series', () => {
  const days = Array.from({ length: 7 }, (_, index) => {
    const value = (index + 1) * 100
    return daily(`2026-11-${String(index + 9).padStart(2, '0')}`, {
      total_income: value,
      fuel_cost: value / 10,
      income_after_fuel: value * 0.9,
    })
  })

  const [week] = prepareIncomeChartData(days, '30d')

  assert.equal(week.date, '9/11–15/11')
  assert.equal(week.startDate, '2026-11-09')
  assert.equal(week.endDate, '2026-11-15')
  assert.equal(week.tooltipLabel, '9/11/2026–15/11/2026')
  assert.equal(week.total_income, 2800)
  assert.equal(week.fuel_cost, 280)
  assert.equal(week.income_after_fuel, 2520)
})

test('keeps partial first and last weeks separate and orders results by date', () => {
  const days = [
    daily('2026-11-20', { total_income: 5 }),
    daily('2026-11-10', { total_income: 1 }),
    daily('2026-11-17', { total_income: 3 }),
    daily('2026-11-15', { total_income: 2 }),
    daily('2026-11-19', { total_income: 4 }),
  ]

  const weeks = aggregateDailyByWeek(days)

  assert.deepEqual(
    weeks.map(({ date, startDate, endDate, total_income }) => ({
      date, startDate, endDate, total_income,
    })),
    [
      { date: '10/11–15/11', startDate: '2026-11-10', endDate: '2026-11-15', total_income: 3 },
      { date: '17/11–20/11', startDate: '2026-11-17', endDate: '2026-11-20', total_income: 12 },
    ],
  )
})

test('preserves zero totals for days with no shifts', () => {
  const [week] = prepareIncomeChartData(
    Array.from({ length: 7 }, (_, index) =>
      daily(`2026-11-${String(index + 9).padStart(2, '0')}`)
    ),
    '30d',
  )

  assert.equal(week.total_income, 0)
  assert.equal(week.fuel_cost, 0)
  assert.equal(week.income_after_fuel, 0)
  assert.equal(week.total_income_incomplete, false)
  assert.equal(week.fuel_cost_incomplete, false)
  assert.equal(week.income_after_fuel_incomplete, false)
})

test('groups month-to-date data without prior-month or future dates', () => {
  const days = Array.from({ length: 7 }, (_, index) =>
    daily(`2026-12-${String(index + 1).padStart(2, '0')}`, {
      total_income: index + 1,
      fuel_cost: (index + 1) * 10,
      income_after_fuel: (index + 1) * 9,
    })
  )

  const weeks = prepareIncomeChartData(days, 'month')

  assert.deepEqual(
    weeks.map(({ date, startDate, endDate, total_income, fuel_cost, income_after_fuel }) => ({
      date, startDate, endDate, total_income, fuel_cost, income_after_fuel,
    })),
    [
      {
        date: '1/12–6/12',
        startDate: '2026-12-01',
        endDate: '2026-12-06',
        total_income: 21,
        fuel_cost: 210,
        income_after_fuel: 189,
      },
      {
        date: '7/12–7/12',
        startDate: '2026-12-07',
        endDate: '2026-12-07',
        total_income: 7,
        fuel_cost: 70,
        income_after_fuel: 63,
      },
    ],
  )
  assert.equal(weeks.some((week) => week.startDate < '2026-12-01'), false)
  assert.equal(weeks.some((week) => week.endDate > '2026-12-07'), false)
})

test('marks only affected metrics incomplete and does not sum partial data as complete', () => {
  const incomeMissing = daily(
    '2026-11-09',
    { total_income: null, income_after_fuel: null },
    { income: { eligible_shifts: 1, missing_shifts: 1 } },
  )
  const fuelMissing = daily(
    '2026-11-10',
    { fuel_cost: null, income_after_fuel: null },
    {
      income: { eligible_shifts: 1 },
      fuel: { eligible_shifts: 1, missing_shifts: 1 },
    },
  )
  const netMissing = daily('2026-11-11', { income_after_fuel: null })
  const [week] = prepareIncomeChartData([incomeMissing, fuelMissing, netMissing], '30d')

  assert.equal(week.total_income, null)
  assert.equal(week.total_income_incomplete, true)
  assert.equal(week.fuel_cost, null)
  assert.equal(week.fuel_cost_incomplete, true)
  assert.equal(week.income_after_fuel, null)
  assert.equal(week.income_after_fuel_incomplete, true)
})

test('does not convert undefined or absent values to zero', () => {
  const undefinedValue = aggregateDailyByWeek([
    daily('2026-11-09', { total_income: undefined }),
  ])[0]
  const absentValueDay = daily('2026-11-09')
  delete absentValueDay.fuel_cost
  const absentValue = aggregateDailyByWeek([absentValueDay])[0]

  assert.equal(undefinedValue.total_income, null)
  assert.equal(undefinedValue.total_income_incomplete, true)
  assert.equal(absentValue.fuel_cost, null)
  assert.equal(absentValue.fuel_cost_incomplete, true)
})

test('keeps known series complete when another series is incomplete', () => {
  const [incomeIncomplete] = prepareIncomeChartData([
    daily(
      '2026-11-09',
      { total_income: null, fuel_cost: 25, income_after_fuel: null },
      { income: { eligible_shifts: 1, missing_shifts: 1 } },
    ),
  ], '30d')
  const [fuelIncomplete] = prepareIncomeChartData([
    daily(
      '2026-11-09',
      { total_income: 100, fuel_cost: null, income_after_fuel: null },
      { income: { eligible_shifts: 1 }, fuel: { eligible_shifts: 1, missing_shifts: 1 } },
    ),
  ], '30d')

  assert.equal(incomeIncomplete.fuel_cost, 25)
  assert.equal(incomeIncomplete.fuel_cost_incomplete, false)
  assert.equal(incomeIncomplete.total_income_incomplete, true)
  assert.equal(incomeIncomplete.income_after_fuel_incomplete, true)

  assert.equal(fuelIncomplete.total_income, 100)
  assert.equal(fuelIncomplete.total_income_incomplete, false)
  assert.equal(fuelIncomplete.fuel_cost_incomplete, true)
  assert.equal(fuelIncomplete.income_after_fuel_incomplete, true)
})

test('does not mutate the source data while preparing weekly chart rows', () => {
  const days = [
    daily('2026-11-10', { total_income: 100 }),
    daily('2026-11-09', { total_income: 200 }),
  ]
  const original = structuredClone(days)

  prepareIncomeChartData(days, '30d')

  assert.deepEqual(days, original)
})

test('leaves today and 7-day data grouped by day', () => {
  const days = Array.from({ length: 7 }, (_, index) =>
    daily(`2026-11-${String(index + 9).padStart(2, '0')}`, { total_income: index + 1 })
  )

  const result = prepareIncomeChartData(days, '7d')

  assert.equal(result.length, 7)
  assert.deepEqual(result.map(({ date, total_income }) => [date, total_income]), [
    ['2026-11-09', 1],
    ['2026-11-10', 2],
    ['2026-11-11', 3],
    ['2026-11-12', 4],
    ['2026-11-13', 5],
    ['2026-11-14', 6],
    ['2026-11-15', 7],
  ])

  const today = prepareIncomeChartData([daily('2026-12-07')], 'today')
  assert.deepEqual(today.map(({ date }) => date), ['2026-12-07'])
})

test('prepareDailyHourlyIncomeData preserves complete values, 0-shift days, and incomplete days', () => {
  const result = prepareDailyHourlyIncomeData([
    {
      date: '2026-12-01',
      completed_shifts: 2,
      income_per_hour: 75000,
      income_per_hour_total_after_fuel: 300000,
      income_per_hour_total_hours: 4,
      income_per_hour_coverage: { valid_shifts: 2, eligible_shifts: 2, missing_shifts: 0 },
    },
    {
      date: '2026-12-02',
      completed_shifts: 1,
      income_per_hour: null,
      income_per_hour_total_after_fuel: null,
      income_per_hour_total_hours: null,
      income_per_hour_coverage: { valid_shifts: 0, eligible_shifts: 1, missing_shifts: 1 },
    },
    {
      date: '2026-12-03',
      completed_shifts: 0,
      income_per_hour: null,
      income_per_hour_total_after_fuel: null,
      income_per_hour_total_hours: null,
      income_per_hour_coverage: { valid_shifts: 0, eligible_shifts: 0, missing_shifts: 0 },
    },
  ])

  assert.equal(result[0].income_per_hour, 75000)
  assert.equal(result[0].income_per_hour_total_after_fuel, 300000)
  assert.equal(result[0].income_per_hour_total_hours, 4)
  assert.equal(result[0].income_per_hour_incomplete, false)

  assert.equal(result[1].income_per_hour, null)
  assert.equal(result[1].income_per_hour_incomplete, true)

  assert.equal(result[2].income_per_hour, 0)
  assert.equal(result[2].income_per_hour_total_after_fuel, 0)
  assert.equal(result[2].income_per_hour_total_hours, 0)
  assert.equal(result[2].income_per_hour_incomplete, false)
})
