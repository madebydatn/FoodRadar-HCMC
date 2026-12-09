import assert from 'node:assert/strict'
import test from 'node:test'
import {
  GPS_MAX_AGE_MS,
  isGpsPositionAccurate,
  isGpsPositionExpired,
  syncUserLocationLayer,
} from './userLocationLayer.js'

function createLayer() {
  return {
    layers: [],
    clearCalls: 0,
    clearLayers() {
      this.layers = []
      this.clearCalls += 1
    },
  }
}

function createLeafletMock() {
  const createShape = (type) => (coordinates, options) => {
    const shape = {
      type,
      coordinates,
      options,
      addTo(layer) {
        layer.layers.push(this)
        return this
      },
      bindPopup(text) {
        this.popup = text
        return this
      },
    }
    return shape
  }

  return {
    circle: createShape('accuracy'),
    circleMarker: createShape('position'),
  }
}

const gpsPosition = {
  latitude: 10.77,
  longitude: 106.7,
  accuracy: 18,
  capturedAt: 1000,
}

test('restores position marker and accuracy circle onto a newly created map layer', () => {
  const layer = createLayer()

  syncUserLocationLayer(createLeafletMock(), layer, gpsPosition)

  assert.deepEqual(
    layer.layers.map(({ type }) => type),
    ['accuracy', 'position']
  )
  assert.deepEqual(layer.layers[0].coordinates, [10.77, 106.7])
  assert.equal(layer.layers[0].options.radius, 18)
  assert.deepEqual(layer.layers[1].coordinates, [10.77, 106.7])
  assert.equal(layer.layers[1].popup, 'Vị trí hiện tại của bạn')
})

test('GPS updates replace old layers instead of creating duplicates', () => {
  const layer = createLayer()
  const leaflet = createLeafletMock()

  syncUserLocationLayer(leaflet, layer, gpsPosition)
  syncUserLocationLayer(leaflet, layer, {
    ...gpsPosition,
    latitude: 10.8,
    accuracy: 35,
  })

  assert.equal(layer.clearCalls, 2)
  assert.equal(layer.layers.length, 2)
  assert.deepEqual(layer.layers[0].coordinates, [10.8, 106.7])
  assert.equal(layer.layers[0].options.radius, 35)
})

test('clearing GPS removes both layers and retains the existing expiry rules', () => {
  const layer = createLayer()
  const leaflet = createLeafletMock()

  syncUserLocationLayer(leaflet, layer, gpsPosition)

  assert.equal(isGpsPositionExpired(gpsPosition, 1000 + GPS_MAX_AGE_MS), false)
  assert.equal(isGpsPositionExpired(gpsPosition, 1001 + GPS_MAX_AGE_MS), true)
  assert.equal(layer.layers.length, 2)
  assert.equal(isGpsPositionAccurate(gpsPosition), true)
  assert.equal(isGpsPositionAccurate({ ...gpsPosition, accuracy: 1001 }), false)

  syncUserLocationLayer(leaflet, layer, null)
  assert.equal(layer.layers.length, 0)
})
