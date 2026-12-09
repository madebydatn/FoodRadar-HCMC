import { handleDashboardDemand, handleDashboardSummary } from './dashboard.js'

const PASSWORD_ITERATIONS = 100000
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7
const MAX_KM = 10000000

const FUEL_API_URL =
  'https://xangdau.nhatkhanhtech.com/api/fuel-prices/giaxanghomnay'

const FUEL_TYPES = [
  'Dầu hỏa 2-K',
  'DO 0,001S Mức 5',
  'DO 0,05S Mức 2',
  'Xăng E10 RON 95 Mức 3',
  'Xăng E10 RON 95 Mức 5',
  'Xăng E5 RON 92 Mức 2',
]

function validVehicle(body) {
  return (
    body &&
    FUEL_TYPES.includes(body.fuel_type) &&
    typeof body.fuel_efficiency === 'number' &&
    Number.isFinite(body.fuel_efficiency) &&
    body.fuel_efficiency > 0
  )
}

async function signFuelQuote(env, payload) {
  if (!env.FUEL_QUOTE_SECRET) {
    throw new Error('Chưa cấu hình FUEL_QUOTE_SECRET.')
  }

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.FUEL_QUOTE_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )

  const encoded = bytesToBase64Url(
    new TextEncoder().encode(JSON.stringify(payload))
  )

  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(encoded)
  )

  return `${encoded}.${bytesToBase64Url(new Uint8Array(signature))}`
}

async function verifyFuelQuote(env, token) {
  if (!env.FUEL_QUOTE_SECRET || typeof token !== 'string') return null

  const parts = token.split('.')
  if (parts.length !== 2) return null

  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(env.FUEL_QUOTE_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    )

    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      base64UrlToBytes(parts[1]),
      new TextEncoder().encode(parts[0])
    )

    if (!valid) return null

    const payload = JSON.parse(
      new TextDecoder().decode(base64UrlToBytes(parts[0]))
    )

    if (Number(payload.exp) <= nowSeconds()) return null

    return payload
  } catch {
    return null
  }
}

async function fetchFuelPrice(fuelType) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)

  try {
    const response = await fetch(FUEL_API_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new Error(`API giá nhiên liệu trả HTTP ${response.status}.`)
    }

    const data = await response.json()

    if (
      data?.success !== true ||
      data?.status !== 'ok' ||
      data?.meta?.isStale === true ||
      data?.meta?.blockedByProtection === true ||
      !Array.isArray(data?.data)
    ) {
      throw new Error('Dữ liệu giá nhiên liệu không hợp lệ hoặc đã cũ.')
    }

    const item = data.data.find(
      (entry) => entry?.name === fuelType
    )

    if (!item || item.unit !== 'VND/lít') {
      throw new Error('Không tìm thấy loại nhiên liệu phù hợp trong API.')
    }

    const price = Number(item.region1)

    if (!Number.isFinite(price) || price <= 0) {
      throw new Error('Giá nhiên liệu Vùng 1 không hợp lệ.')
    }

    return price
  } finally {
    clearTimeout(timeout)
  }
}

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  })

const fail = (message, status = 400) => json({ error: message }, status)
const nowIso = () => new Date().toISOString()
const nowSeconds = () => Math.floor(Date.now() / 1000)
const makeId = () => crypto.randomUUID()

function bytesToBase64Url(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlToBytes(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0))
}

async function sha256(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return bytesToBase64Url(new Uint8Array(digest))
}

async function hashPassword(password, salt, iterations = PASSWORD_ITERATIONS) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: base64UrlToBytes(salt), iterations },
    key,
    256
  )
  return bytesToBase64Url(new Uint8Array(bits))
}

function constantTimeEqual(left, right) {
  const a = new TextEncoder().encode(String(left ?? ''))
  const b = new TextEncoder().encode(String(right ?? ''))
  if (a.length !== b.length) return false
  let mismatch = 0
  for (let i = 0; i < a.length; i += 1) mismatch |= a[i] ^ b[i]
  return mismatch === 0
}

function validUsername(username) {
  return typeof username === 'string' && /^[a-zA-Z0-9._-]{3,24}$/.test(username)
}

function validPassword(password) {
  return typeof password === 'string' && password.length >= 8 && password.length <= 128
}

function validKm(value) {
  if (typeof value !== 'number') return false
  return Number.isFinite(value) && value >= 0 && value <= MAX_KM && Math.abs(value * 10 - Math.round(value * 10)) < 1e-7
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    status: user.status,
    created_at: user.created_at,
  }
}

function getAllowedOrigins(env) {
  return String(env.FRONTEND_ORIGINS || 'https://madebydatn.github.io')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || ''
  const allowed = getAllowedOrigins(env)
  const headers = {
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Bootstrap-Secret',
    'Access-Control-Max-Age': '86400',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  }
  if (allowed.includes(origin)) headers['Access-Control-Allow-Origin'] = origin
  return headers
}

async function readJson(request) {
  try {
    return await request.json()
  } catch {
    return null
  }
}

async function rateLimit(env, key, limit = 10, windowSeconds = 60) {
  const now = nowSeconds()
  const row = await env.DB.prepare(`
    INSERT INTO rate_limits (bucket_key, window_start, attempts)
    VALUES (?, ?, 1)
    ON CONFLICT(bucket_key) DO UPDATE SET
      attempts = CASE
        WHEN rate_limits.window_start <= ? THEN 1
        ELSE rate_limits.attempts + 1
      END,
      window_start = CASE
        WHEN rate_limits.window_start <= ? THEN excluded.window_start
        ELSE rate_limits.window_start
      END
    RETURNING attempts
  `).bind(key, now, now - windowSeconds, now - windowSeconds).first()
  return Number(row?.attempts || 0) <= limit
}


function normalizeSuggestion(value) {
  return String(value || '')
    .trim()
    .toLocaleLowerCase('vi')
}


