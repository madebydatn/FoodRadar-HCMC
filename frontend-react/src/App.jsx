
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import HeaderClock from './components/HeaderClock'
import {
  loadPersistedUiState,
  savePersistedUiState,
  shouldRefreshStatus,
} from './features/navigation/pwaLifecycle'
import { getRestaurants } from './services/restaurantService'
import { getDiscoverySuggestions } from './services/discoverySuggestionService'
import RestaurantMap from './features/map/RestaurantMap'
import { MileageHeader, useMileage } from './features/mileage/MileageProvider'
import { mileageApi } from './features/mileage/mileageService'
import {
  createEdgeSwipeController,
  hasNativeIOSBackGesture,
} from './features/navigation/edgeSwipeBack'
import {
  hasActiveOverlay,
  triggerTopOverlayBack,
  useOverlayBack,
} from './features/navigation/useOverlayBack'
import './App.css'

const DashboardModal = lazy(() => import('./features/dashboard/DashboardModal'))

// Tọa độ mặc định của TP. Hồ Chí Minh
const DEFAULT_WEATHER_LOCATION = {
  latitude: 10.8231,
  longitude: 106.6297,
  label: 'TP. Hồ Chí Minh',
}

// Chuyển mã thời tiết WMO thành mô tả tiếng Việt
function getWeatherDescription(code, isDay) {
  if (code === 0) return { icon: isDay ? '☀️' : '🌙', description: 'Trời quang' }
  if (code === 1) return { icon: isDay ? '🌤️' : '🌙', description: 'Ít mây' }
  if (code === 2) return { icon: '⛅', description: 'Có mây' }
  if (code === 3) return { icon: '☁️', description: 'Nhiều mây' }
  if (code === 45 || code === 48) return { icon: '🌫️', description: 'Sương mù' }
  if ([51, 53, 55, 56, 57].includes(code)) return { icon: '🌦️', description: 'Mưa phùn' }
  if ([61, 63, 65, 66, 67].includes(code)) return { icon: '🌧️', description: 'Có mưa' }
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { icon: '❄️', description: 'Tuyết' }
  if ([80, 81, 82].includes(code)) return { icon: '🌧️', description: 'Mưa rào' }
  if ([95, 96, 99].includes(code)) return { icon: '⛈️', description: 'Dông' }

  return { icon: '🌡️', description: 'Thời tiết hiện tại' }
}

// Chuyển giờ HH:mm hoặc HH:mm:ss thành số phút trong ngày
function parseTimeToMinutes(time) {
  if (typeof time !== 'string') return null

  const match = time.trim().match(/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/)

  if (!match) return null

  return Number(match[1]) * 60 + Number(match[2])
}

// Lấy số phút hiện tại theo múi giờ Việt Nam
function getVietnamMinutes(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)

  const hour = Number(parts.find((part) => part.type === 'hour')?.value)
  const minute = Number(parts.find((part) => part.type === 'minute')?.value)

  return hour * 60 + minute
}

// Tính trạng thái quán: open, closed hoặc unknown
function getRestaurantStatus(restaurant, now) {
  const operating = restaurant.operating || {}

  const openTime = parseTimeToMinutes(operating.open_time)
  const closeTime = parseTimeToMinutes(operating.close_time)

  // Thiếu giờ hoặc giờ không hợp lệ: chưa rõ
  if (openTime === null || closeTime === null) {
    return 'unknown'
  }

  // Giờ mở và đóng giống nhau: không đủ thông tin để kết luận
  if (openTime === closeTime) {
    return 'unknown'
  }

  const currentMinutes = getVietnamMinutes(now)

  // Quán hoạt động trong cùng một ngày
  if (openTime < closeTime) {
    return currentMinutes >= openTime && currentMinutes < closeTime
      ? 'open'
      : 'closed'
  }

  // Quán hoạt động qua đêm, ví dụ 18:00 - 02:00
  return currentMinutes >= openTime || currentMinutes < closeTime
    ? 'open'
    : 'closed'
}


const EARTH_RADIUS_KM = 6371
const SUGGESTION_RADIUS_KM = 3
const SUGGESTION_MOVE_THRESHOLD_KM = 1

