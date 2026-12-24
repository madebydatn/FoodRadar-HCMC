export const EDGE_SWIPE_CONFIG = {
  edgeZonePx: 24,
  directionLockPx: 10,
  verticalCancelRatio: 0.75,
  minDistancePx: 64,
  flickMinDistancePx: 40,
  flickMinVelocityPxPerMs: 0.45,
  maxDurationMs: 800,
}

export function hasNativeIOSBackGesture({
  userAgent = '',
  platform = '',
  maxTouchPoints = 0,
} = {}) {
  const isIOS =
    /iPad|iPhone|iPod/i.test(userAgent) ||
    (platform === 'MacIntel' && maxTouchPoints > 1)

  // iOS có vuốt cạnh Back gốc ở cả Safari lẫn PWA standalone. Nếu app tự gọi
  // history.back() thêm một lần nữa, hai lần Back liên tiếp sẽ rời khỏi trang
  // và tải lại toàn bộ ứng dụng (đã xác nhận bằng log trên iPhone PWA).
  return isIOS
}

const INTERACTIVE_TAGS = new Set([
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'OPTION',
])

const HORIZONTAL_SCROLL_SELECTORS = [
  '.suggestion-scroll',
  '.dashboard-period-filter',
  '.mileage-tabs',
  '.table-wrap',
]

export function isExcludedSwipeTarget(target) {
  if (!target || typeof target !== 'object') return false

  if (typeof target.closest === 'function') {
    if (target.closest('.leaflet-container')) return true
    if (target.closest('[data-no-edge-swipe]')) return true
    if (target.closest('[contenteditable="true"]')) return true

    for (const selector of HORIZONTAL_SCROLL_SELECTORS) {
      if (target.closest(selector)) return true
    }
  }

  let current = target
  while (current && typeof current === 'object') {
    const tagName = typeof current.tagName === 'string'
      ? current.tagName.toUpperCase()
      : ''

    if (INTERACTIVE_TAGS.has(tagName)) {
      return true
    }

    if (
      typeof current.scrollWidth === 'number' &&
      typeof current.clientWidth === 'number' &&
      current.scrollWidth > current.clientWidth + 1 &&
      typeof window !== 'undefined' &&
      typeof window.getComputedStyle === 'function' &&
      current instanceof Element
    ) {
      const overflowX = window.getComputedStyle(current).overflowX
      if (overflowX === 'auto' || overflowX === 'scroll') {
        return true
      }
    }

    current = current.parentElement || null
  }

  return false
}

export function isEdgeSwipeStart({
  clientX,
  touchCount = 1,
  target = null,
  canGoBack = () => true,
  config = EDGE_SWIPE_CONFIG,
}) {
  if (touchCount !== 1) return false
  if (typeof canGoBack === 'function' && !canGoBack()) return false
  if (!Number.isFinite(clientX)) return false
  if (clientX < 0 || clientX > config.edgeZonePx) return false
  if (isExcludedSwipeTarget(target)) return false

  return true
}

export function shouldTriggerEdgeSwipe(
  state,
  clientX,
  clientY,
  nowMs,
  config = EDGE_SWIPE_CONFIG
) {
  if (!state || !state.active) return false
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return false

  const dx = clientX - state.startX
  const dy = clientY - state.startY
  const elapsedMs = Math.max(1, nowMs - state.startTime)

  if (dx <= 0) return false
  if (Math.abs(dy) > Math.abs(dx) * config.verticalCancelRatio) return false
  if (elapsedMs > config.maxDurationMs) return false

  if (dx >= config.minDistancePx) return true

  const velocity = dx / elapsedMs
  return (
    dx >= config.flickMinDistancePx &&
    velocity >= config.flickMinVelocityPxPerMs
  )
}

export function createEdgeSwipeController({
  target,
  canGoBack,
  onBack,
  onProgress,
  now = () => Date.now(),
  config = EDGE_SWIPE_CONFIG,
}) {
  if (!target || typeof target.addEventListener !== 'function') {
    return { destroy: () => {} }
  }

  let state = {
    active: false,
    lockedHorizontal: false,
    startX: 0,
    startY: 0,
    startTime: 0,
  }

  const reset = () => {
    if (state.active || state.lockedHorizontal) {
      state = {
        active: false,
        lockedHorizontal: false,
        startX: 0,
        startY: 0,
        startTime: 0,
      }
      onProgress?.(0)
    }
  }

  const handleTouchStart = (event) => {
    const touches = event?.touches || []
    const touch = touches[0]

    if (
      !touch ||
      !isEdgeSwipeStart({
        clientX: touch.clientX,
        touchCount: touches.length,
        target: event.target,
        canGoBack,
        config,
      })
    ) {
      reset()
      return
    }

    state = {
      active: true,
      lockedHorizontal: false,
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: now(),
    }
  }

  const handleTouchMove = (event) => {
    if (!state.active) return

    const touches = event?.touches || []
    if (touches.length !== 1) {
      reset()
      return
    }

    const touch = touches[0]
    const dx = touch.clientX - state.startX
    const dy = touch.clientY - state.startY

    if (!state.lockedHorizontal) {
      if (
        Math.abs(dx) < config.directionLockPx &&
        Math.abs(dy) < config.directionLockPx
      ) {
        return
      }

      if (
        dx <= 0 ||
        Math.abs(dy) > Math.abs(dx) * config.verticalCancelRatio
      ) {
        reset()
        return
      }

      state.lockedHorizontal = true
    }

    if (event.cancelable && typeof event.preventDefault === 'function') {
      event.preventDefault()
    }

    const progress = Math.min(1, Math.max(0, dx / config.minDistancePx))
    onProgress?.(progress)
  }

  const handleTouchEnd = (event) => {
    if (!state.active) return

    const touch = event?.changedTouches?.[0]
    const currentState = state
    reset()

    if (!touch) return

    if (
      shouldTriggerEdgeSwipe(
        currentState,
        touch.clientX,
        touch.clientY,
        now(),
        config
      )
    ) {
      onBack?.()
    }
  }

  const handleTouchCancel = () => {
    reset()
  }

  const listenerOptions = { passive: true }
  const touchMoveOptions = { passive: false }

  target.addEventListener('touchstart', handleTouchStart, listenerOptions)
  target.addEventListener('touchmove', handleTouchMove, touchMoveOptions)
  target.addEventListener('touchend', handleTouchEnd, listenerOptions)
  target.addEventListener('touchcancel', handleTouchCancel, listenerOptions)

  return {
    destroy: () => {
      reset()
      target.removeEventListener('touchstart', handleTouchStart, listenerOptions)
      target.removeEventListener('touchmove', handleTouchMove, touchMoveOptions)
      target.removeEventListener('touchend', handleTouchEnd, listenerOptions)
      target.removeEventListener('touchcancel', handleTouchCancel, listenerOptions)
    },
  }
}
