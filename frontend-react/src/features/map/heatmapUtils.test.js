import assert from 'node:assert/strict'
import test from 'node:test'
import {
  HEATMAP_LAYER_OPTIONS,
  HEATMAP_MODES,
  buildHeatmapPoints,
  normalizeHeatMode,
} from './heatmapUtils.js'

test('heatmap modes are restricted to density and demand', () => {
  assert.deepEqual(HEATMAP_MODES, ['density', 'demand'])
  assert.equal(normalizeHeatMode('density'), 'density')
  assert.equal(normalizeHeatMode('demand'), 'demand')
  assert.equal(normalizeHeatMode('open'), 'density')
  assert.equal(normalizeHeatMode('quality'), 'density')
  assert.equal(normalizeHeatMode('reviews'), 'density')
  assert.equal(normalizeHeatMode('unknown'), 'density')
  assert.equal(normalizeHeatMode(null), 'density')
})

test('heatmap layer options are tightened to reduce spread and keep streets readable', () => {
  assert.ok(HEATMAP_LAYER_OPTIONS.radius < 27)
  assert.ok(HEATMAP_LAYER_OPTIONS.blur < 22)
  assert.ok(HEATMAP_LAYER_OPTIONS.minOpacity < 0.3)
  assert.equal(HEATMAP_LAYER_OPTIONS.max, 1)
})

test('density mode includes valid restaurants across the entire map without GPS filtering', () => {
  const restaurants = [
    { id: 1, latitude: 10.7769, longitude: 106.7009 }, // District 1
    { id: 2, lat: 10.8505, lng: 106.7719 }, // Thu Duc (> 10km away)
    { id: 3, latitude: 10.7295, longitude: 106.7218 }, // District 7
    { id: 4, latitude: 'invalid', longitude: 106.7 },
    { id: 5, latitude: 95, longitude: 106.7 },
  ]

  const points = buildHeatmapPoints({
    heatMode: 'density',
    restaurants,
  })

  assert.deepEqual(points, [
    [10.7769, 106.7009, 1],
    [10.8505, 106.7719, 1],
    [10.7295, 106.7218, 1],
  ])
})

test('demand mode includes all valid demand points without GPS filtering and normalizes by count', () => {
  const demandHeatmap = {
    points: [
      { lat: 10.7769, lng: 106.7009, count: 1 },
      { lat: 10.8505, lng: 106.7719, count: 9 }, // > 10km away
      { lat: 10.75, lng: 106.66, count: 0 },
      { lat: 10.75, lng: 200, count: 5 },
      { lat: null, lng: 106.66, count: 3 },
    ],
  }

  const points = buildHeatmapPoints({
    heatMode: 'demand',
    demandHeatmap,
  })

  assert.equal(points.length, 2)
  assert.deepEqual(points[0].slice(0, 2), [10.7769, 106.7009])
  assert.deepEqual(points[1].slice(0, 2), [10.8505, 106.7719])
  assert.equal(points[1][2], 1)
  assert.ok(points[0][2] > 0 && points[0][2] < 1)
  assert.equal(
    points[0][2],
    Math.log1p(1) / Math.log1p(9),
  )
})

test('demand mode handles empty or missing demand data without throwing', () => {
  assert.deepEqual(buildHeatmapPoints({ heatMode: 'demand', demandHeatmap: null }), [])
  assert.deepEqual(buildHeatmapPoints({ heatMode: 'demand', demandHeatmap: {} }), [])
  assert.deepEqual(buildHeatmapPoints({ heatMode: 'demand', demandHeatmap: { points: [] } }), [])
})
