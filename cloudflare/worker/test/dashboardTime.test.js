import assert from 'node:assert/strict'
import test from 'node:test'
import { getDashboardRanges } from '../src/dashboardTime.js'

const now = new Date('2026-12-03T07:30:45.123Z')

test('today compares from midnight to the matching time yesterday in Vietnam', () => {
  const ranges = getDashboardRanges('today', now)

  assert.equal(ranges.timezone, 'Asia/Ho_Chi_Minh')
  assert.equal(ranges.current.from, '2026-12-03T00:00:00.000+07:00')
  assert.equal(ranges.current.to, '2026-12-03T14:30:45.123+07:00')
  assert.equal(ranges.previous.from, '2026-12-02T00:00:00.000+07:00')
  assert.equal(ranges.previous.to, '2026-12-02T14:30:45.123+07:00')
})

test('seven-day and thirty-day comparisons shift the current interval back by the same number of days', () => {
  const sevenDays = getDashboardRanges('7d', now)
  const thirtyDays = getDashboardRanges('30d', now)

  assert.equal(sevenDays.current.from, '2026-11-27T00:00:00.000+07:00')
  assert.equal(sevenDays.previous.from, '2026-11-20T00:00:00.000+07:00')
  assert.equal(sevenDays.previous.to, '2026-11-26T14:30:45.123+07:00')
  assert.equal(thirtyDays.current.from, '2026-11-04T00:00:00.000+07:00')
  assert.equal(thirtyDays.previous.from, '2026-10-05T00:00:00.000+07:00')
  assert.equal(thirtyDays.previous.to, '2026-11-03T14:30:45.123+07:00')
})

test('month compares month-to-date with the entire previous calendar month', () => {
  const ranges = getDashboardRanges('month', now)

  assert.equal(ranges.current.from, '2026-12-01T00:00:00.000+07:00')
  assert.equal(ranges.current.to, '2026-12-03T14:30:45.123+07:00')
  assert.equal(ranges.previous.from, '2026-11-01T00:00:00.000+07:00')
  assert.equal(ranges.previous.to, '2026-12-01T00:00:00.000+07:00')
  assert.equal(ranges.previous.startDate, '2026-11-01')
  assert.equal(ranges.previous.endDate, '2026-11-30')
})

test('previous-month display dates cover 28, 29, 30 and 31-day months across year boundaries', () => {
  const ranges = [
    getDashboardRanges('month', new Date('2024-03-15T12:00:00Z')),
    getDashboardRanges('month', new Date('2025-03-15T12:00:00Z')),
    getDashboardRanges('month', new Date('2026-05-15T12:00:00Z')),
    getDashboardRanges('month', new Date('2026-01-15T12:00:00Z')),
  ]

  assert.deepEqual(ranges.map(({ previous }) => [previous.startDate, previous.endDate]), [
    ['2024-02-01', '2024-02-29'],
    ['2025-02-01', '2025-02-28'],
    ['2026-04-01', '2026-04-30'],
    ['2025-12-01', '2025-12-31'],
  ])
  assert.equal(ranges[3].previous.to, '2026-01-01T00:00:00.000+07:00')
})

test('end-of-day instants remain in Vietnam time without changing the half-open UTC boundary', () => {
  const endOfDay = getDashboardRanges('today', new Date('2026-12-03T16:59:59.999Z'))

  assert.equal(endOfDay.current.to, '2026-12-03T23:59:59.999+07:00')
  assert.equal(new Date(endOfDay.current.from).toISOString(), endOfDay.current.startUtc)
  assert.equal(new Date(endOfDay.current.to).toISOString(), endOfDay.current.endUtc)
})
