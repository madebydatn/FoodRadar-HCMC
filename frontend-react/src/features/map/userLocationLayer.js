export const GPS_MAX_AGE_MS = 2 * 60 * 1000
export const GPS_MAX_ACCURACY_M = 1000

export function isGpsPositionExpired(gpsPosition, nowMs) {
  return Boolean(
    gpsPosition && nowMs - gpsPosition.capturedAt > GPS_MAX_AGE_MS
  )
}

export function isGpsPositionAccurate(gpsPosition) {
  return Boolean(
    gpsPosition &&
      Number.isFinite(gpsPosition.accuracy) &&
      gpsPosition.accuracy > 0 &&
      gpsPosition.accuracy <= GPS_MAX_ACCURACY_M
  )
}

export function syncUserLocationLayer(leaflet, layer, gpsPosition) {
  if (!layer) return

  layer.clearLayers()
  if (!gpsPosition) return

  const coordinates = [gpsPosition.latitude, gpsPosition.longitude]

  leaflet.circle(coordinates, {
    radius: gpsPosition.accuracy,
    color: '#2389d5',
    weight: 1,
    fillColor: '#2389d5',
    fillOpacity: 0.10,
  }).addTo(layer)

  leaflet.circleMarker(coordinates, {
    radius: 8,
    color: '#ffffff',
    weight: 3,
    fillColor: '#1685d1',
    fillOpacity: 1,
    bubblingMouseEvents: false,
  })
    .bindPopup('Vị trí hiện tại của bạn')
    .addTo(layer)
}
