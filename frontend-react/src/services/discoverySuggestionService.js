
const API_BASE = String(
  import.meta.env.VITE_MILEAGE_API_URL || ''
).replace(/\/+$/, '')

// Đổi phiên bản cache để loại bỏ gợi ý danh mục cũ
const CACHE_KEY = 'foodradar-discovery-suggestions-v2'
const CACHE_TTL = 12 * 60 * 60 * 1000

function normalize(value) {
  return String(value || '').trim().toLocaleLowerCase('vi')
}

function getFallback(terms) {
  return [...terms]
    .sort((a, b) => {
      const scoreDifference =
        Number(b.score || 0) - Number(a.score || 0)

      if (scoreDifference !== 0) return scoreDifference

      return Number(b.count || 0) - Number(a.count || 0)
    })
    .slice(0, 6)
    .map((item) => item.value)
}

function createResult(suggestions, source) {
  return { suggestions, source }
}

export async function getDiscoverySuggestions(
  terms,
  regionKey = 'hcmc-citywide'
) {
  if (!Array.isArray(terms) || terms.length < 6) {
    return createResult([], 'fallback')
  }

  const fingerprint = JSON.stringify({
    regionKey,
    terms: terms
      .map((item) => ({
        value: normalize(item.value),
        type: item.type,
        count: item.count,
        totalReviews: item.totalReviews,
        averageRating: item.averageRating,
        openRatio: item.openRatio,
        score: item.score,
      }))
      .sort((a, b) => a.value.localeCompare(b.value, 'vi')),
  })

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
      // Cache cũ chỉ được lưu sau khi Gemini trả kết quả hợp lệ
      return createResult(
        cached.suggestions,
        cached.source || 'gemini'
      )
    }
  } catch {
    // Bỏ qua cache lỗi
  }

  const fallback = getFallback(terms)

  // Chưa cấu hình API: dùng gợi ý dự phòng
  if (!API_BASE) {
    return createResult(fallback, 'fallback')
  }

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
      terms.map((item) => normalize(item.value))
    )

    const selected = new Set(
      suggestions.map(normalize)
    )

    if (
      selected.size !== 6 ||
      suggestions.some(
        (item) => !allowed.has(normalize(item))
      )
    ) {
      throw new Error('Từ khóa trả về không hợp lệ')
    }

    // Chỉ lưu kết quả Gemini hợp lệ vào cache
    try {
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({
          fingerprint,
          suggestions,
          source: 'gemini',
          expiresAt: Date.now() + CACHE_TTL,
        })
      )
    } catch {
      // Không ảnh hưởng nếu trình duyệt không cho lưu cache
    }

    return createResult(suggestions, 'gemini')
  } catch (error) {
    console.error('Discovery suggestions error:', error)

    // Gemini/API lỗi hoặc hết quota: chuyển sang gợi ý dự phòng
    return createResult(fallback, 'fallback')
  }
}
