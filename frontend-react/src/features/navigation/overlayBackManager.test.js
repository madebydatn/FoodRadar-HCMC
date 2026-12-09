import assert from 'node:assert/strict'
import test from 'node:test'
import { createOverlayBackManager } from './overlayBackManager.js'

function createMockWindow({ deferPopstate = false } = {}) {
  const listeners = new Map()
  const entries = [{ state: null }]
  const pendingPopstates = []
  let index = 0
  let backCalls = 0
  let popstateRegistrations = 0

  const win = {
    history: {
      get state() {
        return entries[index].state
      },
      pushState(state) {
        entries.splice(index + 1)
        entries.push({ state })
        index += 1
      },
      back() {
        backCalls += 1
        if (index === 0) return
        const dispatch = () => {
          index -= 1
          const event = { state: entries[index].state }
          for (const listener of listeners.get('popstate') || []) {
            listener(event)
          }
        }
        if (deferPopstate) pendingPopstates.push(dispatch)
        else {
          index -= 1
          const event = { state: entries[index].state }
          queueMicrotask(() => {
            for (const listener of listeners.get('popstate') || []) {
              listener(event)
            }
          })
        }
      },
    },
    addEventListener(type, listener) {
      if (type === 'popstate') popstateRegistrations += 1
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type).add(listener)
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener)
    },
    setTimeout,
    clearTimeout,
  }

  return {
    win,
    get backCalls() { return backCalls },
    get popstateRegistrations() { return popstateRegistrations },
    dispatchPopstate(state) {
      for (const listener of listeners.get('popstate') || []) {
        listener({ state })
      }
    },
    dispatchPendingPopstate() {
      pendingPopstates.shift()?.()
    },
    get pendingPopstateCount() {
      return pendingPopstates.length
    },
    get listenerCount() {
      return listeners.get('popstate')?.size || 0
    },
  }
}

function nextTask() {
  return new Promise((resolve) => setTimeout(resolve, 5))
}

test('a gesture back is serialized and closes only the top overlay once', async () => {
  const browser = createMockWindow()
  const overlays = createOverlayBackManager(() => browser.win)
  let lowerCloseCalls = 0
  let topCloseCalls = 0

  overlays.register('dashboard', () => { lowerCloseCalls += 1 })
  overlays.register('confirm', () => { topCloseCalls += 1 })

  assert.equal(overlays.triggerTopOverlayBack(), true)
  assert.equal(overlays.triggerTopOverlayBack(), true)
  assert.equal(browser.backCalls, 1)

  await nextTask()

  assert.equal(topCloseCalls, 1)
  assert.equal(lowerCloseCalls, 0)
  assert.equal(overlays.hasActiveOverlay(), true)
  assert.equal(browser.win.history.state.foodradarBackId, 'dashboard')

  overlays.destroy()
})

test('popstate keeps a matching top overlay and closes only the mismatched top', async () => {
  const browser = createMockWindow()
  const overlays = createOverlayBackManager(() => browser.win)
  const closed = []

  overlays.register('dashboard', () => closed.push('dashboard'))
  overlays.register('confirm', () => closed.push('confirm'))

  browser.dispatchPopstate({ foodradarBackId: 'confirm' })
  assert.deepEqual(closed, [])

  browser.win.history.back()
  await nextTask()

  assert.deepEqual(closed, ['confirm'])
  assert.equal(overlays.hasActiveOverlay(), true)
  assert.equal(browser.win.history.state.foodradarBackId, 'dashboard')

  overlays.destroy()
})

test('X cleanup removes its history entry without closing a remaining overlay', async () => {
  const browser = createMockWindow()
  const overlays = createOverlayBackManager(() => browser.win)
  const closed = []

  overlays.register('dashboard', () => closed.push('dashboard'))
  overlays.register('confirm', () => closed.push('confirm'))
  overlays.unregister('confirm')
  await nextTask()

  assert.deepEqual(closed, [])
  assert.equal(overlays.hasActiveOverlay(), true)
  assert.equal(browser.win.history.state.foodradarBackId, 'dashboard')
  assert.equal(browser.backCalls, 1)

  overlays.destroy()
})

test('repeated open and close cycles keep one popstate listener and aligned history', async () => {
  const browser = createMockWindow()
  const overlays = createOverlayBackManager(() => browser.win)

  for (let cycle = 0; cycle < 20; cycle += 1) {
    const id = `dashboard:${cycle}`
    overlays.register(id, () => {})
    overlays.unregister(id)
    await nextTask()
    assert.equal(overlays.hasActiveOverlay(), false)
    assert.equal(browser.win.history.state, null)
  }

  assert.equal(browser.backCalls, 20)
  assert.equal(browser.popstateRegistrations, 1)
  assert.equal(browser.listenerCount, 1)

  overlays.destroy()
  assert.equal(browser.listenerCount, 0)
})

test('re-registering an entry replaces its callback instead of using a stale one', async () => {
  const browser = createMockWindow()
  const overlays = createOverlayBackManager(() => browser.win)
  let oldCallbackCalls = 0
  let currentCallbackCalls = 0

  overlays.register('dashboard', () => { oldCallbackCalls += 1 })
  overlays.register('dashboard', () => { currentCallbackCalls += 1 })
  overlays.triggerTopOverlayBack()
  await nextTask()

  assert.equal(oldCallbackCalls, 0)
  assert.equal(currentCallbackCalls, 1)

  overlays.destroy()
})

test('a late X-cleanup popstate cannot close the same overlay reopened before it arrives', async () => {
  const browser = createMockWindow({ deferPopstate: true })
  const overlays = createOverlayBackManager(() => browser.win)
  let closeCalls = 0

  overlays.register('mileage:1', () => { closeCalls += 1 })
  overlays.unregister('mileage:1')
  await nextTask()

  assert.equal(browser.backCalls, 1)
  assert.equal(browser.pendingPopstateCount, 1)

  overlays.register('mileage:1', () => { closeCalls += 1 })
  overlays.triggerTopOverlayBack()
  assert.equal(browser.backCalls, 1)

  browser.dispatchPendingPopstate()

  assert.equal(closeCalls, 0)
  assert.equal(overlays.hasActiveOverlay(), true)
  assert.equal(browser.backCalls, 2)
  assert.equal(browser.pendingPopstateCount, 1)
  browser.dispatchPendingPopstate()
  assert.equal(closeCalls, 1)
  assert.equal(overlays.hasActiveOverlay(), false)

  overlays.destroy()
})

test('reopening before the X-cleanup timer fires cancels that history back', async () => {
  const browser = createMockWindow()
  const overlays = createOverlayBackManager(() => browser.win)
  let closeCalls = 0

  overlays.register('mileage:1', () => { closeCalls += 1 })
  overlays.unregister('mileage:1')
  overlays.register('mileage:1', () => { closeCalls += 1 })
  await nextTask()

  assert.equal(browser.backCalls, 0)
  assert.equal(browser.win.history.state.foodradarBackId, 'mileage:1')
  assert.equal(overlays.hasActiveOverlay(), true)
  assert.equal(closeCalls, 0)

  overlays.destroy()
})
