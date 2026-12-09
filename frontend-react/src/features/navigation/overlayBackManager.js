export function createOverlayBackManager(getWindow) {
  const overlayStack = []
  const pendingHistoryBackTimers = new Map()
  let backPending = false
  let popstateListenerAttached = false

  const handlePopstate = (event) => {
    backPending = false

    if (overlayStack.length === 0) return

    const activeBackId = event.state?.foodradarBackId || null
    const topEntry = overlayStack[overlayStack.length - 1]

    if (topEntry.id !== activeBackId) {
      overlayStack.pop()
      topEntry.onClose?.()
    }
  }

  function ensurePopstateListener(win) {
    if (popstateListenerAttached || !win?.addEventListener) return
    win.addEventListener('popstate', handlePopstate)
    popstateListenerAttached = true
  }

  function register(entryId, onClose) {
    const win = getWindow()
    if (!win) return

    ensurePopstateListener(win)

    const pendingTimer = pendingHistoryBackTimers.get(entryId)
    if (pendingTimer) {
      win.clearTimeout(pendingTimer)
      pendingHistoryBackTimers.delete(entryId)
    }

    const existingEntry = overlayStack.find((entry) => entry.id === entryId)
    if (existingEntry) {
      existingEntry.onClose = onClose
    } else {
      overlayStack.push({ id: entryId, onClose })
    }

    if (
      win.history &&
      typeof win.history.pushState === 'function' &&
      win.history.state?.foodradarBackId !== entryId
    ) {
      const currentState = win.history.state
      const nextState = currentState && typeof currentState === 'object'
        ? { ...currentState, foodradarBackId: entryId }
        : { foodradarBackId: entryId }

      win.history.pushState(nextState, '')
    }
  }

  function unregister(entryId) {
    const win = getWindow()
    const index = overlayStack.findIndex((entry) => entry.id === entryId)
    if (index !== -1) overlayStack.splice(index, 1)

    if (
      !win ||
      !win.history ||
      win.history.state?.foodradarBackId !== entryId
    ) {
      return
    }

    const timer = win.setTimeout(() => {
      pendingHistoryBackTimers.delete(entryId)
      if (
        win.history.state?.foodradarBackId === entryId &&
        !backPending
      ) {
        backPending = true
        win.history.back()
      }
    }, 0)
    pendingHistoryBackTimers.set(entryId, timer)
  }

  return {
    register,
    unregister,
    hasActiveOverlay() {
      return overlayStack.length > 0
    },
    triggerTopOverlayBack() {
      if (overlayStack.length === 0) return false
      if (backPending) return true

      const win = getWindow()
      const topEntry = overlayStack[overlayStack.length - 1]

      if (
        win?.history &&
        win.history.state?.foodradarBackId === topEntry.id
      ) {
        backPending = true
        win.history.back()
        return true
      }

      overlayStack.pop()
      topEntry.onClose?.()
      return true
    },
    destroy() {
      const win = getWindow()
      if (win && popstateListenerAttached) {
        win.removeEventListener('popstate', handlePopstate)
      }
      for (const timer of pendingHistoryBackTimers.values()) {
        win?.clearTimeout(timer)
      }
      pendingHistoryBackTimers.clear()
      overlayStack.length = 0
      backPending = false
      popstateListenerAttached = false
    },
  }
}