async function handleDiscoverySuggestions(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown'

  // Giữ nguyên giới hạn: 10 yêu cầu / 600 giây
  if (!(await rateLimit(env, `suggestions:${ip}`, 10, 600))) {
    return fail('Bạn đã yêu cầu gợi ý quá nhiều lần. Vui lòng thử lại sau.', 429)
  }

  const body = await readJson(request)
  const inputTerms = body?.terms

  if (!Array.isArray(inputTerms)) {
    return fail('Danh sách địa điểm không hợp lệ.')
  }

  // Chỉ nhận dữ liệu tổng hợp hợp lệ từ frontend
  const terms = inputTerms
    .filter((item) => {
      return (
        typeof item?.value === 'string' &&
        item.value.trim().length > 0 &&
        item.value.trim().length <= 60 &&
        ['street', 'area'].includes(item.type)
      )
    })
    .map((item) => ({
      value: item.value.trim(),
      type: item.type,
      count: Math.max(
        0,
        Math.min(100000, Number(item.count) || 0)
      ),
      totalReviews: Math.max(
        0,
        Math.min(1000000000, Number(item.totalReviews) || 0)
      ),
      averageRating: Math.max(
        0,
        Math.min(5, Number(item.averageRating) || 0)
      ),
      openRatio: Math.max(
        0,
        Math.min(1, Number(item.openRatio) || 0)
      ),
      score: Math.max(
        0,
        Math.min(100, Number(item.score) || 0)
      ),
    }))
    .slice(0, 40)

  const uniqueTerms = [
    ...new Map(
      terms.map((item) => [
        normalizeSuggestion(item.value),
        item,
      ])
    ).values(),
  ]

  if (uniqueTerms.length < 6) {
    return fail('Cần ít nhất 6 địa điểm hợp lệ.')
  }

  // Fallback khi Gemini lỗi hoặc chưa cấu hình API
  const fallback = [...uniqueTerms]
    .sort((a, b) => {
      const scoreDifference = b.score - a.score

      if (scoreDifference !== 0) return scoreDifference

      return b.count - a.count
    })
    .slice(0, 6)
    .map((item) => item.value)

  if (!env.GEMINI_API_KEY || !env.GEMINI_MODEL) {
    return json({
      suggestions: fallback,
      source: 'fallback',
    })
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15000)

  try {
    const prompt = `
Bạn là trợ lý khám phá nhà hàng tại TP.HCM.

Nhiệm vụ:
Chọn chính xác 6 địa điểm đáng khám phá nhất từ danh sách dữ liệu được cung cấp.

Danh sách bao gồm:
- street: tên đường
- area: địa danh, khu dân cư hoặc địa điểm có tên riêng,
  ví dụ Xóm Chiếu.

Lưu ý:
- Không xem phường, quận, huyện, thành phố là ứng viên.
- Không tự suy diễn địa danh từ thông tin hành chính.
- Chỉ lựa chọn tên địa điểm được cung cấp.

Các chỉ số:
- count: số lượng nhà hàng trong nhóm
- totalReviews: tổng lượt đánh giá
- averageRating: điểm đánh giá trung bình có trọng số lượt review
- openRatio: tỷ lệ hoạt động, trong đó trạng thái chưa rõ được tính 50%
- score: điểm tổng hợp từ 4 tiêu chí

Trọng số điểm tổng hợp:
- Lượt đánh giá: 30%
- Chất lượng đánh giá: 30%
- Mật độ nhà hàng: 30%
- Tình trạng hoạt động: 10%

Quy tắc lựa chọn:
- Chỉ chọn địa điểm có trong danh sách.
- Không tự tạo hoặc sửa tên địa điểm.
- Không chọn trùng tên.
- Ưu tiên score cao.
- Cân nhắc cả đường phố và khu vực.
- Nếu các lựa chọn có điểm gần nhau, ưu tiên danh sách đa dạng giữa street và area.
- Không cần giải thích.
- Chỉ trả về JSON theo cấu trúc:
{"suggestions":["địa điểm 1","địa điểm 2","địa điểm 3","địa điểm 4","địa điểm 5","địa điểm 6"]}

Dữ liệu:
${JSON.stringify(uniqueTerms)}
`

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: {
                suggestions: {
                  type: 'ARRAY',
                  items: { type: 'STRING' },
                },
              },
              required: ['suggestions'],
            },
          },
        }),
        signal: controller.signal,
      }
    )

    if (!response.ok) {
      throw new Error(`Gemini API HTTP ${response.status}`)
    }

    const result = await response.json()
    const responseText = result?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || '')
      .join('')

    const parsed = JSON.parse(responseText || '{}')
    const selected = parsed?.suggestions

    if (!Array.isArray(selected) || selected.length !== 6) {
      throw new Error('Gemini trả kết quả không hợp lệ.')
    }

    // Chỉ chấp nhận đúng tên trong danh sách frontend gửi lên
    const allowed = new Map(
      uniqueTerms.map((item) => [
        normalizeSuggestion(item.value),
        item.value,
      ])
    )

    const validated = []
    const seen = new Set()

    for (const value of selected) {
      const normalized = normalizeSuggestion(value)

      if (!allowed.has(normalized) || seen.has(normalized)) {
        throw new Error('Gemini trả địa điểm ngoài danh sách hoặc bị trùng.')
      }

      seen.add(normalized)
      validated.push(allowed.get(normalized))
    }

    return json({
      suggestions: validated,
      source: 'gemini',
    })
  } catch (error) {
    console.error('Gemini suggestions error:', error.message)

    return json({
      suggestions: fallback,
      source: 'fallback',
    })
  } finally {
    clearTimeout(timeout)
  }
}

async function createSession(env, user, request) {
  const tokenBytes = crypto.getRandomValues(new Uint8Array(32))
  const token = bytesToBase64Url(tokenBytes)
  const tokenHash = await sha256(token)
  const now = nowSeconds()
  await env.DB.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at, ip_address, user_agent)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).bind(
    makeId(), user.id, tokenHash, now, now + SESSION_TTL_SECONDS,
    request.headers.get('CF-Connecting-IP') || null,
    (request.headers.get('User-Agent') || '').slice(0, 300)
  ).run()
  return token
}

async function getAuth(request, env) {
  const authorization = request.headers.get('Authorization') || ''
  const match = authorization.match(/^Bearer\s+([A-Za-z0-9_-]{30,})$/)
  if (!match) return null
  const tokenHash = await sha256(match[1])
  const row = await env.DB.prepare(`
    SELECT
      s.id AS session_id, s.expires_at, s.revoked_at,
      u.id, u.username, u.role, u.status, u.created_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
    LIMIT 1
  `).bind(tokenHash).first()
  if (!row || row.revoked_at || Number(row.expires_at) <= nowSeconds() || row.status !== 'active') {
    return null
  }
  return { sessionId: row.session_id, user: row }
}

const DEMAND_GRID_SIZE = 0.0005

