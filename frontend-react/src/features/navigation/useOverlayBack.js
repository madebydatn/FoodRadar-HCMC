import { useEffect, useRef } from 'react'

// Stack các lớp/modal đang mở theo thứ tự từ dưới lên trên
const overlayStack = []
const pendingHistoryBackTimers = new Map()
let nextEntrySeq = 1
let popstateListenerAttached = false

function ensurePopstateListener() {
  if (popstateListenerAttached || typeof window === 'undefined') return
  popstateListenerAttached = true

  window.addEventListener('popstate', (event) => {
    if (overlayStack.length === 0) return

    const activeBackId = event.state?.foodradarBackId || null
    const topEntry = overlayStack[overlayStack.length - 1]

    if (topEntry && topEntry.id !== activeBackId) {
      overlayStack.pop()
      topEntry.onClose?.()
    }
  })
}

export function hasActiveOverlay() {
  return overlayStack.length > 0
}

export function triggerTopOverlayBack() {
  if (overlayStack.length === 0) return false

  const topEntry = overlayStack[overlayStack.length - 1]

  if (
    typeof window !== 'undefined' &&
    window.history &&
    window.history.state?.foodradarBackId === topEntry.id
  ) {
    window.history.back()
    return true
  }

  overlayStack.pop()
  topEntry.onClose?.()
  return true
}

export function useOverlayBack(isOpen, onClose, keyPrefix = 'overlay') {
  const onCloseRef = useRef(onClose)
  const entryIdRef = useRef(null)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!isOpen) return undefined

    ensurePopstateListener()

    if (!entryIdRef.current) {
      entryIdRef.current = `${keyPrefix}:${nextEntrySeq++}`
    }

    const entryId = entryIdRef.current

    const pendingTimer = pendingHistoryBackTimers.get(entryId)
    if (pendingTimer) {
      window.clearTimeout(pendingTimer)
      pendingHistoryBackTimers.delete(entryId)
    }

    const entry = {
      id: entryId,
      onClose: () => onCloseRef.current?.(),
    }

    if (!overlayStack.some((item) => item.id === entryId)) {
      overlayStack.push(entry)
    }

    if (
      typeof window !== 'undefined' &&
      window.history &&
      typeof window.history.pushState === 'function' &&
      window.history.state?.foodradarBackId !== entryId
    ) {
      const nextState =
        window.history.state && typeof window.history.state === 'object'
          ? { ...window.history.state, foodradarBackId: entryId }
          : { foodradarBackId: entryId }

      window.history.pushState(nextState, '')
    }

    return () => {
      const index = overlayStack.findIndex((item) => item.id === entryId)
      if (index !== -1) {
        overlayStack.splice(index, 1)
      }

      if (
        typeof window !== 'undefined' &&
        window.history &&
        window.history.state?.foodradarBackId === entryId
      ) {
        const timer = window.setTimeout(() => {
          pendingHistoryBackTimers.delete(entryId)
          if (window.history.state?.foodradarBackId === entryId) {
            window.history.back()
          }
        }, 0)
        pendingHistoryBackTimers.set(entryId, timer)
      }
    }
  }, [isOpen, keyPrefix])
}