function getRestaurantCoordinates(restaurant) {
  const latitude = Number(restaurant.latitude ?? restaurant.lat)
  const longitude = Number(restaurant.longitude ?? restaurant.lng)

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null
  }

  return { latitude, longitude }
}

function getDistanceKm(from, to) {
  const toRadians = (degrees) => (degrees * Math.PI) / 180

  const latitudeDifference = toRadians(to.latitude - from.latitude)
  const longitudeDifference = toRadians(to.longitude - from.longitude)

  const a =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) *
      Math.cos(toRadians(to.latitude)) *
      Math.sin(longitudeDifference / 2) ** 2

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a))
}

function getReviewCount(restaurant) {
  const rawValue = restaurant.total_review ?? restaurant.review_count ?? 0
  const parsed = Number(String(rawValue).replace(/[^\d]/g, ''))

  return Number.isFinite(parsed) ? parsed : 0
}


function getGeographicLabels(address) {
  if (typeof address !== 'string' || !address.trim()) {
    return []
  }

  const parts = address
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)

  const labels = []
  const seen = new Set()

  const administrativePattern =
    /^(?:p\.|phường\b|q\.|quận\b|tp\.?\s|thành phố\b|tỉnh\b|huyện\b|thị xã\b|xã\b)/i

  const streetPattern =
    /^(?:đường|đ\.|đại lộ|phố|street|st\.|road|avenue)\s*/i

  const areaPattern =
    /^(?:xóm|khu phố|khu dân cư|khu đô thị|khu|cư xá|chợ|hồ|công viên|phố đi bộ|làng|ấp|thôn|bến|cầu|bãi biển|đảo)\s*/i

  function addLabel(value, type) {
    const cleaned = value.trim()

    if (!cleaned) return

    const key = `${type}:${cleaned.toLocaleLowerCase('vi')}`

    if (seen.has(key)) return

    seen.add(key)
    labels.push({ value: cleaned, type })
  }

  parts.forEach((part, index) => {
    // Không đưa thông tin hành chính vào chip khám phá
    if (administrativePattern.test(part)) return

    // Nhận diện tên đường có tiền tố
    if (streetPattern.test(part)) {
      addLabel(part.replace(streetPattern, ''), 'street')
      return
    }

    // Nhận diện địa danh có tiền tố đặc trưng
    if (areaPattern.test(part)) {
      addLabel(part, 'area')
      return
    }

    // Phân tích thành phần địa chỉ đầu tiên,
    // loại bỏ số nhà trước khi nhận diện tên địa danh
    if (index === 0) {
      const locationName = part
        .replace(
          /^(?:số\s*)?\d+[a-z]?(?:\s*[/-]\s*\d+[a-z]?)?\s*/i,
          ''
        )
        .trim()

      if (!locationName) return

      if (areaPattern.test(locationName)) {
        addLabel(locationName, 'area')
      } else {
        addLabel(locationName, 'street')
      }
    }
  })

  return labels
}