async function handleDemandHeatmap(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
  if (!(await rateLimit(env, `demand-heatmap:${ip}`, 60, 60))) {
    return fail('Bạn đã tải bản đồ nhiệt quá nhiều lần. Vui lòng thử lại sau.', 429)
  }

  const result = await env.DB.prepare(`
    SELECT
      cell_lat AS lat,
      cell_lng AS lng,
      COUNT(*) AS count
    FROM order_location_reports
    GROUP BY cell_lat, cell_lng
    ORDER BY count DESC
  `).all()

  const rows = result?.results || []
  const points = rows.map((row) => ({
    lat: Number(row.lat),
    lng: Number(row.lng),
    count: Number(row.count) || 0,
  }))
  const totalOrders = points.reduce((sum, item) => sum + item.count, 0)

  return json({
    points,
    total_orders: totalOrders,
    total_cells: points.length,
  })
}

async function handleCreateOrderLocation(request, env, auth) {
  if (!(await rateLimit(env, `order-location:${auth.user.id}`, 4, 60))) {
    return fail('Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.', 429)
  }

  const body = await readJson(request)
  const latitude = body?.latitude
  const longitude = body?.longitude
  const accuracyM = body?.accuracy_m

  if (
    typeof latitude !== 'number' ||
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90
  ) {
    return fail('Vĩ độ GPS không hợp lệ.')
  }

  if (
    typeof longitude !== 'number' ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    return fail('Kinh độ GPS không hợp lệ.')
  }

  if (
    typeof accuracyM !== 'number' ||
    !Number.isFinite(accuracyM) ||
    accuracyM <= 0 ||
    accuracyM > 1000
  ) {
    return fail('Độ chính xác GPS phải lớn hơn 0 và không vượt quá 1000 mét.')
  }

  const cellLat = Math.round(latitude / DEMAND_GRID_SIZE) * DEMAND_GRID_SIZE
  const cellLng = Math.round(longitude / DEMAND_GRID_SIZE) * DEMAND_GRID_SIZE

  await env.DB.prepare(`
    INSERT INTO order_location_reports (id, user_id, cell_lat, cell_lng, accuracy_m, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(makeId(), auth.user.id, cellLat, cellLng, accuracyM, nowIso()).run()

  return json({
    success: true,
    message: 'Đã ghi nhận vị trí nhận đơn.',
  }, 201)
}

async function requireAuth(request, env) {
  const auth = await getAuth(request, env)
  if (!auth) return { response: fail('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.', 401) }
  return { auth }
}

function requireAdmin(auth) {
  return auth.user.role === 'admin' ? null : fail('Bạn không có quyền thực hiện thao tác này.', 403)
}

async function writeAudit(env, actorId, action, targetId, details = {}) {
  await env.DB.prepare(`
    INSERT INTO audit_logs (id, actor_user_id, action, target_user_id, details_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(makeId(), actorId, action, targetId || null, JSON.stringify(details), nowIso()).run()
}

async function handleBootstrap(request, env) {
  if (!env.BOOTSTRAP_SECRET) return fail('Chưa cấu hình BOOTSTRAP_SECRET.', 503)
  const supplied = request.headers.get('X-Bootstrap-Secret') || ''
  if (!constantTimeEqual(supplied, env.BOOTSTRAP_SECRET)) return fail('Thông tin khởi tạo không hợp lệ.', 403)

  const body = await readJson(request)
  const username = String(body?.username || '').trim()
  const password = body?.password
  if (!validUsername(username)) return fail('Username phải có 3–24 ký tự: chữ, số, dấu chấm, gạch dưới hoặc gạch ngang.')
  if (!validPassword(password)) return fail('Mật khẩu phải có từ 8 đến 128 ký tự.')

  const existing = await env.DB.prepare("SELECT COUNT(*) AS total FROM users WHERE role = 'admin'").first()
  if (Number(existing?.total || 0) > 0) return fail('Admin đã được khởi tạo. Endpoint này không thể dùng lại.', 409)

  const id = makeId()
  const salt = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16)))
  const passwordHash = await hashPassword(password, salt)
  const createdAt = nowIso()
  try {
    const inserted = await env.DB.prepare(`
      INSERT INTO users (id, username, password_salt, password_hash, password_iterations, role, status, created_at, updated_at)
      SELECT ?, ?, ?, ?, ?, 'admin', 'active', ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin')
    `).bind(id, username, salt, passwordHash, PASSWORD_ITERATIONS, createdAt, createdAt).run()
    if (!inserted.meta?.changes) return fail('Admin đã được khởi tạo. Endpoint này không thể dùng lại.', 409)
  } catch {
    return fail('Không thể tạo admin. Username có thể đã tồn tại.', 409)
  }
  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first()
  const token = await createSession(env, user, request)
  return json({ token, user: publicUser(user) }, 201)
}

async function handleRegister(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
  if (!(await rateLimit(env, `register:${ip}`, 6, 3600))) return fail('Bạn đã đăng ký quá nhiều lần. Vui lòng thử lại sau.', 429)
  const body = await readJson(request)
  const username = String(body?.username || '').trim()
  const password = body?.password
  if (!validUsername(username)) return fail('Username phải có 3–24 ký tự: chữ, số, dấu chấm, gạch dưới hoặc gạch ngang.')
  if (!validPassword(password)) return fail('Mật khẩu phải có từ 8 đến 128 ký tự.')

  const id = makeId()
  const salt = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16)))
  const passwordHash = await hashPassword(password, salt)
  const createdAt = nowIso()
  try {
    await env.DB.prepare(`
      INSERT INTO users (id, username, password_salt, password_hash, password_iterations, role, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'user', 'active', ?, ?)
    `).bind(id, username, salt, passwordHash, PASSWORD_ITERATIONS, createdAt, createdAt).run()
  } catch {
    return fail('Username đã được sử dụng.', 409)
  }
  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first()
  const token = await createSession(env, user, request)
  return json({ token, user: publicUser(user) }, 201)
}

async function handleLogin(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
  if (!(await rateLimit(env, `login:${ip}`, 12, 900))) return fail('Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau.', 429)
  const body = await readJson(request)
  const username = String(body?.username || '').trim()
  const password = body?.password
  if (!username || typeof password !== 'string') return fail('Vui lòng nhập username và mật khẩu.')

  const user = await env.DB.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE LIMIT 1').bind(username).first()
  if (!user || user.status !== 'active') return fail('Tên đăng nhập hoặc mật khẩu không chính xác.', 401)
  const passwordHash = await hashPassword(password, user.password_salt, Number(user.password_iterations))
  if (!constantTimeEqual(passwordHash, user.password_hash)) return fail('Tên đăng nhập hoặc mật khẩu không chính xác.', 401)

  const token = await createSession(env, user, request)
  return json({ token, user: publicUser(user) })
}

