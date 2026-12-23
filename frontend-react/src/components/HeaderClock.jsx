import { memo, useEffect, useRef, useState } from 'react'
import {
  formatVietnamClockHHmm,
  formatVietnamDate,
  getMsUntilNextMinute,
  getVietnamMinuteKey,
} from '../features/navigation/pwaLifecycle'

function HeaderClock() {
  const [now, setNow] = useState(() => new Date())
  const lastMinuteKeyRef = useRef(getVietnamMinuteKey(now))
  const timerRef = useRef(null)

  useEffect(() => {
    const clearScheduled = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }

    const syncClock = () => {
      const current = new Date()
      const minuteKey = getVietnamMinuteKey(current)
      if (minuteKey !== lastMinuteKeyRef.current) {
        lastMinuteKeyRef.current = minuteKey
        setNow(current)
      }
      return current
    }

    const scheduleNextMinute = () => {
      clearScheduled()
      if (document.hidden) return
      const current = syncClock()
      const delay = getMsUntilNextMinute(current)
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        scheduleNextMinute()
      }, delay)
    }

    const handleVisibility = () => {
      if (document.hidden) {
        clearScheduled()
      } else {
        scheduleNextMinute()
      }
    }

    const handleForeground = () => {
      if (!document.hidden) {
        scheduleNextMinute()
      }
    }

    scheduleNextMinute()
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('pageshow', handleForeground)
    window.addEventListener('focus', handleForeground)
    window.addEventListener('online', handleForeground)

    return () => {
      clearScheduled()
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('pageshow', handleForeground)
      window.removeEventListener('focus', handleForeground)
      window.removeEventListener('online', handleForeground)
    }
  }, [])

  const clockText = formatVietnamClockHHmm(now)
  const dateText = formatVietnamDate(now)

  return (
    <div className="header-clock">
      <span className="clock-icon">🕒</span>
      <div className="clock-info">
        <strong className="clock-time">{clockText}</strong>
        <span className="clock-date">{dateText}</span>
      </div>
    </div>
  )
}

export default memo(HeaderClock)
