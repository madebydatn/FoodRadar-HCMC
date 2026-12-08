import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FeedbackContext } from './FeedbackContext'
import { useOverlayBack } from '../features/navigation/useOverlayBack'
import './Feedback.css'

const TOAST_ICONS = {
  success: '✓',
  error: '✕',
  warning: '!',
  info: 'i',
}

const DEFAULT_DURATIONS = {
  success: 3000,
  info: 3500,
  warning: 4500,
  error: 5000,
}

export function FeedbackProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [dialog, setDialog] = useState(null)
  const [dialogBusy, setDialogBusy] = useState(false)
  const [dialogError, setDialogError] = useState('')

  const toastTimersRef = useRef(new Map())
  const toastIdRef = useRef(0)
  const dialogRef = useRef(null)
  const previousFocusRef = useRef(null)

  const dismissToast = useCallback((id) => {
    const timer = toastTimersRef.current.get(id)
    if (timer) {
      window.clearTimeout(timer)
      toastTimersRef.current.delete(id)
    }
    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])

  const pushToast = useCallback(
    (type, text, options = {}) => {
      const normalizedText = String(text || '').trim()
      if (!normalizedText) return null

      const id = ++toastIdRef.current
      const duration = options.persistent
        ? 0
        : (options.duration ?? DEFAULT_DURATIONS[type] ?? 3500)

      setToasts((current) => {
        const next = [...current, { id, type, text: normalizedText }]
        if (next.length > 3) {
          const removed = next.shift()
          if (removed) {
            const oldTimer = toastTimersRef.current.get(removed.id)
            if (oldTimer) {
              window.clearTimeout(oldTimer)
              toastTimersRef.current.delete(removed.id)
            }
          }
        }
        return next
      })

      if (duration > 0) {
        const timer = window.setTimeout(() => {
          dismissToast(id)
        }, duration)
        toastTimersRef.current.set(id, timer)
      }

      return id
    },
    [dismissToast]
  )

  useEffect(() => {
    const timers = toastTimersRef.current
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer))
      timers.clear()
    }
  }, [])

  const toast = useMemo(
    () => ({
      success: (text, options) => pushToast('success', text, options),
      error: (text, options) => pushToast('error', text, options),
      warning: (text, options) => pushToast('warning', text, options),
      info: (text, options) => pushToast('info', text, options),
      dismiss: dismissToast,
    }),
    [pushToast, dismissToast]
  )

  const closeDialog = useCallback(() => {
    setDialog(null)
    setDialogBusy(false)
    setDialogError('')

    const prev = previousFocusRef.current
    previousFocusRef.current = null
    if (prev && typeof prev.focus === 'function') {
      requestAnimationFrame(() => prev.focus())
    }
  }, [])

  const confirm = useCallback((options) => {
    previousFocusRef.current = document.activeElement
    setDialogError('')
    setDialogBusy(false)
    setDialog({
      title: options.title || '',
      message: options.message || '',
      confirmText: options.confirmText || 'Xác nhận',
      cancelText: options.cancelText || 'Hủy',
      tone: options.tone === 'danger' ? 'danger' : 'default',
      onConfirm: options.onConfirm,
      onCancel: options.onCancel,
    })
  }, [])

  const handleCancel = useCallback(() => {
    if (dialogBusy || !dialog) return
    dialog.onCancel?.()
    closeDialog()
  }, [dialog, dialogBusy, closeDialog])

  const handleConfirm = useCallback(async () => {
    if (dialogBusy || !dialog) return

    if (!dialog.onConfirm) {
      closeDialog()
      return
    }

    setDialogBusy(true)
    setDialogError('')

    try {
      await dialog.onConfirm()
      closeDialog()
    } catch (err) {
      setDialogError(err?.message || 'Thao tác thất bại. Vui lòng thử lại.')
      setDialogBusy(false)
    }
  }, [dialog, dialogBusy, closeDialog])

  useEffect(() => {
    if (!dialog) return undefined

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    requestAnimationFrame(() => {
      dialogRef.current?.focus()
    })

    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !dialogBusy) {
        event.preventDefault()
        handleCancel()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [dialog, dialogBusy, handleCancel])

  useOverlayBack(Boolean(dialog) && !dialogBusy, handleCancel, 'confirm')

  const value = useMemo(() => ({ confirm, toast }), [confirm, toast])

  return (
    <FeedbackContext.Provider value={value}>
      {children}

      {dialog && (
        <div className="fr-confirm-backdrop" role="presentation">
          <section
            ref={dialogRef}
            className="fr-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={dialog.title ? 'fr-confirm-title' : undefined}
            aria-describedby="fr-confirm-message"
            tabIndex={-1}
          >
            {dialog.title && (
              <h2 id="fr-confirm-title" className="fr-confirm-title">
                {dialog.title}
              </h2>
            )}
            <p id="fr-confirm-message" className="fr-confirm-message">
              {dialog.message}
            </p>
            {dialogError && (
              <div className="fr-confirm-error" role="alert">
                {dialogError}
              </div>
            )}
            <div className="fr-confirm-actions">
              <button
                type="button"
                className="fr-confirm-button is-cancel"
                onClick={handleCancel}
                disabled={dialogBusy}
              >
                {dialog.cancelText}
              </button>
              <button
                type="button"
                className={`fr-confirm-button ${
                  dialog.tone === 'danger' ? 'is-danger' : 'is-confirm'
                }`}
                onClick={handleConfirm}
                disabled={dialogBusy}
              >
                {dialogBusy ? 'Đang xử lý...' : dialog.confirmText}
              </button>
            </div>
          </section>
        </div>
      )}

      {toasts.length > 0 && (
        <div
          className="fr-toast-region"
          aria-live="polite"
          aria-atomic="false"
        >
          {toasts.map((item) => (
            <div
              key={item.id}
              className={`fr-toast is-${item.type}`}
              role={item.type === 'error' ? 'alert' : 'status'}
            >
              <span className="fr-toast-icon" aria-hidden="true">
                {TOAST_ICONS[item.type] || 'i'}
              </span>
              <span className="fr-toast-text">{item.text}</span>
              <button
                type="button"
                className="fr-toast-close"
                onClick={() => dismissToast(item.id)}
                aria-label="Đóng thông báo"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </FeedbackContext.Provider>
  )
}