async function handleOwnShifts(env, user, url) {
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 100), 1), 200)
  const rows = await env.DB.prepare(`
    SELECT
      id, start_km, end_km, distance_km,
      started_at, ended_at, status, created_at,
      fuel_type, fuel_efficiency, fuel_price,
      fuel_consumed, fuel_cost, fuel_price_source, fuel_price_at
    FROM shifts
    WHERE user_id = ?
    ORDER BY started_at DESC
    LIMIT ?
  `).bind(user.id, limit).all()
  return json({ shifts: rows.results || [] })
}

async function handleLastCompletedShift(env, auth) {
  const shift = await env.DB.prepare(`
    SELECT end_km, ended_at
    FROM shifts
    WHERE user_id = ?
      AND status = 'completed'
      AND end_km IS NOT NULL
    ORDER BY ended_at DESC
    LIMIT 1
  `).bind(auth.user.id).first()

  return json({ last_shift: shift || null })
}

async function handleGetShiftOrders(env, auth, shiftId) {
  const shift = await env.DB.prepare(`
    SELECT id
    FROM shifts
    WHERE id = ? AND user_id = ?
    LIMIT 1
  `).bind(shiftId, auth.user.id).first()

  if (!shift) return fail('Không tìm thấy ca làm việc.', 404)

  const result = await env.DB.prepare(`
    SELECT id, shift_id, fare, bonus, tip, total_income, created_at
    FROM shift_orders
    WHERE shift_id = ?
    ORDER BY created_at ASC
  `).bind(shiftId).all()

  return json({ orders: result.results || [] })
}

function parseOrderAmounts(body) {
  const values = [body?.fare, body?.bonus, body?.tip]

  if (!values.every(value =>
    Number.isSafeInteger(value) && value >= 0
  )) {
    return { error: 'Tiền đơn hàng, thưởng và tiền tip phải là số nguyên không âm.' }
  }

  const [fare, bonus, tip] = values
  const totalIncome = fare + bonus + tip

  if (!Number.isSafeInteger(totalIncome)) {
    return { error: 'Tổng thu nhập vượt giới hạn cho phép.' }
  }

  return { fare, bonus, tip, totalIncome }
}

async function handleCreateShiftOrder(request, env, auth, shiftId) {
  const body = await readJson(request)
  const parsed = parseOrderAmounts(body)
  if (parsed.error) return fail(parsed.error)

  const { fare, bonus, tip, totalIncome } = parsed
  const id = makeId()
  const createdAt = nowIso()

  const result = await env.DB.prepare(`
    INSERT INTO shift_orders (
      id, shift_id, fare, bonus, tip, total_income, created_at
    )
    SELECT ?, id, ?, ?, ?, ?, ?
    FROM shifts
    WHERE id = ?
      AND user_id = ?
      AND status = 'active'
  `).bind(
    id,
    fare,
    bonus,
    tip,
    totalIncome,
    createdAt,
    shiftId,
    auth.user.id
  ).run()

  if (Number(result.meta?.changes || 0) === 0) {
    return fail('Ca không tồn tại hoặc đã kết thúc. Không thể thêm đơn.', 409)
  }

  const order = await env.DB.prepare(`
    SELECT id, shift_id, fare, bonus, tip, total_income, created_at
    FROM shift_orders
    WHERE id = ?
  `).bind(id).first()

  return json({ order }, 201)
}

async function handleUpdateShiftOrder(request, env, auth, orderId) {
  const body = await readJson(request)
  const parsed = parseOrderAmounts(body)
  if (parsed.error) return fail(parsed.error)

  const { fare, bonus, tip, totalIncome } = parsed

  const result = await env.DB.prepare(`
    UPDATE shift_orders
    SET fare = ?, bonus = ?, tip = ?, total_income = ?
    WHERE id = ?
      AND EXISTS (
        SELECT 1
        FROM shifts s
        WHERE s.id = shift_orders.shift_id
          AND s.user_id = ?
      )
  `).bind(fare, bonus, tip, totalIncome, orderId, auth.user.id).run()

  if (Number(result.meta?.changes || 0) === 0) {
    return fail('Đơn hàng không tồn tại hoặc bạn không có quyền cập nhật.', 404)
  }

  const order = await env.DB.prepare(`
    SELECT id, shift_id, fare, bonus, tip, total_income, created_at
    FROM shift_orders
    WHERE id = ?
  `).bind(orderId).first()

  return json({ order })
}

async function handleDeleteShiftOrder(env, auth, orderId) {
  const result = await env.DB.prepare(`
    DELETE FROM shift_orders
    WHERE id = ?
      AND EXISTS (
        SELECT 1
        FROM shifts s
        WHERE s.id = shift_orders.shift_id
          AND s.user_id = ?
      )
  `).bind(orderId, auth.user.id).run()

  if (Number(result.meta?.changes || 0) === 0) {
    return fail('Đơn hàng không tồn tại hoặc bạn không có quyền xóa.', 404)
  }

  return json({ success: true })
}

async function handleGetVehicle(env, auth) {
  const vehicle = await env.DB.prepare(`
    SELECT vehicle_name, fuel_type, fuel_efficiency
    FROM user_vehicles
    WHERE user_id = ?
    LIMIT 1
  `).bind(auth.user.id).first()

  return json({ vehicle: vehicle || null })
}

async function handleGetFuelPrice(url) {
  const fuelType = url.searchParams.get('fuel_type')
  if (!FUEL_TYPES.includes(fuelType)) {
    return fail('Loại nhiên liệu không hợp lệ.')
  }

  try {
    return json({
      fuel_type: fuelType,
      fuel_price: await fetchFuelPrice(fuelType),
      unit: 'VND/lít',
    })
  } catch (error) {
    console.error('Không thể tải giá nhiên liệu:', error)
    return fail(
      error instanceof Error
        ? error.message
        : 'Không thể tải giá nhiên liệu hiện tại.',
      503,
    )
  }
}

