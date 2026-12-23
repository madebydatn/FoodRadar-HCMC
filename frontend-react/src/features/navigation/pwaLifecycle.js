const UI_STATE_STORAGE_KEY = 'foodradar_ui_state_v1'
const VALID_STATUS_FILTERS = new Set(['all', 'open', 'closed', 'unknown'])
const VALID_HEAT_MODES = new Set(['density', 'demand'])

export function getMsUntilNextMinute(now = new Date()) {
  const seconds = now.getSeconds()
  const ms = now.getMilliseconds()
  const remaining = (60 - seconds) * 1000 - ms
  return Math.max(20, remaining + 20)
}

export function formatVietnamClockHHmm(date = new Date()) {
  return date.toLocaleTimeString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

export function formatVietnamDate(date = new Date()) {
  return date.toLocaleDateString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export function getVietnamMinuteKey(date = new Date()) {
  return `${formatVietnamDate(date)} ${formatVietnamClockHHmm(date)}`
}

export function shouldRefreshStatus(lastUpdatedMs, nowMs = Date.now(), intervalMs = 60_000) {
  if (!Number.isFinite(lastUpdatedMs) || !Number.isFinite(nowMs)) return true
  if (nowMs - lastUpdatedMs >= intervalMs) return true
  return getVietnamMinuteKey(new Date(lastUpdatedMs)) !== getVietnamMinuteKey(new Date(nowMs))
}

function sanitizeUiState(raw) {
  if (!raw || typeof raw !== 'object') return {}
  const next = {}

  if (typeof raw.search === 'string') {
    next.search = raw.search.slice(0, 120)
  }
  if (VALID_STATUS_FILTERS.has(raw.status)) {
    next.status = raw.status
  }
  if (typeof raw.selectedRestaurantId === 'string') {
    next.selectedRestaurantId = raw.selectedRestaurantId.slice(0, 120)
  }
  if (
    raw.mapCenter &&
    typeof raw.mapCenter === 'object' &&
    Number.isFinite(Number(raw.mapCenter.lat)) &&
    Number.isFinite(Number(raw.mapCenter.lng)) &&
    Math.abs(Number(raw.mapCenter.lat)) <= 90 &&
    Math.abs(Number(raw.mapCenter.lng)) <= 180
  ) {
    next.mapCenter = {
      lat: Number(raw.mapCenter.lat),
      lng: Number(raw.mapCenter.lng),
    }
  }
  if (Number.isFinite(Number(raw.mapZoom)) && Number(raw.mapZoom) >= 1 && Number(raw.mapZoom) <= 22) {
    next.mapZoom = Number(raw.mapZoom)
  }
  if (typeof raw.showHeatmap === 'boolean') {
    next.showHeatmap = raw.showHeatmap
  }
  if (VALID_HEAT_MODES.has(raw.heatMode)) {
    next.heatMode = raw.heatMode
  }

  return next
}

export function loadPersistedUiState(storage = typeof window !== 'undefined' ? window.localStorage : null) {
  if (!storage) return {}
  try {
    const raw = storage.getItem(UI_STATE_STORAGE_KEY)
    if (!raw) return {}
    return sanitizeUiState(JSON.parse(raw))
  } catch {
    return {}
  }
}

export function savePersistedUiState(
  patch,
  storage = typeof window !== 'undefined' ? window.localStorage : null,
) {
  if (!storage || !patch || typeof patch !== 'object') return false
  try {
    const current = loadPersistedUiState(storage)
    const sanitizedPatch = sanitizeUiState(patch)
    const merged = sanitizeUiState({ ...current, ...sanitizedPatch })
    storage.setItem(UI_STATE_STORAGE_KEY, JSON.stringify(merged))
    return true
  } catch {
    return false
  }
}
