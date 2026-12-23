import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatVietnamClockHHmm,
  getMsUntilNextMinute,
  getVietnamMinuteKey,
  loadPersistedUiState,
  savePersistedUiState,
  shouldRefreshStatus,
} from './pwaLifecycle.js'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)) },
  }
}

test('getMsUntilNextMinute aligns to the next exact minute boundary', () => {
  const atZero = new Date('2026-12-23T04:15:00.000Z')
  assert.equal(getMsUntilNextMinute(atZero), 60_020)

  const atMid = new Date('2026-12-23T04:15:42.500Z')
  assert.equal(getMsUntilNextMinute(atMid), 17_520)

  const atEnd = new Date('2026-12-23T04:15:59.995Z')
  assert.equal(getMsUntilNextMinute(atEnd), 25)
})

test('formatVietnamClockHHmm formats HH:mm without seconds in Vietnam time', () => {
  const date = new Date('2026-12-23T04:05:37.000Z')
  assert.equal(formatVietnamClockHHmm(date), '11:05')
  assert.equal(getVietnamMinuteKey(date), '23/12/2026 11:05')
})

test('shouldRefreshStatus detects minute changes and 60s background elapsed time', () => {
  const t1 = Date.parse('2026-12-23T04:05:50.000Z')
  const sameMinute = Date.parse('2026-12-23T04:05:59.000Z')
  const nextMinute = Date.parse('2026-12-23T04:06:01.000Z')
  const afterTwoMinutes = Date.parse('2026-12-23T04:07:55.000Z')

  assert.equal(shouldRefreshStatus(t1, sameMinute), false)
  assert.equal(shouldRefreshStatus(t1, nextMinute), true)
  assert.equal(shouldRefreshStatus(t1, afterTwoMinutes), true)
})

test('persists and restores valid UI state while sanitizing invalid fields', () => {
  const storage = createMemoryStorage()

  savePersistedUiState({
    search: 'phở bò',
    status: 'open',
    selectedRestaurantId: 'rest-123',
    mapCenter: { lat: 10.7769, lng: 106.7009 },
    mapZoom: 15,
    showHeatmap: true,
    heatMode: 'demand',
  }, storage)

  const loaded = loadPersistedUiState(storage)
  assert.deepEqual(loaded, {
    search: 'phở bò',
    status: 'open',
    selectedRestaurantId: 'rest-123',
    mapCenter: { lat: 10.7769, lng: 106.7009 },
    mapZoom: 15,
    showHeatmap: true,
    heatMode: 'demand',
  })

  savePersistedUiState({
    status: 'invalid-status',
    mapCenter: { lat: 999, lng: 106 },
    heatMode: 'bad-mode',
  }, storage)

  const afterInvalid = loadPersistedUiState(storage)
  assert.equal(afterInvalid.status, 'open')
  assert.deepEqual(afterInvalid.mapCenter, { lat: 10.7769, lng: 106.7009 })
  assert.equal(afterInvalid.heatMode, 'demand')
})
