import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createEdgeSwipeController,
  hasNativeIOSBackGesture,
} from './edgeSwipeBack.js'

function createMockTarget() {
  const listeners = new Map()

  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type).add(fn)
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn)
    },
    dispatch(type, event) {
      for (const fn of listeners.get(type) || []) {
        fn(event)
      }
    },
    listenerCount(type) {
      return listeners.get(type)?.size || 0
    },
  }
}

function makeElement({ tagName = 'DIV', closestMatches = [] } = {}) {
  return {
    tagName,
    parentElement: null,
    closest(selector) {
      return closestMatches.includes(selector) ? this : null
    },
  }
}

test('triggers onBack on rightward swipe starting from left edge when overlay is open', () => {
  const target = createMockTarget()
  let nowMs = 1000
  let backCalls = 0
  const progressValues = []

  const controller = createEdgeSwipeController({
    target,
    canGoBack: () => true,
    onBack: () => { backCalls += 1 },
    onProgress: (p) => progressValues.push(p),
    now: () => nowMs,
  })

  const modalEl = makeElement()
  target.dispatch('touchstart', {
    touches: [{ clientX: 12, clientY: 200 }],
    target: modalEl,
  })
  nowMs += 40
  target.dispatch('touchmove', {
    touches: [{ clientX: 35, clientY: 204 }],
  })
  nowMs += 80
  target.dispatch('touchend', {
    changedTouches: [{ clientX: 96, clientY: 208 }],
  })

  assert.equal(backCalls, 1)
  assert.ok(progressValues.some((v) => v > 0))
  assert.equal(progressValues.at(-1), 0)

  controller.destroy()
})

test('does not trigger when canGoBack returns false', () => {
  const target = createMockTarget()
  let nowMs = 1000
  let backCalls = 0

  const controller = createEdgeSwipeController({
    target,
    canGoBack: () => false,
    onBack: () => { backCalls += 1 },
    now: () => nowMs,
  })

  target.dispatch('touchstart', {
    touches: [{ clientX: 10, clientY: 200 }],
    target: makeElement(),
  })
  nowMs += 50
  target.dispatch('touchmove', {
    touches: [{ clientX: 60, clientY: 202 }],
  })
  nowMs += 50
  target.dispatch('touchend', {
    changedTouches: [{ clientX: 110, clientY: 204 }],
  })

  assert.equal(backCalls, 0)
  controller.destroy()
})

test('does not trigger when swipe starts from middle of screen', () => {
  const target = createMockTarget()
  let nowMs = 1000
  let backCalls = 0

  const controller = createEdgeSwipeController({
    target,
    canGoBack: () => true,
    onBack: () => { backCalls += 1 },
    now: () => nowMs,
  })

  target.dispatch('touchstart', {
    touches: [{ clientX: 120, clientY: 200 }],
    target: makeElement(),
  })
  nowMs += 50
  target.dispatch('touchmove', {
    touches: [{ clientX: 180, clientY: 202 }],
  })
  nowMs += 50
  target.dispatch('touchend', {
    changedTouches: [{ clientX: 230, clientY: 202 }],
  })

  assert.equal(backCalls, 0)
  controller.destroy()
})

test('does not trigger on vertical scroll near left edge', () => {
  const target = createMockTarget()
  let nowMs = 1000
  let backCalls = 0

  const controller = createEdgeSwipeController({
    target,
    canGoBack: () => true,
    onBack: () => { backCalls += 1 },
    now: () => nowMs,
  })

  target.dispatch('touchstart', {
    touches: [{ clientX: 10, clientY: 200 }],
    target: makeElement(),
  })
  nowMs += 40
  target.dispatch('touchmove', {
    touches: [{ clientX: 18, clientY: 260 }],
  })
  nowMs += 60
  target.dispatch('touchend', {
    changedTouches: [{ clientX: 80, clientY: 340 }],
  })

  assert.equal(backCalls, 0)
  controller.destroy()
})

