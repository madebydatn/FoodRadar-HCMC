import { useEffect, useLayoutEffect, useRef } from 'react'
import { createOverlayBackManager } from './overlayBackManager'

const overlayBackManager = createOverlayBackManager(
  () => typeof window === 'undefined' ? null : window
)
let nextEntrySeq = 1

export function hasActiveOverlay() {
  return overlayBackManager.hasActiveOverlay()
}

export function triggerTopOverlayBack() {
  return overlayBackManager.triggerTopOverlayBack()
}

export function useOverlayBack(isOpen, onClose, keyPrefix = 'overlay') {
  const onCloseRef = useRef(onClose)
  const entryIdRef = useRef(null)

  useLayoutEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!isOpen) return undefined

    if (!entryIdRef.current) {
      entryIdRef.current = `${keyPrefix}:${nextEntrySeq++}`
    }

    const entryId = entryIdRef.current
    overlayBackManager.register(entryId, () => onCloseRef.current?.())

    return () => {
      overlayBackManager.unregister(entryId)
    }
  }, [isOpen, keyPrefix])
}