async function handleSaveVehicle(request, env, auth) {
  const body = await readJson(request)

  if (!validVehicle(body)) {
    return fail('Vui lòng chọn loại nhiên liệu và nhập mức tiêu hao hợp lệ lớn hơn 0.')
  }

  const vehicleName = String(body.vehicle_name || '').trim()

  if (vehicleName.length > 80) {
    return fail('Tên xe không được vượt quá 80 ký tự.')
  }

  const now = nowIso()

  await env.DB.prepare(`
    INSERT INTO user_vehicles (
      user_id, vehicle_name, fuel_type, fuel_efficiency,
      created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      vehicle_name = excluded.vehicle_name,
      fuel_type = excluded.fuel_type,
      fuel_efficiency = excluded.fuel_efficiency,
      updated_at = excluded.updated_at
  `).bind(
    auth.user.id,
    vehicleName || null,
    body.fuel_type,
    body.fuel_efficiency,
    now,
    now
  ).run()

  return handleGetVehicle(env, auth)
}

async function handleStartShift(request, env, auth) {
  const vehicle = await env.DB.prepare(`
    SELECT fuel_type, fuel_efficiency
    FROM user_vehicles
    WHERE user_id = ?
    LIMIT 1
  `).bind(auth.user.id).first()

  if (
    !vehicle ||
    !FUEL_TYPES.includes(vehicle.fuel_type) ||
    !Number.isFinite(Number(vehicle.fuel_efficiency)) ||
    Number(vehicle.fuel_efficiency) <= 0
  ) {
    return fail('Bạn cần cấu hình xe hợp lệ trước khi bắt đầu ca.', 409)
  }

  const body = await readJson(request)
  
  if (!validKm(body?.start_km)) return fail('Kilomet đầu ca phải là số hợp lệ, không âm và tối đa 1 chữ số thập phân.')
  const id = makeId()
  const now = nowIso()
  try {
    await env.DB.prepare(`
      INSERT INTO shifts (id, user_id, start_km, started_at, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'active', ?, ?)
    `).bind(id, auth.user.id, Number(body.start_km), now, now, now).run()
  } catch (error) {
    // Chỉ xử lý lỗi đã tồn tại ca active.
    if (String(error?.message || '').includes('UNIQUE constraint failed: shifts.user_id')) {
      return fail('Bạn đang có một ca chưa kết thúc. Hãy kết thúc ca hiện tại trước.', 409)
    }

    // Lỗi database khác chuyển đến handler chung (HTTP 500).
    throw error
  }
  const shift = await env.DB.prepare('SELECT * FROM shifts WHERE id = ?').bind(id).first()
  return json({ shift }, 201)
}

async function handleFuelPreview(request, env, auth, shiftId) {
  const body = await readJson(request)

  if (!validKm(body?.end_km)) {
    return fail('Kilomet cuối ca không hợp lệ.')
  }

  const shift = await env.DB.prepare(`
    SELECT id, start_km, status
    FROM shifts
    WHERE id = ? AND user_id = ?
    LIMIT 1
  `).bind(shiftId, auth.user.id).first()

  if (!shift || shift.status !== 'active') {
    return fail('Không tìm thấy ca đang hoạt động.', 404)
  }

  const endKm = Number(body.end_km)

  if (endKm < Number(shift.start_km)) {
    return fail('Kilomet cuối ca không được nhỏ hơn kilomet đầu ca.')
  }

  const vehicle = await env.DB.prepare(`
    SELECT fuel_type, fuel_efficiency
    FROM user_vehicles
    WHERE user_id = ?
    LIMIT 1
  `).bind(auth.user.id).first()

  if (
    !vehicle ||
    !FUEL_TYPES.includes(vehicle.fuel_type) ||
    !Number.isFinite(Number(vehicle.fuel_efficiency)) ||
    Number(vehicle.fuel_efficiency) <= 0
  ) {
    return fail('Bạn cần cấu hình xe hợp lệ trước khi kết thúc ca.', 409)
  }

  const distance = Math.round(
    (endKm - Number(shift.start_km)) * 10
  ) / 10

  const efficiency = Number(vehicle.fuel_efficiency)
  const manualPriceProvided = body.manual_fuel_price !== undefined

  let fuelPrice
  let priceSource

  if (manualPriceProvided) {
    fuelPrice = Number(body.manual_fuel_price)

    if (!Number.isFinite(fuelPrice) || fuelPrice <= 0) {
      return fail('Giá nhiên liệu nhập thủ công phải lớn hơn 0.')
    }

    priceSource = 'manual'
  } else {
    try {
      fuelPrice = await fetchFuelPrice(vehicle.fuel_type)
      priceSource = 'api'
    } catch (error) {
      return json({
        price_available: false,
        error: error.message || 'Không lấy được giá nhiên liệu.',
        distance_km: distance,
        fuel_type: vehicle.fuel_type,
        fuel_efficiency: efficiency,
      })
    }
  }

  const fuelConsumed = distance / efficiency
  const fuelCost = fuelConsumed * fuelPrice

  if (
    !Number.isFinite(fuelConsumed) ||
    fuelConsumed < 0 ||
    !Number.isFinite(fuelCost) ||
    fuelCost < 0
  ) {
    return fail('Không thể tính toán chi phí nhiên liệu hợp lệ.', 422)
  }

  const priceAt = nowIso()

  const quote = {
    version: 1,
    user_id: auth.user.id,
    shift_id: shiftId,
    end_km: endKm,
    fuel_type: vehicle.fuel_type,
    fuel_efficiency: efficiency,
    fuel_price: fuelPrice,
    fuel_consumed: fuelConsumed,
    fuel_cost: fuelCost,
    fuel_price_source: priceSource,
    fuel_price_at: priceAt,
    exp: nowSeconds() + 600,
  }

  let quoteToken

  try {
    quoteToken = await signFuelQuote(env, quote)
  } catch {
    return fail('Máy chủ chưa được cấu hình khóa xác thực báo giá.', 503)
  }

  return json({
    price_available: true,
    preview: {
      distance_km: distance,
      fuel_type: vehicle.fuel_type,
      fuel_efficiency: efficiency,
      fuel_price: fuelPrice,
      fuel_consumed: fuelConsumed,
      fuel_cost: fuelCost,
      fuel_price_source: priceSource,
      fuel_price_at: priceAt,
    },
    quote_token: quoteToken,
  })
}