test('ignores touches on Leaflet map, horizontal scroll lists, and form inputs', () => {
  const target = createMockTarget()
  let nowMs = 1000
  let backCalls = 0

  const controller = createEdgeSwipeController({
    target,
    canGoBack: () => true,
    onBack: () => { backCalls += 1 },
    now: () => nowMs,
  })

  const excludedTargets = [
    makeElement({ closestMatches: ['.leaflet-container'] }),
    makeElement({ closestMatches: ['.suggestion-scroll'] }),
    makeElement({ closestMatches: ['.dashboard-period-filter'] }),
    makeElement({ closestMatches: ['.mileage-tabs'] }),
    makeElement({ closestMatches: ['.table-wrap'] }),
    makeElement({ closestMatches: ['[data-no-edge-swipe]'] }),
    makeElement({ closestMatches: ['[contenteditable="true"]'] }),
    makeElement({ tagName: 'INPUT' }),
    makeElement({ tagName: 'TEXTAREA' }),
    makeElement({ tagName: 'SELECT' }),
  ]

  for (const el of excludedTargets) {
    target.dispatch('touchstart', {
      touches: [{ clientX: 8, clientY: 200 }],
      target: el,
    })
    nowMs += 40
    target.dispatch('touchmove', {
      touches: [{ clientX: 50, clientY: 200 }],
    })
    nowMs += 40
    target.dispatch('touchend', {
      changedTouches: [{ clientX: 100, clientY: 200 }],
    })
  }

  assert.equal(backCalls, 0)
  controller.destroy()
})

test('touchcancel resets gesture and destroy removes all listeners', () => {
  const target = createMockTarget()
  let nowMs = 1000
  let backCalls = 0

  const controller = createEdgeSwipeController({
    target,
    canGoBack: () => true,
    onBack: () => { backCalls += 1 },
    now: () => nowMs,
  })

  assert.equal(target.listenerCount('touchstart'), 1)
  assert.equal(target.listenerCount('touchmove'), 1)
  assert.equal(target.listenerCount('touchend'), 1)
  assert.equal(target.listenerCount('touchcancel'), 1)

  target.dispatch('touchstart', {
    touches: [{ clientX: 10, clientY: 200 }],
    target: makeElement(),
  })
  nowMs += 30
  target.dispatch('touchmove', {
    touches: [{ clientX: 50, clientY: 200 }],
  })
  target.dispatch('touchcancel', {})
  nowMs += 30
  target.dispatch('touchend', {
    changedTouches: [{ clientX: 110, clientY: 200 }],
  })

  assert.equal(backCalls, 0)

  controller.destroy()
  assert.equal(target.listenerCount('touchstart'), 0)
  assert.equal(target.listenerCount('touchmove'), 0)
  assert.equal(target.listenerCount('touchend'), 0)
  assert.equal(target.listenerCount('touchcancel'), 0)
})

test('one completed gesture triggers one back even if touchend is repeated', () => {
  const target = createMockTarget()
  let nowMs = 1000
  let backCalls = 0

  const controller = createEdgeSwipeController({
    target,
    canGoBack: () => true,
    onBack: () => { backCalls += 1 },
    now: () => nowMs,
  })

  target.dispatch('touchstart', {
    touches: [{ clientX: 10, clientY: 200 }],
    target: makeElement(),
  })
  nowMs += 50
  target.dispatch('touchend', {
    changedTouches: [{ clientX: 100, clientY: 200 }],
  })
  target.dispatch('touchend', {
    changedTouches: [{ clientX: 100, clientY: 200 }],
  })

  assert.equal(backCalls, 1)
  controller.destroy()
})

test('uses native iOS browser back but keeps custom back in standalone PWA', () => {
  assert.equal(
    hasNativeIOSBackGesture({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    }),
    true
  )
  assert.equal(
    hasNativeIOSBackGesture({
      platform: 'MacIntel',
      maxTouchPoints: 5,
    }),
    true
  )
  assert.equal(
    hasNativeIOSBackGesture({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
      standalone: true,
    }),
    false
  )
  assert.equal(
    hasNativeIOSBackGesture({
      userAgent: 'Mozilla/5.0 (Linux; Android 15)',
    }),
    false
  )
})

test('prevents default on cancelable horizontal touchmove when edge swipe locks', () => {
  const target = createMockTarget()
  let nowMs = 1000
  let prevented = 0

  const controller = createEdgeSwipeController({
    target,
    canGoBack: () => true,
    onBack: () => {},
    now: () => nowMs,
  })

  target.dispatch('touchstart', {
    touches: [{ clientX: 10, clientY: 200 }],
    target: makeElement(),
  })
  nowMs += 30
  target.dispatch('touchmove', {
    touches: [{ clientX: 35, clientY: 202 }],
    cancelable: true,
    preventDefault: () => { prevented += 1 },
  })

  assert.equal(prevented, 1)
  controller.destroy()
})
