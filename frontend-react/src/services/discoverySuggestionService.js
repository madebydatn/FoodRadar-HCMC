
const API_BASE = String(
  import.meta.env.VITE_MILEAGE_API_URL || ''
).replace(/\/+$/, '')

const CACHE_KEY = 'foodradar-discovery-suggestions-v1'
const CACHE_TTL = 12 * 60 * 60 * 1000

function normalize(value) {
  return String(value || '').trim().toLocaleLowerCase('vi')
}

export async function getDiscoverySuggestions(terms) {
  if (!Array.isArray(terms) || terms.length < 6) {
    return []
  }

  const fingerprint = JSON.stringify(
    terms
      .map(item => ({
        value: normalize(item.value),
        count: item.count,
      }))
      .sort((a, b) => a.value.localeCompare(b.value, 'vi'))
  )

  // Kiểm tra cache 12 giờ
  try {
    const cached = JSON.parse(
      localStorage.getItem(CACHE_KEY) || 'null'
    )

    if (
      cached &&
      cached.fingerprint === fingerprint &&
      cached.expiresAt > Date.now() &&
      Array.isArray(cached.suggestions) &&
      cached.suggestions.length === 6
    ) {
      return cached.suggestions
    }
  } catch {
    // Bỏ qua cache lỗi
  }

  // Fallback nếu không kết nối được API
  const fallback = [...terms]
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)
    .map(item => item.value)

  if (!API_BASE) return fallback

  try {
    const response = await fetch(
      `${API_BASE}/discovery/suggestions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ terms }),
      }
    )

    if (!response.ok) {
      throw new Error(`API error ${response.status}`)
    }

    const data = await response.json()
    const suggestions = data.suggestions

    if (
      !Array.isArray(suggestions) ||
      suggestions.length !== 6
    ) {
      throw new Error('Danh sách gợi ý không hợp lệ')
    }

    const allowed = new Set(
      terms.map(item => normalize(item.value))
    )

    const selected = new Set(
      suggestions.map(normalize)
    )

    if (
      selected.size !== 6 ||
      suggestions.some(item => !allowed.has(normalize(item)))
    ) {
      throw new Error('Từ khóa trả về không hợp lệ')
    }

    try {
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({
          fingerprint,
          suggestions,
          expiresAt: Date.now() + CACHE_TTL,
        })
      )
    } catch {
      // Không ảnh hưởng nếu trình duyệt không cho lưu cache
    }

    return suggestions
  } catch (error) {
    console.error('Discovery suggestions error:', error)
    return fallback
  }
}