async function handleEndShift(request, env, auth, shiftId) {
  const body = await readJson(request)

  if (!validKm(body?.end_km)) {
    return fail('Kilomet cuối ca không hợp lệ.')
  }

  const quote = await verifyFuelQuote(env, body?.quote_token)

  if (
    !quote ||
    quote.version !== 1 ||
    quote.user_id !== auth.user.id ||
    quote.shift_id !== shiftId ||
    Number(quote.end_km) !== Number(body.end_km)
  ) {
    return fail('Báo giá không hợp lệ hoặc đã hết hạn. Vui lòng xem trước lại.', 409)
  }

  const shift = await env.DB.prepare(`
    SELECT id, start_km, status
    FROM shifts
    WHERE id = ? AND user_id = ?
    LIMIT 1
  `).bind(shiftId, auth.user.id).first()

  if (!shift || shift.status !== 'active') {
    return fail('Không tìm thấy ca đang hoạt động.', 404)
  }

  const vehicle = await env.DB.prepare(`
    SELECT fuel_type, fuel_efficiency
    FROM user_vehicles
    WHERE user_id = ?
    LIMIT 1
  `).bind(auth.user.id).first()

  if (
    !vehicle ||
    vehicle.fuel_type !== quote.fuel_type ||
    Number(vehicle.fuel_efficiency) !== Number(quote.fuel_efficiency)
  ) {
    return fail(
      'Cấu hình xe đã thay đổi sau khi xem trước. Vui lòng xem trước chi phí lại.',
      409
    )
  }

  const endKm = Number(body.end_km)

  if (endKm < Number(shift.start_km)) {
    return fail('Kilomet cuối ca không được nhỏ hơn kilomet đầu ca.')
  }

  const distance = Math.round(
    (endKm - Number(shift.start_km)) * 10
  ) / 10

  const fuelPrice = Number(quote.fuel_price)
  const efficiency = Number(vehicle.fuel_efficiency)
  const fuelConsumed = distance / efficiency
  const fuelCost = fuelConsumed * fuelPrice

  if (
    !Number.isFinite(fuelPrice) ||
    fuelPrice <= 0 ||
    !Number.isFinite(efficiency) ||
    efficiency <= 0 ||
    !Number.isFinite(fuelConsumed) ||
    fuelConsumed < 0 ||
    !Number.isFinite(fuelCost) ||
    fuelCost < 0 ||
    !['api', 'manual'].includes(quote.fuel_price_source)
  ) {
    return fail('Thông tin nhiên liệu không hợp lệ.', 422)
  }

  const endedAt = nowIso()

  const result = await env.DB.prepare(`
    UPDATE shifts
    SET
      end_km = ?,
      distance_km = ?,
      ended_at = ?,
      fuel_type = ?,
      fuel_efficiency = ?,
      fuel_price = ?,
      fuel_consumed = ?,
      fuel_cost = ?,
      fuel_price_source = ?,
      fuel_price_at = ?,
      status = 'completed',
      updated_at = ?
    WHERE
      id = ?
      AND user_id = ?
      AND status = 'active'
      AND EXISTS (
        SELECT 1
        FROM user_vehicles v
        WHERE v.user_id = shifts.user_id
          AND v.fuel_type = ?
          AND v.fuel_efficiency = ?
      )
  `).bind(
    endKm,
    distance,
    endedAt,
    vehicle.fuel_type,
    efficiency,
    fuelPrice,
    fuelConsumed,
    fuelCost,
    quote.fuel_price_source,
    quote.fuel_price_at,
    endedAt,
    shiftId,
    auth.user.id,
    vehicle.fuel_type,
    efficiency
  ).run()

  if (!result.meta?.changes) {
    return fail(
      'Ca hoặc cấu hình xe đã thay đổi ở một thiết bị khác. Vui lòng tải lại và xem trước lại.',
      409
    )
  }

  const updated = await env.DB.prepare(
    'SELECT * FROM shifts WHERE id = ? AND user_id = ?'
  ).bind(shiftId, auth.user.id).first()

  return json({ shift: updated })
}


async function handleAdminOverview(env) {
  const today = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const [users, active, totals] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS total FROM users WHERE status = 'active'").first(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM shifts WHERE status = 'active'").first(),
    env.DB.prepare(`
      SELECT COUNT(*) AS shifts, COALESCE(SUM(distance_km), 0) AS distance
      FROM shifts
      WHERE status = 'completed' AND date(ended_at, '+7 hours') = ?
    `).bind(today).first(),
  ])
  return json({
    date: today,
    active_users: Number(users?.total || 0),
    active_shifts: Number(active?.total || 0),
    completed_shifts_today: Number(totals?.shifts || 0),
    distance_today: Number(totals?.distance || 0),
  })
}

async function handleAdminUsers(env) {
  const result = await env.DB.prepare(`
    SELECT
      u.id, u.username, u.role, u.status, u.created_at,
      (SELECT COUNT(*) FROM shifts s WHERE s.user_id = u.id) AS shift_count,
      (SELECT COALESCE(SUM(s.distance_km), 0) FROM shifts s
        WHERE s.user_id = u.id AND s.status = 'completed'
        AND date(s.ended_at, '+7 hours') = date('now', '+7 hours')) AS distance_today,
      (SELECT COUNT(*) FROM shifts s WHERE s.user_id = u.id AND s.status = 'active') AS active_shift_count
    FROM users u
    ORDER BY u.created_at DESC
    LIMIT 500
  `).all()
  return json({ users: result.results || [] })
}

async function handleAdminShifts(env, url) {
  const userId = url.searchParams.get('user_id')
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 200), 1), 500)
  let result
  if (userId) {
    result = await env.DB.prepare(`
      SELECT s.id, s.user_id, u.username, s.start_km, s.end_km, s.distance_km,
        s.started_at, s.ended_at, s.status,
        s.fuel_type, s.fuel_efficiency, s.fuel_price,
        s.fuel_consumed, s.fuel_cost,
        s.fuel_price_source, s.fuel_price_at
      FROM shifts s JOIN users u ON u.id = s.user_id
      WHERE s.user_id = ? ORDER BY s.started_at DESC LIMIT ?
    `).bind(userId, limit).all()
  } else {
    result = await env.DB.prepare(`
      SELECT s.id, s.user_id, u.username, s.start_km, s.end_km, s.distance_km,
        s.started_at, s.ended_at, s.status,
        s.fuel_type, s.fuel_efficiency, s.fuel_price,
        s.fuel_consumed, s.fuel_cost,
        s.fuel_price_source, s.fuel_price_at
      FROM shifts s JOIN users u ON u.id = s.user_id
      ORDER BY s.started_at DESC LIMIT ?
    `).bind(limit).all()
  }
  return json({ shifts: result.results || [] })
}

