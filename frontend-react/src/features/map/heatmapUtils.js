export const HEATMAP_MODES = ['density', 'demand']

export const HEATMAP_LAYER_OPTIONS = {
  radius: 15,
  blur: 12,
  maxZoom: 17,
  max: 1,
  minOpacity: 0.22,
  gradient: {
    0.2: '#2563eb',
    0.4: '#06b6d4',
    0.6: '#84cc16',
    0.8: '#facc15',
    1: '#ef4444',
  },
}

export function normalizeHeatMode(mode) {
  return mode === 'demand' ? 'demand' : 'density'
}

function parseCoordinate(value) {
  if (value === null || value === undefined || value === '') return NaN
  return Number(value)
}

function isValidCoordinates(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  )
}

export function buildHeatmapPoints({
  heatMode,
  restaurants = [],
  demandHeatmap = null,
}) {
  const mode = normalizeHeatMode(heatMode)

  if (mode === 'demand') {
    const rawPoints = Array.isArray(demandHeatmap?.points)
      ? demandHeatmap.points
      : []

    const validDemandPoints = rawPoints
      .map((point) => ({
        lat: parseCoordinate(point?.lat),
        lng: parseCoordinate(point?.lng),
        count: Number(point?.count),
      }))
      .filter(
        (point) =>
          isValidCoordinates(point.lat, point.lng) &&
          Number.isFinite(point.count) &&
          point.count > 0
      )

    const maxCount = Math.max(
      0,
      ...validDemandPoints.map((point) => point.count)
    )

    return maxCount > 0
      ? validDemandPoints.map((point) => [
          point.lat,
          point.lng,
          Math.log1p(point.count) / Math.log1p(maxCount),
        ])
      : []
  }

  const list = Array.isArray(restaurants) ? restaurants : []

  return list
    .map((restaurant) => {
      const lat = parseCoordinate(restaurant?.latitude ?? restaurant?.lat)
      const lng = parseCoordinate(restaurant?.longitude ?? restaurant?.lng)

      if (!isValidCoordinates(lat, lng)) {
        return null
      }

      return [lat, lng, 1]
    })
    .filter(Boolean)
}