function buildGeographicSuggestionTerms(restaurants, center, now) {
  const groups = new Map()

  const nearbyRestaurants = restaurants.filter((restaurant) => {
    if (!center) return true

    const coordinates = getRestaurantCoordinates(restaurant)

    return (
      coordinates &&
      getDistanceKm(center, coordinates) <= SUGGESTION_RADIUS_KM
    )
  })

  nearbyRestaurants.forEach((restaurant) => {
    const labels = getGeographicLabels(restaurant.address)
    const rating = Number(restaurant.rating)
    const reviews = getReviewCount(restaurant)
    const restaurantStatus = getRestaurantStatus(restaurant, now)

    // Một quán chỉ đóng góp một lần cho mỗi nhóm địa lý
    const seen = new Set()

    labels.forEach(({ value, type }) => {
      const normalized = value.trim().toLocaleLowerCase('vi')
      const key = `${type}:${normalized}`

      if (!normalized || seen.has(key)) return
      seen.add(key)

      if (!groups.has(key)) {
        groups.set(key, {
          value: value.trim(),
          type,
          count: 0,
          totalReviews: 0,
          ratingPoints: 0,
          ratingWeight: 0,
          openCount: 0,
          unknownCount: 0,
          closedCount: 0,
        })
      }

      const group = groups.get(key)

      group.count += 1
      group.totalReviews += reviews

      if (Number.isFinite(rating) && rating > 0 && rating <= 5) {
        const weight = Math.max(reviews, 1)
        group.ratingPoints += rating * weight
        group.ratingWeight += weight
      }

      if (restaurantStatus === 'open') {
        group.openCount += 1
      } else if (restaurantStatus === 'closed') {
        group.closedCount += 1
      } else {
        group.unknownCount += 1
      }
    })
  })

  const candidates = [...groups.values()]
    .filter((item) => item.count >= 2)

  if (candidates.length < 6) {
    return []
  }

  const maxCount = Math.max(...candidates.map((item) => item.count), 1)
  const maxReviews = Math.max(
    ...candidates.map((item) => Math.log1p(item.totalReviews)),
    1
  )

  return candidates
    .map((item) => {
      const averageRating = item.ratingWeight
        ? item.ratingPoints / item.ratingWeight
        : 0

      // Không rõ trạng thái hoạt động được tính bằng 50% quán đang mở
      const openRatio =
        (item.openCount + item.unknownCount * 0.5) / item.count

      const reviewScore =
        (Math.log1p(item.totalReviews) / maxReviews) * 100

      const ratingScore = (averageRating / 5) * 100

      // Số quán trong cùng nhóm là chỉ số đại diện mật độ
      const densityScore = (item.count / maxCount) * 100

      const operatingScore = openRatio * 100

      const score =
        reviewScore * 0.3 +
        ratingScore * 0.3 +
        densityScore * 0.3 +
        operatingScore * 0.1

      return {
        value: item.value,
        type: item.type,
        count: item.count,
        totalReviews: item.totalReviews,
        averageRating: Number(averageRating.toFixed(2)),
        openRatio: Number(openRatio.toFixed(3)),
        score: Number(score.toFixed(2)),
      }
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 40)
}

function App() {
  const [restaurants, setRestaurants] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState(() => loadPersistedUiState().search ?? '')
  
  const [suggestions, setSuggestions] = useState([])
  const [suggestionsLoading, setSuggestionsLoading] = useState(false)
  const [suggestionsSource, setSuggestionsSource] = useState('')
  const [suggestionCenter, setSuggestionCenter] = useState(null)
  
  const lastSuggestionCenterRef = useRef(null)

  const suggestionDragRef = useRef({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  })
  
  const [status, setStatus] = useState(() => loadPersistedUiState().status ?? 'open')
  const [dashboardOpen, setDashboardOpen] = useState(false)
  const [selectedRestaurant, setSelectedRestaurant] = useState(null)
  const [gpsPosition, setGpsPosition] = useState(null)
  const [edgeSwipeProgress, setEdgeSwipeProgress] = useState(0)
  const [statusTime, setStatusTime] = useState(() => new Date())
  const [weatherLocation, setWeatherLocation] = useState(DEFAULT_WEATHER_LOCATION)
  const [weather, setWeather] = useState(null)
  const [weatherError, setWeatherError] = useState('')
  const [demandHeatmap, setDemandHeatmap] = useState({
    points: [],
    total_orders: 0,
    total_cells: 0,
  })
  const [demandHeatmapError, setDemandHeatmapError] = useState('')
  const mapPanelRef = useRef(null)
  const { user, recordOrderLocation } = useMileage()

  // Quản lý chế độ sáng / tối (Light / Dark mode)
  const [theme, setTheme] = useState(() => {
    return (
      document.documentElement.getAttribute('data-theme') ||
      (() => {
        try {
          const saved = localStorage.getItem('foodradar-theme')
          if (saved === 'dark' || saved === 'light') return saved
          return window.matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light'
        } catch {
          return 'light'
        }
      })()
    )
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem('foodradar-theme', theme)
    } catch {
      // Bỏ qua lỗi nếu localStorage bị hạn chế
    }
    const metaThemeColor = document.querySelector('meta[name="theme-color"]')
    if (metaThemeColor) {
      metaThemeColor.setAttribute(
        'content',
        theme === 'dark' ? '#0b1320' : '#ffffff'
      )
    }
  }, [theme])

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }

  const closeSelectedRestaurant = useCallback(() => setSelectedRestaurant(null), [])
  const closeDashboard = useCallback(() => setDashboardOpen(false), [])

  useOverlayBack(Boolean(selectedRestaurant), closeSelectedRestaurant, 'restaurant')
  useOverlayBack(dashboardOpen, closeDashboard, 'dashboard')

  useEffect(() => {
    const standalone =
      window.navigator.standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches

    if (hasNativeIOSBackGesture({
      userAgent: window.navigator.userAgent,
      platform: window.navigator.platform,
      maxTouchPoints: window.navigator.maxTouchPoints,
      standalone,
    })) {
      return undefined
    }

    const controller = createEdgeSwipeController({
      target: window,
      canGoBack: hasActiveOverlay,
      onBack: triggerTopOverlayBack,
      onProgress: setEdgeSwipeProgress,
    })

    return () => controller.destroy()
  }, [])

  // Tải dữ liệu bản đồ nhiệt nhu cầu đơn hàng công khai khi khởi tạo
  useEffect(() => {
    let cancelled = false

    const loadDemandHeatmap = async () => {
      try {
        const data = await mileageApi.demandHeatmap()
        if (cancelled) return

        setDemandHeatmap({
          points: Array.isArray(data?.points) ? data.points : [],
          total_orders: Number(data?.total_orders) || 0,
          total_cells: Number(data?.total_cells) || 0,
        })
        setDemandHeatmapError('')
      } catch (err) {
        if (!cancelled) {
          setDemandHeatmapError(err.message || 'Không thể tải dữ liệu bản đồ Đã từng nhận.')
        }
      }
    }

    loadDemandHeatmap()
    return () => { cancelled = true }
  }, [])

  const handleMarkOrderLocation = useCallback(async (location) => {
    const result = await recordOrderLocation(location)

    try {
      const data = await mileageApi.demandHeatmap()
      setDemandHeatmap({
        points: Array.isArray(data?.points) ? data.points : [],
        total_orders: Number(data?.total_orders) || 0,
        total_cells: Number(data?.total_cells) || 0,
      })
      setDemandHeatmapError('')
    } catch (err) {
      setDemandHeatmapError(err.message || 'Không thể làm mới dữ liệu bản đồ Đã từng nhận.')
    }

    return result
  }, [recordOrderLocation])

  // Giữ callback ổn định để RestaurantMap không render thừa.
  const handleUserLocationChange = useCallback((location) => {
    const nextLocation = {
      latitude: Number(location.latitude),
      longitude: Number(location.longitude),
    }
  
    if (
      !Number.isFinite(nextLocation.latitude) ||
      !Number.isFinite(nextLocation.longitude)
    ) {
      return
    }
  
    // Thời tiết vẫn cập nhật theo vị trí vừa nhận
    setWeatherLocation({
      ...nextLocation,
      label: 'Vị trí của tôi',
    })
  
    const previousLocation = lastSuggestionCenterRef.current
  
    // Lần đầu lấy được vị trí: chuyển từ gợi ý toàn thành phố
    // sang gợi ý quanh vị trí hiện tại
    if (!previousLocation) {
      lastSuggestionCenterRef.current = nextLocation
      setSuggestionCenter(nextLocation)
      return
    }
  
    // Chỉ cập nhật gợi ý khi di chuyển từ 1 km trở lên
    const distance = getDistanceKm(previousLocation, nextLocation)
  
    if (distance >= SUGGESTION_MOVE_THRESHOLD_KM) {
      lastSuggestionCenterRef.current = nextLocation
      setSuggestionCenter(nextLocation)
    }
  }, [])
  
  // Chọn quán và tự cuộn lên bản đồ trên điện thoại
  const handleSelectRestaurant = (item) => {
    setSelectedRestaurant(item)
  
    if (window.matchMedia('(max-width: 600px)').matches) {
      requestAnimationFrame(() => {
        mapPanelRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        })
      })
    }
  }

  const lastStatusUpdateMsRef = useRef(Date.now())
  const restoredSelectionRef = useRef(false)

  // Trạng thái hoạt động chỉ tính lại mỗi 60 giây khi app đang hiển thị,
  // tạm dừng khi xuống nền và đồng bộ lại ngay khi quay lại foreground.
  useEffect(() => {
    let timer = null

    const clearStatusTimer = () => {
      if (timer !== null) {
        window.clearTimeout(timer)
        timer = null
      }
    }

    const syncStatusIfDue = () => {
      const nowMs = Date.now()
      if (shouldRefreshStatus(lastStatusUpdateMsRef.current, nowMs, 60_000)) {
        lastStatusUpdateMsRef.current = nowMs
        setStatusTime(new Date(nowMs))
      }
    }

    const scheduleStatusTimer = () => {
      clearStatusTimer()
      if (document.hidden) return
      const elapsed = Math.max(0, Date.now() - lastStatusUpdateMsRef.current)
      const delay = Math.max(1000, 60_000 - elapsed)
      timer = window.setTimeout(() => {
        timer = null
        syncStatusIfDue()
        scheduleStatusTimer()
      }, delay)
    }

    const handleVisibility = () => {
      if (document.hidden) {
        clearStatusTimer()
      } else {
        syncStatusIfDue()
        scheduleStatusTimer()
      }
    }

    const handleForeground = () => {
      if (!document.hidden) {
        syncStatusIfDue()
        scheduleStatusTimer()
      }
    }

    scheduleStatusTimer()
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('pageshow', handleForeground)
    window.addEventListener('focus', handleForeground)
    window.addEventListener('online', handleForeground)

    return () => {
      clearStatusTimer()
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('pageshow', handleForeground)
      window.removeEventListener('focus', handleForeground)
      window.removeEventListener('online', handleForeground)
    }
  }, [])

  useEffect(() => {
    savePersistedUiState({ search, status })
  }, [search, status])

  useEffect(() => {
    if (!restoredSelectionRef.current) return
    const id = selectedRestaurant
      ? String(selectedRestaurant.restaurant_id ?? selectedRestaurant.id ?? '')
      : ''
    savePersistedUiState({ selectedRestaurantId: id })
  }, [selectedRestaurant])

  useEffect(() => {
    if (restoredSelectionRef.current || restaurants.length === 0) return
    restoredSelectionRef.current = true
    const savedId = loadPersistedUiState().selectedRestaurantId
    if (!savedId) return
    const match = restaurants.find(
      (item) => String(item.restaurant_id ?? item.id ?? '') === savedId,
    )
    if (match) {
      setSelectedRestaurant(match)
    }
  }, [restaurants])
  
  // ========================================
  // THỜI TIẾT
  // ========================================
  useEffect(() => {
    const controller = new AbortController()
  
    const loadWeather = async () => {
      try {
        setWeatherError('')
  
        const params = new URLSearchParams({
          latitude: String(weatherLocation.latitude),
          longitude: String(weatherLocation.longitude),
          current: 'temperature_2m,weather_code,is_day',
          timezone: 'auto',
        })
  
        const response = await fetch(
          `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
          { signal: controller.signal }
        )
  
        if (!response.ok) {
          throw new Error('Không thể tải dữ liệu thời tiết')
        }
  
        const data = await response.json()
        const current = data.current
  
        if (
          !current ||
          !Number.isFinite(Number(current.temperature_2m)) ||
          !Number.isFinite(Number(current.weather_code))
        ) {
          throw new Error('Dữ liệu thời tiết không hợp lệ')
        }
  
        const condition = getWeatherDescription(
          Number(current.weather_code),
          Number(current.is_day) === 1
        )
  
        setWeather({
          temperature: Math.round(Number(current.temperature_2m)),
          icon: condition.icon,
          description: condition.description,
        })
      } catch (error) {
        if (error.name !== 'AbortError') {
          setWeatherError('Chưa tải được thời tiết')
        }
      }
    }
  
    // Tải ngay lần đầu
    loadWeather()
  
    // Cập nhật mỗi 10 phút
    const timer = setInterval(loadWeather, 600000)
  
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [weatherLocation])

  // Tải dữ liệu nhà hàng
  useEffect(() => {
    getRestaurants()
      .then(setRestaurants)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  
  // Tạo gợi ý khám phá theo khu vực
  useEffect(() => {
    if (!restaurants.length) return

    let cancelled = false

    const terms = buildGeographicSuggestionTerms(
      restaurants,
      suggestionCenter,
      new Date()
    )

    if (terms.length < 6) {
      setSuggestions([])
      setSuggestionsSource('')
      setSuggestionsLoading(false)
      return
    }

    // Chỉ dùng vùng tọa độ đã làm tròn để phân biệt cache.
    // Không gửi tọa độ GPS chính xác lên Gemini.
    const regionKey = suggestionCenter
      ? [
          suggestionCenter.latitude.toFixed(2),
          suggestionCenter.longitude.toFixed(2),
        ].join(':')
      : 'hcmc-citywide'

    setSuggestions([])
    setSuggestionsSource('')
    setSuggestionsLoading(true)

    getDiscoverySuggestions(terms, regionKey)
      .then((result) => {
        if (cancelled) return

        setSuggestions(result.suggestions)
        setSuggestionsSource(result.source)
      })
      .catch((error) => {
        console.error('Không tải được gợi ý khám phá:', error)

        if (!cancelled) {
          setSuggestions([])
          setSuggestionsSource('fallback')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSuggestionsLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [restaurants, suggestionCenter])
  
  // Tính trạng thái từ giờ hoạt động, không dùng is_open của API
  const restaurantsWithStatus = useMemo(() => {
    return restaurants.map((item) => ({
      ...item,
      operatingStatus: getRestaurantStatus(item, statusTime),
    }))
  }, [restaurants, statusTime])

  // Lọc và tìm kiếm nhà hàng
  const filteredRestaurants = useMemo(() => {
    return restaurantsWithStatus.filter((item) => {
      const keyword = search.trim().toLowerCase()

      const searchFields = [
        item.name,
        item.address,
        ...(Array.isArray(item.categories) ? item.categories : []),
        ...(Array.isArray(item.cuisines) ? item.cuisines : []),
      ]

      const matchesSearch =
        !keyword ||
        searchFields.join(' ').toLowerCase().includes(keyword)

      const matchesStatus =
        status === 'all' ||
        (status === 'open' && item.operatingStatus === 'open') ||
        (status === 'closed' && item.operatingStatus === 'closed') ||
        (status === 'unknown' && item.operatingStatus === 'unknown')

      return matchesSearch && matchesStatus
    })
  }, [restaurantsWithStatus, search, status])

  const getRestaurantId = (item) =>
    String(item.restaurant_id ?? item.id ?? '')

  const selectedId = selectedRestaurant
    ? getRestaurantId(selectedRestaurant)
    : ''

  return (
    <>
    <main className="app">
      <header className="app-header">
        <div className="brand">
          <div className="brand-mark">
          <img
            src="./logo-web-512.png"
            alt="FoodRadar"
          />
        </div>

          <div className="brand-info">
            <h1>FoodRadar HCMC</h1>
            <p>Khám phá địa điểm ăn uống tại TP. Hồ Chí Minh</p>
          </div>

          <button
            type="button"
            className="theme-toggle mobile-theme-toggle"
            onClick={toggleTheme}
            title={
              theme === 'dark'
                ? 'Chuyển sang giao diện sáng'
                : 'Chuyển sang giao diện tối'
            }
            aria-label={
              theme === 'dark'
                ? 'Chuyển sang giao diện sáng'
                : 'Chuyển sang giao diện tối'
            }
          >
            <span className="theme-toggle-icon" aria-hidden="true">
              {theme === 'dark' ? '🌙' : '☀️'}
            </span>
          </button>
        </div>

        <div className="header-right">
          <MileageHeader>
            <button
              type="button"
              className="mileage-header-button"
              onClick={() => setDashboardOpen(true)}
            >
              Dashboard
            </button>
          </MileageHeader>
        
          <div
            className="header-weather"
            title={weatherError || `Thời tiết tại ${weatherLocation.label}`}
            aria-live="polite"
          >
            <span className="weather-icon">
              {weather?.icon || '🌤️'}
            </span>
        
            <div className="weather-info">
              <strong>
                {weather ? `${weather.temperature}°C` : '--°C'}
              </strong>
              <span>
                {weather?.description ||
                  (weatherError ? 'Không có dữ liệu' : 'Đang tải thời tiết')}
              </span>
              <small>{weatherLocation.label}</small>
            </div>
          </div>
        
          <HeaderClock />
        
          <button
            type="button"
            className="theme-toggle desktop-theme-toggle"
            onClick={toggleTheme}
            title={
              theme === 'dark'
                ? 'Chuyển sang giao diện sáng'
                : 'Chuyển sang giao diện tối'
            }
            aria-label={
              theme === 'dark'
                ? 'Chuyển sang giao diện sáng'
                : 'Chuyển sang giao diện tối'
            }
          >
            <span className="theme-toggle-icon" aria-hidden="true">
              {theme === 'dark' ? '🌙' : '☀️'}
            </span>
          </button>
        </div>
      </header>

      {loading && (
        <div className="state-message">
          <div className="loading-spinner" />
          <p>Đang tải dữ liệu quán ăn...</p>
        </div>
      )}

      {error && (
        <div className="state-message error">
          Không thể tải dữ liệu: {error}
        </div>
      )}

      {!loading && !error && (
        <section className="main-layout">
          <div className="map-panel" ref={mapPanelRef}>
            <RestaurantMap
              restaurants={filteredRestaurants}
              selectedRestaurant={selectedRestaurant}
              onSelectRestaurant={setSelectedRestaurant}
              onUserLocationChange={handleUserLocationChange}
              gpsPosition={gpsPosition}
              onGpsPositionChange={setGpsPosition}
              demandHeatmap={demandHeatmap}
              demandHeatmapError={demandHeatmapError}
              isAuthenticated={Boolean(user)}
              onMarkOrderLocation={handleMarkOrderLocation}
            />
          </div>

          <aside className="restaurant-panel">
            <div className="restaurant-panel-header">
              <div className="search-box">
                <span className="search-icon">⌕</span>

                <input
                  type="search"
                  placeholder="Tên quán ăn, địa chỉ, món ăn..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Tìm kiếm quán ăn"
                />

                {search && (
                  <button
                    className="clear-search"
                    onClick={() => setSearch('')}
                    aria-label="Xóa tìm kiếm"
                    type="button"
                  >
                    ×
                  </button>
                )}
              </div>

              {/* AI SEARCH SUGGESTIONS */}
              {(suggestions.length > 0 || suggestionsLoading) && (
                <div className="suggestion-section">
                  <div className="suggestion-label">
                    <span>✦</span>
                    Gợi ý khám phá
              
                    {!suggestionsLoading && suggestionsSource === 'gemini' && (
                      <small className="suggestion-source is-ai">
                        AI đã chọn
                      </small>
                    )}
              
                    {!suggestionsLoading && suggestionsSource === 'fallback' && (
                      <small className="suggestion-source is-fallback">
                        Gợi ý dự phòng
                      </small>
                    )}
                  </div>
              
                  {suggestionsLoading && (
                    <div
                      className="suggestion-loading"
                      role="status"
                      aria-live="polite"
                    >
                      <div className="loading-spinner" />
                      <span>Gemini đang phân tích và chọn khu vực...</span>
                    </div>
                  )}


                  <div
                    className="suggestion-scroll"
                    onMouseDown={(e) => {
                      if (e.button !== 0) return
                  
                      const drag = suggestionDragRef.current
                      drag.isDown = true
                      drag.startX = e.pageX
                      drag.scrollLeft = e.currentTarget.scrollLeft
                      drag.moved = false
                    }}
                    onMouseMove={(e) => {
                      const drag = suggestionDragRef.current
                      if (!drag.isDown) return
                  
                      const distance = e.pageX - drag.startX
                  
                      if (Math.abs(distance) > 5) {
                        drag.moved = true
                      }
                  
                      if (drag.moved) {
                        e.preventDefault()
                        e.currentTarget.scrollLeft =
                          drag.scrollLeft - distance
                      }
                    }}
                    onMouseUp={() => {
                      suggestionDragRef.current.isDown = false
                    }}
                    onMouseLeave={() => {
                      suggestionDragRef.current.isDown = false
                    }}
                    onClickCapture={(e) => {
                      const drag = suggestionDragRef.current
                  
                      if (drag.moved) {
                        e.preventDefault()
                        e.stopPropagation()
                        drag.moved = false
                      }
                    }}
                  >
                    {suggestions.map((keyword, index) => (
                      <button
                        key={`${keyword}-${index}`}
                        type="button"
                        className="suggestion-chip"
                        onClick={() => setSearch(keyword)}
                      >
                        {keyword}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              
              <div className="filter-buttons">
                <button
                  className={status === 'all' ? 'active' : ''}
                  onClick={() => setStatus('all')}
                  type="button"
                >
                  Tất cả
                </button>
              
                <button
                  className={status === 'open' ? 'active' : ''}
                  onClick={() => setStatus('open')}
                  type="button"
                >
                  Đang mở
                </button>
              
                <button
                  className={status === 'closed' ? 'active' : ''}
                  onClick={() => setStatus('closed')}
                  type="button"
                >
                  Đã đóng
                </button>
              
                <button
                  className={status === 'unknown' ? 'active' : ''}
                  onClick={() => setStatus('unknown')}
                  type="button"
                >
                  Chưa rõ giờ
                </button>
              </div>

              <div className="list-heading">
                <strong>Danh sách quán ăn</strong>

                <span className="result-count">
                  {filteredRestaurants.length.toLocaleString('vi-VN')} kết quả
                </span>
              </div>
            </div>

            <div className="restaurant-list">
              {filteredRestaurants.map((item, index) => {
                const id = getRestaurantId(item)
                const isSelected =
                  selectedId !== '' && id === selectedId

                const statusClass = item.operatingStatus
                const statusText = {
                  open: 'Đang mở',
                  closed: 'Đã đóng',
                  unknown: 'Chưa rõ giờ',
                }[statusClass]

                return (
                  <article
                    className={`restaurant-card ${
                      isSelected ? 'selected' : ''
                    }`}
                    key={`${id || 'restaurant'}-${index}`}
                    onClick={() => handleSelectRestaurant(item)}
                    tabIndex={0}
                    role="button"
                    aria-pressed={isSelected}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        handleSelectRestaurant(item)
                      }
                    }}
                  >
                    <div className="restaurant-card-top">
                      <strong>{item.name || 'Quán ăn'}</strong>

                      <span className={statusClass}>
                        <span className="status-dot" />
                        {statusText}
                      </span>
                    </div>

                    <p className="restaurant-address">
                      <span>⌖</span>
                      {item.address || 'Chưa có địa chỉ'}
                    </p>

                    {item.rating != null && item.rating !== '' && (
                      <span className="rating">
                        ★ {item.rating}
                      </span>
                    )}
                  </article>
                )
              })}

              {filteredRestaurants.length === 0 && (
                <div className="empty">
                  <span>⌕</span>
                  <strong>Không tìm thấy quán ăn</strong>
                  <p>Thử thay đổi từ khóa hoặc bộ lọc nhé.</p>
                </div>
              )}
            </div>

            <div className="panel-footer">
              <strong>FoodRadar HCMC</strong>
              <span className="footer-credit">Made by DatN</span>
            </div>
          </aside>
        </section>
      )}
    </main>
    {dashboardOpen && (
      <Suspense fallback={(
        <div
          role="status"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 2500,
            display: 'grid',
            placeItems: 'center',
            background: 'var(--background)',
            color: 'var(--text)',
          }}
        >
          Dashboard đang tải...
        </div>
      )}>
        <DashboardModal onClose={() => setDashboardOpen(false)} />
      </Suspense>
    )}
    {edgeSwipeProgress > 0 && (
      <div
        className="edge-swipe-indicator"
        aria-hidden="true"
        style={{
          opacity: Math.min(1, 0.35 + edgeSwipeProgress * 0.65),
          transform: `translate3d(${Math.round(edgeSwipeProgress * 22)}px, -50%, 0)`,
        }}
      >
        ‹
      </div>
    )}
    </>
  )
}

export default App