async function handleAdminCompletedShiftDelete(env, auth, userId) {
  const target = await env.DB.prepare(`
    SELECT id, username
    FROM users
    WHERE id = ?
    LIMIT 1
  `).bind(userId).first()

  if (!target) {
    return fail('Không tìm thấy tài khoản.', 404)
  }

  const hasOrders = await env.DB.prepare(`
    SELECT 1
    FROM shift_orders o
    JOIN shifts s ON s.id = o.shift_id
    WHERE s.user_id = ?
      AND s.status = 'completed'
    LIMIT 1
  `).bind(userId).first()

  if (hasOrders) {
    return fail(
      'Không thể xóa lịch sử vì vẫn còn ca đã hoàn tất có đơn hàng. Hãy xóa các đơn hàng trước.',
      409
    )
  }

  const result = await env.DB.prepare(`
    DELETE FROM shifts
    WHERE user_id = ?
      AND status = 'completed'
      AND NOT EXISTS (
        SELECT 1
        FROM shift_orders o
        JOIN shifts s ON s.id = o.shift_id
        WHERE s.user_id = ?
          AND s.status = 'completed'
      )
  `).bind(userId, userId).run()

  const deletedCount = Number(result.meta?.changes || 0)

  await writeAudit(
    env,
    auth.user.id,
    'completed_shifts_deleted',
    userId,
    {
      deleted_count: deletedCount,
      target_username: target.username,
      includes_active_shifts: false,
    }
  )

  return json({
    success: true,
    deleted_count: deletedCount,
    message: `Đã xóa ${deletedCount} ca đã kết thúc của ${target.username}.`,
  })
}

async function handleAdminShiftDelete(env, auth, shiftId) {
  const shift = await env.DB.prepare(`
    SELECT s.id, s.user_id, s.status, u.username
    FROM shifts s
    JOIN users u ON u.id = s.user_id
    WHERE s.id = ?
    LIMIT 1
  `).bind(shiftId).first()

  if (!shift) {
    return fail('Không tìm thấy ca làm việc.', 404)
  }

  if (shift.status !== 'completed') {
    return fail('Chỉ được xóa ca đã kết thúc.', 409)
  }

  const hasOrders = await env.DB.prepare(`
    SELECT 1
    FROM shift_orders
    WHERE shift_id = ?
    LIMIT 1
  `).bind(shiftId).first()

  if (hasOrders) {
    return fail(
      'Không thể xóa ca vì vẫn còn đơn hàng. Hãy xóa các đơn hàng trước.',
      409
    )
  }

  const result = await env.DB.prepare(`
    DELETE FROM shifts
    WHERE id = ?
      AND status = 'completed'
      AND NOT EXISTS (
        SELECT 1
        FROM shift_orders o
        WHERE o.shift_id = shifts.id
      )
  `).bind(shiftId).run()

  const deletedCount = Number(result.meta?.changes || 0)

  if (deletedCount === 0) {
    return fail(
      'Ca làm việc không còn ở trạng thái đã kết thúc. Vui lòng tải lại danh sách.',
      409
    )
  }

  await writeAudit(
    env,
    auth.user.id,
    'shift_deleted',
    shift.user_id,
    {
      shift_id: shift.id,
      target_username: shift.username,
      status: shift.status,
    }
  )

  return json({
    success: true,
    message: `Đã xóa ca làm việc của ${shift.username}.`,
  })
}

async function handleAdminUserUpdate(request, env, auth, userId) {
  const body = await readJson(request)
  const target = await env.DB.prepare('SELECT id, username, role, status FROM users WHERE id = ?').bind(userId).first()
  if (!target) return fail('Không tìm thấy tài khoản.', 404)
  if (target.id === auth.user.id && (body?.status === 'locked' || body?.role === 'user')) {
    return fail('Không thể tự khóa hoặc tự hạ quyền tài khoản đang đăng nhập.', 400)
  }
  if (target.role === 'admin' && (body?.status === 'locked' || body?.role === 'user')) {
    const remaining = await env.DB.prepare(
      "SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND status = 'active' AND id != ?"
    ).bind(target.id).first()
    if (Number(remaining?.total || 0) === 0) return fail('Phải giữ lại ít nhất một admin đang hoạt động.', 409)
  }

  const updates = []
  const values = []
  if (body?.status !== undefined) {
    if (!['active', 'locked'].includes(body.status)) return fail('Trạng thái tài khoản không hợp lệ.')
    updates.push('status = ?')
    values.push(body.status)
  }
  if (body?.role !== undefined) {
    if (!['user', 'admin'].includes(body.role)) return fail('Quyền tài khoản không hợp lệ.')
    updates.push('role = ?')
    values.push(body.role)
  }
  if (!updates.length) return fail('Không có thông tin cần cập nhật.')
  updates.push('updated_at = ?')
  values.push(nowIso(), userId)
  await env.DB.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).bind(...values).run()
  if (body.status === 'locked') {
    await env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
      .bind(nowSeconds(), userId).run()
  }
  await writeAudit(env, auth.user.id, 'user_updated', userId, { status: body.status, role: body.role })
  const updated = await env.DB.prepare('SELECT id, username, role, status, created_at FROM users WHERE id = ?').bind(userId).first()
  return json({ user: updated })
}

async function handleAdminPasswordReset(request, env, auth, userId) {
  const body = await readJson(request)
  if (!validPassword(body?.password)) return fail('Mật khẩu mới phải có từ 8 đến 128 ký tự.')
  const target = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(userId).first()
  if (!target) return fail('Không tìm thấy tài khoản.', 404)
  if (target.id === auth.user.id) return fail('Không thể tự đặt lại mật khẩu từ phiên hiện tại.', 400)
  const salt = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16)))
  const passwordHash = await hashPassword(body.password, salt)
  await env.DB.batch([
    env.DB.prepare(`UPDATE users SET password_salt = ?, password_hash = ?, password_iterations = ?, updated_at = ? WHERE id = ?`)
      .bind(salt, passwordHash, PASSWORD_ITERATIONS, nowIso(), userId),
    env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
      .bind(nowSeconds(), userId),
  ])
  await writeAudit(env, auth.user.id, 'password_reset', userId)
  return json({ success: true, message: 'Đã đặt lại mật khẩu và thu hồi các phiên đăng nhập cũ.' })
}

