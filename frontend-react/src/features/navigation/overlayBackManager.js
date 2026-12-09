export function createOverlayBackManager(getWindow) {
  const overlayStack = []
  const pendingHistoryBackTimers = new Map()
  let backPending = null
  let popstateListenerAttached = false
  let nextRegistrationId = 1

  const handlePopstate = () => {
    const pendingBack = backPending
    backPending = null

    if (overlayStack.length === 0) return

    const topEntry = overlayStack[overlayStack.length - 1]
    const win = getWindow()
    const activeBackId = win?.history?.state?.foodradarBackId || null
    const reopenedWhileBackPending =
      pendingBack?.reopenedRegistrationId === topEntry.registrationId

    if (reopenedWhileBackPending) {
      if (topEntry.id !== activeBackId && win?.history?.pushState) {
        const currentState = win.history.state
        const nextState = currentState && typeof currentState === 'object'
          ? { ...currentState, foodradarBackId: topEntry.id }
          : { foodradarBackId: topEntry.id }

        win.history.pushState(nextState, '')
      }

      if (pendingBack.backAgainRegistrationId === topEntry.registrationId) {
        backPending = topEntry
        win?.history?.back()
      }
      return
    }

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
      overlayStack.push({
        id: entryId,
        onClose,
        registrationId: nextRegistrationId++,
      })
    }

    if (backPending) {
      const topEntry = overlayStack[overlayStack.length - 1]
      backPending.reopenedRegistrationId = topEntry.registrationId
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
        backPending = {}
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
      const topEntry = overlayStack[overlayStack.length - 1]
      if (backPending) {
        if (backPending.reopenedRegistrationId === topEntry.registrationId) {
          backPending.backAgainRegistrationId = topEntry.registrationId
        }
        return true
      }

      const win = getWindow()

      if (
        win?.history &&
        win.history.state?.foodradarBackId === topEntry.id
      ) {
        backPending = {}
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
      backPending = null
      popstateListenerAttached = false
    },
  }
}
