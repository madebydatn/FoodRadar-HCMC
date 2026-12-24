// TẠM THỜI: bảng đếm sự kiện bản đồ, chỉ bật khi URL có ?debug=map. Xóa sau khi điều tra xong.
const stats = {}
let panel = null

const FLAG = 'foodradar_debug_map'

export function isMapDebug() {
  if (typeof window === 'undefined') return false
  if (/[?&]debug=map\b/.test(window.location.search)) return true
  try { return window.localStorage.getItem(FLAG) === '1' } catch { return false }
}

// Chạm 5 lần liên tiếp vào góc trên-trái màn hình (vùng 70x70px) để bật/tắt debug trong PWA.
if (typeof window !== 'undefined') {
  let taps = []
  window.addEventListener('touchend', (e) => {
    const t = e.changedTouches?.[0]
    if (!t || t.clientX > 70 || t.clientY > 70) { taps = []; return }
    const now = Date.now()
    taps = taps.filter((x) => now - x < 2500).concat(now)
    if (taps.length >= 5) {
      taps = []
      try {
        if (window.localStorage.getItem(FLAG) === '1') window.localStorage.removeItem(FLAG)
        else window.localStorage.setItem(FLAG, '1')
      } catch { /* bỏ qua */ }
      window.location.reload()
    }
  }, { passive: true })
}

const LOG_KEY = 'foodradar_debug_log'
let prevLog = []
let navType = ''

function readLog() {
  try { return JSON.parse(window.localStorage.getItem(LOG_KEY) || '[]') } catch { return [] }
}

// Nhật ký sống sót qua lần tải lại trang: dùng để biết điều gì xảy ra ngay trước khi reload.
export function plog(msg) {
  if (!isMapDebug()) return
  const log = readLog()
  log.push(`${new Date().toISOString().slice(14, 23)} ${msg} h=${window.history.length}`)
  try { window.localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(-14))) } catch { /* bỏ qua */ }
}

function render() {
  if (!panel) return
  panel.textContent =
    `nav:${navType}\n` +
    Object.entries(stats).map(([k, v]) => `${k}: ${v}`).join('\n') +
    '\n--- log trước đó ---\n' + prevLog.slice(-10).join('\n')
}

if (isMapDebug()) {
  navType = performance.getEntriesByType?.('navigation')?.[0]?.type || '?'
  prevLog = readLog()
  window.localStorage.setItem(LOG_KEY, '[]')
  plog(`LOAD ${navType}`)
  for (const m of ['pushState', 'replaceState', 'back', 'forward', 'go']) {
    const orig = window.history[m].bind(window.history)
    window.history[m] = (...a) => { plog(`history.${m}`); return orig(...a) }
  }
  for (const n of ['popstate', 'pagehide', 'beforeunload', 'pageshow', 'blur', 'focus']) {
    window.addEventListener(n, (e) => plog(`${n}${e.persisted ? '(bf)' : ''}`))
  }
  document.addEventListener('visibilitychange', () => plog(`vis.${document.hidden ? 'hidden' : 'visible'}`))
}

export function dbg(name) {
  if (!isMapDebug()) return
  stats[name] = (stats[name] || 0) + 1
  if (!panel) {
    panel = document.createElement('pre')
    panel.style.cssText =
      'position:fixed;left:4px;bottom:60px;z-index:99999;margin:0;padding:4px 6px;' +
      'font:10px/1.25 monospace;color:#0f0;background:rgba(0,0,0,.75);pointer-events:none;max-width:60vw'
    document.body.appendChild(panel)
  }
  render()
}

export function attachWindowDebug() {
  if (!isMapDebug()) return () => {}
  const names = ['focus', 'blur', 'pageshow', 'pagehide', 'resize', 'popstate', 'online']
  const handlers = names.map((n) => {
    const h = () => dbg(`win.${n}`)
    window.addEventListener(n, h)
    return [n, h]
  })
  const vis = () => dbg(`visibility.${document.hidden ? 'hidden' : 'visible'}`)
  document.addEventListener('visibilitychange', vis)
  return () => {
    handlers.forEach(([n, h]) => window.removeEventListener(n, h))
    document.removeEventListener('visibilitychange', vis)
  }
}