export default {
  async fetch(request, env) {
    const headers = corsHeaders(request, env)
    const origin = request.headers.get('Origin') || ''
    const allowed = getAllowedOrigins(env)
    if (origin && !allowed.includes(origin)) return json({ error: 'Origin không được phép.' }, 403)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })

    try {
      const url = new URL(request.url)
      const path = url.pathname.replace(/\/+$/, '') || '/'
      const method = request.method.toUpperCase()
      let response

      if (method === 'GET' && path === '/api/health') {
        response = json({ status: 'ok', service: 'foodradar-mileage-api' })
      } else if (method === 'POST' && path === '/api/admin/bootstrap') {
        response = await handleBootstrap(request, env)
      } else if (method === 'POST' && path === '/api/auth/register') {
        response = await handleRegister(request, env)
      } else if (method === 'POST' && path === '/api/auth/login') {
        response = await handleLogin(request, env)
      } else if (
        method === 'POST' &&
        path === '/api/discovery/suggestions'
      ) {
        response = await handleDiscoverySuggestions(request, env)
      } else if (method === 'GET' && path === '/api/demand/heatmap') {
        response = await handleDemandHeatmap(request, env)
      } else {
        const authResult = await requireAuth(request, env)
        if (authResult.response) response = authResult.response
        else {
          const auth = authResult.auth
          if (method === 'GET' && path === '/api/auth/me') {
            response = json({ user: publicUser(auth.user) })
          } else if (method === 'GET' && path === '/api/dashboard/summary') {
            response = await handleDashboardSummary(
              env,
              auth.user,
              url.searchParams.get('period') || '7d',
            )
          } else if (method === 'GET' && path === '/api/dashboard/demand') {
            response = await handleDashboardDemand(
              env,
              url.searchParams.get('period') || '30d',
            )
          } else if (method === 'POST' && path === '/api/auth/logout') {
            await env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ?')
              .bind(nowSeconds(), auth.sessionId).run()
            response = json({ success: true })          
          } else if (method === 'GET' && path === '/api/fuel-prices') {
            response = await handleGetFuelPrice(url)
          } else if (method === 'GET' && path === '/api/vehicle') {
            response = await handleGetVehicle(env, auth)
          } else if (method === 'PUT' && path === '/api/vehicle') {
            response = await handleSaveVehicle(request, env, auth)
          } else if (method === 'POST' && path === '/api/demand/order-locations') {
            response = await handleCreateOrderLocation(request, env, auth)
          } else if (
            method === 'POST' &&
            path.match(/^\/api\/shifts\/[^/]+\/preview$/)
          ) {
            const shiftId = path.split('/')[3]
            response = await handleFuelPreview(request, env, auth, shiftId)          
          } else if (
              method === 'GET' &&
              path === '/api/shifts/last-completed'
            ) {
              response = await handleLastCompletedShift(env, auth)
            } else if (
              method === 'GET' &&
              path.match(/^\/api\/shifts\/[^/]+\/orders$/)
            ) {
              response = await handleGetShiftOrders(
                env, auth, path.split('/')[3]
              )
            } else if (
              method === 'POST' &&
              path.match(/^\/api\/shifts\/[^/]+\/orders$/)
            ) {
              response = await handleCreateShiftOrder(
                request, env, auth, path.split('/')[3]
              )
            } else if (
              method === 'PATCH' &&
              path.match(/^\/api\/orders\/[^/]+$/)
            ) {
              response = await handleUpdateShiftOrder(
                request, env, auth, path.split('/')[3]
              )
            } else if (
              method === 'DELETE' &&
              path.match(/^\/api\/orders\/[^/]+$/)
            ) {
              response = await handleDeleteShiftOrder(
                env, auth, path.split('/')[3]
              )  
          } else if (method === 'GET' && path === '/api/shifts/current') {
            const shift = await env.DB.prepare("SELECT * FROM shifts WHERE user_id = ? AND status = 'active' LIMIT 1")
              .bind(auth.user.id).first()
            response = json({ shift: shift || null })
          } else if (method === 'GET' && path === '/api/shifts') {
            response = await handleOwnShifts(env, auth.user, url)
          } else if (method === 'POST' && path === '/api/shifts/start') {
            response = await handleStartShift(request, env, auth)
          } else if (method === 'POST' && path.match(/^\/api\/shifts\/[^/]+\/end$/)) {
            const shiftId = path.split('/')[3]
            response = await handleEndShift(request, env, auth, shiftId)
          } else if (path.startsWith('/api/admin/')) {
            const denied = requireAdmin(auth)
            if (denied) response = denied
            else if (method === 'GET' && path === '/api/admin/overview') response = await handleAdminOverview(env)
            else if (method === 'GET' && path === '/api/admin/users') response = await handleAdminUsers(env)
            else if (method === 'GET' && path === '/api/admin/shifts') response = await handleAdminShifts(env, url)            
            else if (
              method === 'DELETE' &&
              path.match(/^\/api\/admin\/shifts\/[^/]+$/)
            ) {
              response = await handleAdminShiftDelete(
                env,
                auth,
                path.split('/')[4]
              )
            }
            else if (
              method === 'DELETE' &&
              path.match(/^\/api\/admin\/users\/[^/]+\/shifts\/completed$/)
            ) {
              response = await handleAdminCompletedShiftDelete(
                env,
                auth,
                path.split('/')[4]
              )
            }
            else if (method === 'PATCH' && path.match(/^\/api\/admin\/users\/[^/]+$/)) {
              response = await handleAdminUserUpdate(request, env, auth, path.split('/')[4])
            } else if (method === 'PUT' && path.match(/^\/api\/admin\/users\/[^/]+\/password$/)) {
              response = await handleAdminPasswordReset(request, env, auth, path.split('/')[4])
            } else response = fail('Không tìm thấy API.', 404)
          } else response = fail('Không tìm thấy API.', 404)
        }
      }
      const responseHeaders = new Headers(response.headers)
      for (const [key, value] of Object.entries(headers)) responseHeaders.set(key, value)
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders })
    } catch (error) {
      console.error('FoodRadar Mileage API error:', error)
      return json({ error: 'Máy chủ gặp lỗi. Vui lòng thử lại.' }, 500, headers)
    }
  }
}
