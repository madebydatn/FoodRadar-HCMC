
import { memo, useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { HeatLayer } from 'leaflet.heat'
import 'leaflet/dist/leaflet.css'
import { useFeedback } from '../../components/FeedbackContext'

const GEOAPIFY_API_KEY = '3f76474ea82c43a1bda50def5e4b66a6'

// =====================================================
// TIỆN ÍCH
// =====================================================

const getId = (restaurant, index) =>
  String(restaurant.restaurant_id ?? restaurant.id ?? `index-${index}`)

const toRadians = (deg) => (deg * Math.PI) / 180

const getDistanceKm = (lat1, lng1, lat2, lng2) => {
  const earthRadiusKm = 6371
  const dLat = toRadians(lat2 - lat1)
  const dLng = toRadians(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2)

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

const WORLD_OUTER_RING = [
  [-90, -180],
  [-90, 180],
  [90, 180],
  [90, -180],
]

const createCircleHolePoints = (
  centerLat,
  centerLng,
  radiusKm,
  steps = 96
) => {
  const earthRadiusKm = 6371
  const latRad = toRadians(centerLat)
  const lngRad = toRadians(centerLng)
  const angularDistance = radiusKm / earthRadiusKm
  const points = []

  for (let i = 0; i < steps; i += 1) {
    const bearing = (2 * Math.PI * i) / steps
    const destLatRad = Math.asin(
      Math.sin(latRad) * Math.cos(angularDistance) +
        Math.cos(latRad) * Math.sin(angularDistance) * Math.cos(bearing)
    )
    const destLngRad =
      lngRad +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(latRad),
        Math.cos(angularDistance) - Math.sin(latRad) * Math.sin(destLatRad)
      )

    points.push([
      (destLatRad * 180) / Math.PI,
      (destLngRad * 180) / Math.PI,
    ])
  }

  return points
}

const formatTime = (time) => {
  if (typeof time !== 'string') return ''

  const match = time.match(/^([01]\d|2[0-3]):([0-5]\d)/)

  return match ? `${match[1]}:${match[2]}` : ''
}

// Chuyển số lượt đánh giá về dạng số.
// Hỗ trợ số dạng 1,234 hoặc chuỗi "1,234+".
const getReviewCount = (restaurant) => {
  const value = restaurant.total_review

  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : 0
  }

  if (typeof value === 'string') {
    const normalized = value
      .trim()
      .replace(/,/g, '')
      .replace(/\+/g, '')

    const count = Number(normalized)

    return Number.isFinite(count) && count > 0 ? count : 0
  }

  return 0
}

const STATUS_COLORS = {
  open: {
    color: '#16865b',
    fillColor: '#22a06b',
  },
  closed: {
    color: '#dc2626',
    fillColor: '#ef4444',
  },
  unknown: {
    color: '#d97706',
    fillColor: '#f59e0b',
  },
}

// =====================================================
// TẠO NỘI DUNG POPUP
// =====================================================

const createRestaurantPopup = (restaurant, operatingStatus) => {
  const popup = document.createElement('div')
  popup.className = 'food-popup'

  const header = document.createElement('div')
  header.className = 'food-popup-header'

  const name = document.createElement('strong')
  name.className = 'food-popup-name'
  name.textContent = restaurant.name || 'Quán ăn'

  const status = document.createElement('span')

  const statusInfo = {
    open: {
      className: 'is-open',
      text: 'Đang mở',
    },
    closed: {
      className: 'is-closed',
      text: 'Đã đóng',
    },
    unknown: {
      className: 'is-unknown',
      text: 'Chưa rõ giờ',
    },
  }[operatingStatus] || {
    className: 'is-unknown',
    text: 'Chưa rõ giờ',
  }

  status.className = `food-popup-status ${statusInfo.className}`
  status.textContent = statusInfo.text

  header.append(name)
  popup.append(header)

  // Ảnh
  const bannerId = restaurant.banner_mms_img_id
  const logoId = restaurant.logo_mms_img_id

  if (bannerId || logoId) {
    const image = document.createElement('img')

    image.className = 'food-popup-image'
    image.alt = restaurant.name
      ? `Ảnh ${restaurant.name}`
      : 'Ảnh quán ăn'

    image.loading = 'lazy'

    // Giữ trước chiều cao ảnh để popup không thay đổi
    // kích thước khi ảnh tải xong.
    image.style.width = '100%'
    image.style.height = '145px'
    image.style.objectFit = 'cover'

    image.dataset.bannerUrl = bannerId
      ? `https://down-tx-vn.img.susercontent.com/${bannerId}@resize_ss640x400!@crop_w640_h400_cT`
      : ''

    image.dataset.logoUrl = logoId
      ? `https://down-tx-vn.img.susercontent.com/${logoId}@resize_ss640x400!@crop_w640_h400_cT`
      : ''

    image.onerror = () => {
      const fallbackUrl = image.dataset.logoUrl

      if (
        fallbackUrl &&
        image.dataset.triedLogo !== 'true' &&
        image.src !== fallbackUrl
      ) {
        image.dataset.triedLogo = 'true'
        image.src = fallbackUrl
      } else {
        // Giữ nguyên không gian ảnh để popup không đổi chiều cao.
        image.style.visibility = 'hidden'
      }
    }

    popup.append(image)
  }

  // Địa chỉ
  const address = document.createElement('div')
  address.className = 'food-popup-address'
  address.textContent = restaurant.address || 'Chưa có địa chỉ'

  popup.append(address)

  // Danh mục
  const categories = Array.isArray(restaurant.categories)
    ? restaurant.categories.filter(Boolean)
    : []

  if (categories.length > 0) {
    const category = document.createElement('div')

    category.className = 'food-popup-category'
    category.textContent = categories.join(' · ')

    popup.append(category)
  }

  // Giờ hoạt động
  const operating = restaurant.operating || {}

  const openTime = formatTime(operating.open_time)
  const closeTime = formatTime(operating.close_time)

  const hours = document.createElement('div')
  hours.className = 'food-popup-hours'

  const clockIcon = document.createElement('span')
  clockIcon.className = 'food-popup-icon'
  clockIcon.textContent = '◷'

  const hoursText = document.createElement('span')

  if (openTime && closeTime) {
    hoursText.textContent = `${openTime} – ${closeTime}`
  } else {
    hoursText.textContent = 'Chưa cập nhật giờ hoạt động'
    hours.classList.add('hours-unavailable')
  }

  hours.append(clockIcon, hoursText)
  popup.append(hours)

  // Đánh giá
  const rating = Number(restaurant.rating)

  if (Number.isFinite(rating) && rating > 0) {
    const ratingRow = document.createElement('div')
    ratingRow.className = 'food-popup-rating'

    const star = document.createElement('span')
    star.className = 'food-popup-star'
    star.textContent = '★'

    const ratingText = document.createElement('strong')
    ratingText.textContent = rating.toFixed(1)

    ratingRow.append(star, ratingText)

    const totalReview = Number(restaurant.total_review)

    if (Number.isFinite(totalReview) && totalReview > 0) {
      const reviewText = document.createElement('span')

      reviewText.className = 'food-popup-review'
      reviewText.textContent =
        `(${totalReview.toLocaleString('vi-VN')} đánh giá)`

      ratingRow.append(reviewText)
    }

    popup.append(ratingRow)
  }

// Footer: trạng thái + link quán
  const footer = document.createElement('div')
  footer.className = 'food-popup-footer'
  
  footer.append(status)
  
  // Link quán
  const url = restaurant.url || restaurant.restaurant_url
  
  if (typeof url === 'string') {
    try {
      const safeUrl = new URL(url)
  
      if (['http:', 'https:'].includes(safeUrl.protocol)) {
        const link = document.createElement('a')
  
        link.className = 'food-popup-link'
        link.href = safeUrl.href
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        link.textContent = 'Xem quán ăn →'
  
        footer.append(link)
      }
    } catch {
      // Bỏ qua URL không hợp lệ
    }
  }
  
  popup.append(footer)

  return popup
}

// =====================================================
// TÍNH TÂM BẢN ĐỒ ĐÍCH CHO POPUP
// =====================================================

// Không đưa marker vào tâm bản đồ trước.
//
// Đo khoảng cách từ marker đến tâm popup,
// sau đó tính trực tiếp tâm bản đồ cần đến.
//
// Kết quả: popup nằm giữa bản đồ ngay sau một lần flyTo.

const calculatePopupTargetCenter = (
  map,
  marker,
  popup,
  targetZoom,
  markerOffsetY = 0
) => {
  const popupElement = popup.getElement()

  if (!popupElement || !popupElement.isConnected) {
    return null
  }

  const mapRect = map.getContainer().getBoundingClientRect()
  const popupRect = popupElement.getBoundingClientRect()

  const markerPoint = map.latLngToContainerPoint(
    marker.getLatLng()
  )

  // Tâm toàn bộ popup, tính theo tọa độ bên trong bản đồ.
  const popupCenterX =
    (popupRect.left + popupRect.right) / 2 - mapRect.left

  const popupCenterY =
    (popupRect.top + popupRect.bottom) / 2 - mapRect.top

  // Độ lệch giữa tâm popup và vị trí marker.
  const offsetX = popupCenterX - markerPoint.x
  const offsetY = popupCenterY - markerPoint.y

  // Tọa độ pixel của marker ở mức zoom đích.
  const markerProjected = map.project(
    marker.getLatLng(),
    targetZoom
  )

  // Tâm bản đồ mới = vị trí marker + độ lệch popup.
  const targetProjected = markerProjected.add(
    L.point(offsetX, offsetY - markerOffsetY)
  )

  return map.unproject(targetProjected, targetZoom)
}

// =====================================================
// COMPONENT BẢN ĐỒ
// =====================================================

const GPS_MAX_AGE_MS = 2 * 60 * 1000
const GPS_MAX_ACCURACY_M = 1000

function RestaurantMap({
  restaurants = [],
  selectedRestaurant,
  onSelectRestaurant,
  onUserLocationChange,
  demandHeatmap = { points: [], total_orders: 0, total_cells: 0 },
  demandHeatmapError = '',
  isAuthenticated = false,
  onMarkOrderLocation,
}) {
  const mapRef = useRef(null)
  const mapInstance = useRef(null)

  const markersLayer = useRef(null)
  const markersById = useRef(new Map())

  const heatLayer = useRef(null)
  const radiusMaskLayer = useRef(null)
  const userLocationLayer = useRef(null)

  const onSelectRestaurantRef = useRef(onSelectRestaurant)

  // Xác định quán được chọn từ marker trên bản đồ
  const selectionSourceRef = useRef(null)

  const pendingMoveHandlerRef = useRef(null)

  const [selectionVersion, setSelectionVersion] = useState(0)

  const [showHeatmap, setShowHeatmap] = useState(false)
  const [heatMode, setHeatMode] = useState('density')
  const [heatRadiusKm, setHeatRadiusKm] = useState(3)
  const [locating, setLocating] = useState(false)
  const [gpsPosition, setGpsPosition] = useState(null)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [markingOrder, setMarkingOrder] = useState(false)
  const { confirm, toast } = useFeedback()

  useEffect(() => {
    if (!gpsPosition) return

    const remainingMs = Math.max(
      0,
      gpsPosition.capturedAt + GPS_MAX_AGE_MS - Date.now()
    )

    const timer = window.setTimeout(() => {
      setNowMs(Date.now())
    }, remainingMs + 50)

    return () => window.clearTimeout(timer)
  }, [gpsPosition])

  useEffect(() => {
    if (showHeatmap && heatMode === 'demand' && demandHeatmapError) {
      toast.error(demandHeatmapError)
    }
  }, [showHeatmap, heatMode, demandHeatmapError, toast])

  useEffect(() => {
    onSelectRestaurantRef.current = onSelectRestaurant
  }, [onSelectRestaurant])

  // =====================================================
  // 1. KHỞI TẠO BẢN ĐỒ
  // =====================================================

  useEffect(() => {
    if (mapInstance.current || !mapRef.current) return

    const map = L.map(mapRef.current, {
      zoomControl: false,
    }).setView([10.7769, 106.7009], 12)

    mapInstance.current = map

    // Click nền bản đồ để bỏ chọn quán
    map.on('click', () => {
      if (pendingMoveHandlerRef.current) {
        map.off('moveend', pendingMoveHandlerRef.current)
        pendingMoveHandlerRef.current = null
      }

      map.stop()
      map.closePopup()

      onSelectRestaurantRef.current?.(null)
    })

    L.control.zoom({
      position: 'bottomleft',
    }).addTo(map)

    L.tileLayer(
      `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${GEOAPIFY_API_KEY}`,
      {
        attribution: '© OpenStreetMap © Geoapify',
        maxZoom: 20,
      }
    ).addTo(map)

    markersLayer.current = L.layerGroup().addTo(map)
    userLocationLayer.current = L.layerGroup().addTo(map)
    const markersMap = markersById.current

    // Popup mở: chỉ tải ảnh, không tự di chuyển bản đồ.
    map.on('popupopen', ({ popup }) => {
      const popupElement = popup.getElement()

      if (!popupElement?.querySelector('.food-popup')) return

      const image = popupElement.querySelector(
        '.food-popup-image'
      )

      if (image && image.dataset.loaded !== 'true') {
        image.dataset.loaded = 'true'

        image.src =
          image.dataset.bannerUrl ||
          image.dataset.logoUrl
      }
    })

    requestAnimationFrame(() => {
      map.invalidateSize()
    })

    return () => {
      if (pendingMoveHandlerRef.current) {
        map.off('moveend', pendingMoveHandlerRef.current)
        pendingMoveHandlerRef.current = null
      }

      map.remove()

      mapInstance.current = null
      markersLayer.current = null
      heatLayer.current = null
      radiusMaskLayer.current = null
      userLocationLayer.current = null

      markersMap.clear()
    }
  }, [])

  // =====================================================
  // 2. ĐỊNH VỊ VỊ TRÍ HIỆN TẠI
  // =====================================================

  const handleLocateMe = () => {
    const map = mapInstance.current

    if (!map) return

    if (!navigator.geolocation) {
      toast.error('Trình duyệt không hỗ trợ định vị')
      return
    }

    setLocating(true)

    map.once('locationfound', (event) => {
      const capturedAt = Date.now()

      setLocating(false)
      setGpsPosition({
        latitude: event.latlng.lat,
        longitude: event.latlng.lng,
        accuracy: Number(event.accuracy),
        capturedAt,
      })
      setNowMs(capturedAt)

      if (userLocationLayer.current) {
        userLocationLayer.current.clearLayers()

        L.circle(event.latlng, {
          radius: event.accuracy,
          color: '#2389d5',
          weight: 1,
          fillColor: '#2389d5',
          fillOpacity: 0.10,
        }).addTo(userLocationLayer.current)

        L.circleMarker(event.latlng, {
          radius: 8,
          color: '#ffffff',
          weight: 3,
          fillColor: '#1685d1',
          fillOpacity: 1,
          bubblingMouseEvents: false,
        })
          .bindPopup('Vị trí hiện tại của bạn')
          .addTo(userLocationLayer.current)
      }

      // Gửi tọa độ GPS về App để cập nhật thời tiết
      onUserLocationChange?.({
        latitude: event.latlng.lat,
        longitude: event.latlng.lng,
      })

      map.flyTo(
        event.latlng,
        14,
        {
          duration: 0.7,
        }
      )
    })

    map.once('locationerror', (event) => {
      setLocating(false)
      toast.error(
        event.message || 'Không thể xác định vị trí hiện tại'
      )
    })

    map.locate({
      setView: false,
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 10000,
    })
  }

  const validateMarkOrder = () => {
    if (!isAuthenticated) {
      toast.warning('Vui lòng đăng nhập để đánh dấu nhận đơn.')
      return false
    }

    if (!gpsPosition) {
      toast.warning('Vui lòng nhấn "Vị trí của tôi" để lấy GPS trước.')
      return false
    }

    if (Date.now() - gpsPosition.capturedAt > GPS_MAX_AGE_MS) {
      setNowMs(Date.now())
      toast.warning('Vị trí GPS đã quá 2 phút. Vui lòng nhấn "Vị trí của tôi" lại.')
      return false
    }

    if (
      !Number.isFinite(gpsPosition.accuracy) ||
      gpsPosition.accuracy <= 0 ||
      gpsPosition.accuracy > GPS_MAX_ACCURACY_M
    ) {
      toast.error('GPS chưa đủ chính xác (sai số > 1000m). Vui lòng định vị lại.')
      return false
    }

    return Boolean(onMarkOrderLocation)
  }

  const handleRequestMarkOrder = () => {
    if (markingOrder) return
    if (!validateMarkOrder()) return

    confirm({
      message: 'Xác nhận đã nhận được đơn hàng tại vị trí này?',
      confirmText: 'Xác nhận',
      cancelText: 'Hủy',
      tone: 'default',
      onConfirm: async () => {
        if (!validateMarkOrder()) return
        setMarkingOrder(true)
        try {
          await onMarkOrderLocation({
            latitude: gpsPosition.latitude,
            longitude: gpsPosition.longitude,
            accuracy_m: gpsPosition.accuracy,
          })
          setGpsPosition(null)
          toast.success(
            'Đã ghi nhận vị trí nhận đơn. Nhấn "Vị trí của tôi" để lấy vị trí mới cho lượt tiếp theo.'
          )
        } finally {
          setMarkingOrder(false)
        }
      },
    })
  }

  // =====================================================
  // 3. TẠO VÀ CẬP NHẬT MARKER
  // =====================================================

  useEffect(() => {
    const map = mapInstance.current

    if (!map || !markersLayer.current) return

    markersLayer.current.clearLayers()
    markersById.current.clear()

    restaurants.forEach((restaurant, index) => {
      const lat = Number(
        restaurant.latitude ?? restaurant.lat
      )

      const lng = Number(
        restaurant.longitude ?? restaurant.lng
      )

      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        Math.abs(lat) > 90 ||
        Math.abs(lng) > 180
      ) {
        return
      }

      const id = getId(restaurant, index)

      const operatingStatus =
        restaurant.operatingStatus || 'unknown'

      const markerColor =
        STATUS_COLORS[operatingStatus] ||
        STATUS_COLORS.unknown

      const marker = L.circleMarker(
        [lat, lng],
        {
          radius: 7,
          color: markerColor.color,
          fillColor: markerColor.fillColor,
          fillOpacity: 0.9,
          weight: 1,
          bubblingMouseEvents: false,
        }
      )

      marker.options.restaurantId = id
      marker.options.operatingStatus = operatingStatus

      const popupContent = createRestaurantPopup(
        restaurant,
        operatingStatus
      )

      const popup = L.popup({
        className: 'foodradar-popup',
        minWidth: 200,
        maxWidth: 250,
        autoPan: false,
        closeButton: true,
      })

      popup.setContent(popupContent)

      marker.options.restaurantPopup = popup

      // Marker chỉ cập nhật lựa chọn.
      // Không tự mở popup hoặc di chuyển bản đồ.
      marker.on('click', () => {
        selectionSourceRef.current = 'map'

        onSelectRestaurantRef.current?.(restaurant)

        setSelectionVersion((version) => version + 1)
      })

      marker.addTo(markersLayer.current)

      markersById.current.set(id, marker)
    })
  }, [restaurants])

  // =====================================================
  // 4. CẬP NHẬT HEATMAP
  // =====================================================

  const isGpsExpired = Boolean(
    gpsPosition && nowMs - gpsPosition.capturedAt > GPS_MAX_AGE_MS
  )
  const isGpsInaccurate = Boolean(
    gpsPosition &&
      (!Number.isFinite(gpsPosition.accuracy) ||
        gpsPosition.accuracy <= 0 ||
        gpsPosition.accuracy > GPS_MAX_ACCURACY_M)
  )
  const isGpsValid = Boolean(
    gpsPosition &&
      Number.isFinite(gpsPosition.latitude) &&
      Number.isFinite(gpsPosition.longitude) &&
      Math.abs(gpsPosition.latitude) <= 90 &&
      Math.abs(gpsPosition.longitude) <= 180 &&
      !isGpsExpired &&
      !isGpsInaccurate
  )

  useEffect(() => {
    const map = mapInstance.current

    if (!map) return

    if (!showHeatmap || !isGpsValid) {
      if (
        radiusMaskLayer.current &&
        map.hasLayer(radiusMaskLayer.current)
      ) {
        map.removeLayer(radiusMaskLayer.current)
      }

      return
    }

    const holePoints = createCircleHolePoints(
      gpsPosition.latitude,
      gpsPosition.longitude,
      heatRadiusKm
    )
    const latLngs = [WORLD_OUTER_RING, holePoints]

    if (!radiusMaskLayer.current) {
      radiusMaskLayer.current = L.polygon(latLngs, {
        interactive: false,
        bubblingMouseEvents: false,
        stroke: true,
        color: 'rgba(15, 23, 42, 0.35)',
        weight: 1.5,
        fillColor: '#020617',
        fillOpacity: 0.55,
      })
    } else {
      radiusMaskLayer.current.setLatLngs(latLngs)
    }

    if (!map.hasLayer(radiusMaskLayer.current)) {
      radiusMaskLayer.current.addTo(map)
    }
  }, [showHeatmap, isGpsValid, gpsPosition, heatRadiusKm])

  useEffect(() => {
    const map = mapInstance.current

    if (!map || !markersLayer.current) return

    if (showHeatmap) {
      if (map.hasLayer(markersLayer.current)) {
        map.removeLayer(markersLayer.current)
      }
    } else if (!map.hasLayer(markersLayer.current)) {
      markersLayer.current.addTo(map)
    }
  }, [showHeatmap])

  useEffect(() => {
    if (showHeatmap && !isGpsValid) {
      toast.info(
        'Vui lòng nhấn Vị trí của tôi để lấy GPS hợp lệ trước khi xem bản đồ nhiệt.'
      )
    }
  }, [showHeatmap, isGpsValid, toast])

  useEffect(() => {
    const map = mapInstance.current

    if (!map) return

    if (!showHeatmap || !isGpsValid) {
      if (heatLayer.current) {
        heatLayer.current.setLatLngs([])

        if (map.hasLayer(heatLayer.current)) {
          map.removeLayer(heatLayer.current)
        }
      }

      return
    }

    let points

    if (heatMode === 'demand') {
      const rawPoints = Array.isArray(demandHeatmap?.points)
        ? demandHeatmap.points
        : []

      const validDemandPoints = rawPoints
        .map((point) => ({
          lat: Number(point?.lat),
          lng: Number(point?.lng),
          count: Number(point?.count),
        }))
        .filter(
          (point) =>
            Number.isFinite(point.lat) &&
            Number.isFinite(point.lng) &&
            Math.abs(point.lat) <= 90 &&
            Math.abs(point.lng) <= 180 &&
            Number.isFinite(point.count) &&
            point.count > 0 &&
            getDistanceKm(
              gpsPosition.latitude,
              gpsPosition.longitude,
              point.lat,
              point.lng
            ) <= heatRadiusKm
        )

      const maxCount = Math.max(
        0,
        ...validDemandPoints.map((point) => point.count)
      )

      points =
        maxCount > 0
          ? validDemandPoints.map((point) => [
              point.lat,
              point.lng,
              Math.log1p(point.count) / Math.log1p(maxCount),
            ])
          : []
    } else {
      // Tìm số lượt đánh giá lớn nhất trong danh sách quán.
      // Dùng làm mốc chuẩn hóa cường độ nhiệt.
      const maxReviewCount = Math.max(
        0,
        ...restaurants.map(getReviewCount)
      )

      points = restaurants
        .map((restaurant) => {
          const lat = Number(
            restaurant.latitude ?? restaurant.lat
          )

          const lng = Number(
            restaurant.longitude ?? restaurant.lng
          )

          const rating = Number(restaurant.rating)
          const reviewCount = getReviewCount(restaurant)

          if (
            !Number.isFinite(lat) ||
            !Number.isFinite(lng) ||
            Math.abs(lat) > 90 ||
            Math.abs(lng) > 180 ||
            getDistanceKm(
              gpsPosition.latitude,
              gpsPosition.longitude,
              lat,
              lng
            ) > heatRadiusKm
          ) {
            return null
          }

          let intensity = 1

          if (heatMode === 'open') {
            intensity =
              restaurant.operatingStatus === 'open'
                ? 1
                : 0.2
          }

          if (heatMode === 'quality') {
            intensity = Number.isFinite(rating)
              ? Math.max(0.1, Math.min(rating / 5, 1))
              : 0.2
          }

          // Chế độ lượt đánh giá:
          // Chuẩn hóa theo logarit để hạn chế chênh lệch
          // quá lớn giữa quán có nhiều và ít đánh giá.
          if (heatMode === 'reviews') {
            intensity =
              reviewCount > 0 && maxReviewCount > 0
                ? Math.log1p(reviewCount) /
                  Math.log1p(maxReviewCount)
                : 0.05
          }

          return [lat, lng, intensity]
        })
        .filter(Boolean)
    }

    if (points.length === 0) {
      if (heatLayer.current) {
        heatLayer.current.setLatLngs([])
    
        if (map.hasLayer(heatLayer.current)) {
          map.removeLayer(heatLayer.current)
        }
      }
    
      return
    }
    
    if (!heatLayer.current) {
      heatLayer.current = new HeatLayer(points, {
        radius: 27,
        blur: 22,
        maxZoom: 17,
        max: 1,
        minOpacity: 0.3,
        gradient: {
          0.2: '#2563eb',
          0.4: '#06b6d4',
          0.6: '#84cc16',
          0.8: '#facc15',
          1: '#ef4444',
        },
      })
    } else {
      heatLayer.current.setLatLngs(points)
    }
    
    if (!map.hasLayer(heatLayer.current)) {
      heatLayer.current.addTo(map)
    }
  }, [
    restaurants,
    demandHeatmap,
    showHeatmap,
    heatMode,
    heatRadiusKm,
    gpsPosition,
    isGpsValid,
  ])

  // =====================================================
  // 5. XỬ LÝ CHỌN QUÁN
  // =====================================================

  useEffect(() => {
    const map = mapInstance.current

    if (!map) return

    let cancelled = false
    let animationFrameId = null

    // Hủy chuyển động và listener cũ
    if (pendingMoveHandlerRef.current) {
      map.off('moveend', pendingMoveHandlerRef.current)
      pendingMoveHandlerRef.current = null
    }

    map.stop()

    // Đóng popup cũ
    map.closePopup()

    // Khôi phục trạng thái marker
    markersById.current.forEach((marker) => {
      const markerColor =
        STATUS_COLORS[marker.options.operatingStatus] ||
        STATUS_COLORS.unknown

      marker.setStyle({
        radius: 7,
        weight: 1,
        color: markerColor.color,
        fillColor: markerColor.fillColor,
      })
    })

    // Không còn quán được chọn
    if (!selectedRestaurant) {
      return
    }

    const selectedId = String(
      selectedRestaurant.restaurant_id ??
      selectedRestaurant.id ??
      ''
    )

    const marker = markersById.current.get(selectedId)

    if (!marker) return

    // Highlight marker, giữ kích thước cố định
    marker.setStyle({
      radius: 7,
      weight: 2,
      color: '#f59e0b',
      fillColor: '#fbbf24',
    })

    const popup = marker.options.restaurantPopup

    if (!popup) return

    // Click marker trên bản đồ: giữ nguyên zoom hiện tại.
    // Chọn từ danh sách: giữ hành vi cũ, tối thiểu zoom 16.
    const selectionSource = selectionSourceRef.current
    selectionSourceRef.current = null

    const targetZoom =
      selectionSource === 'map'
        ? map.getZoom()
        : Math.max(map.getZoom(), 16)

    // Mở popup tại vị trí hiện tại để Leaflet tạo DOM.
    // Không pan hoặc flyTo marker vào tâm bản đồ.
    popup
      .setLatLng(marker.getLatLng())
      .openOn(map)

    const popupElement = popup.getElement()

    if (!popupElement) return

    // Ẩn popup trong lúc đo và di chuyển.
    // Marker vẫn hiển thị và di chuyển bình thường.
    popupElement.style.visibility = 'hidden'

    animationFrameId = requestAnimationFrame(() => {
      if (cancelled || !map.hasLayer(marker)) return

      const currentZoom = map.getZoom()

      const markerOffsetY =
        selectionSource === 'map'
          ? 0
          : currentZoom >= 16
            ? 45
            : 45 + (16 - currentZoom) * 15

      const targetCenter = calculatePopupTargetCenter(
        map,
        marker,
        popup,
        targetZoom,
        markerOffsetY
      )

      if (!targetCenter) {
        popupElement.style.visibility = 'visible'
        return
      }

      const currentCenter = map.getCenter()

      const distance = currentCenter.distanceTo(targetCenter)
      const zoomDifference = Math.abs(map.getZoom() - targetZoom)

      // Đã ở đúng vị trí thì không cần chuyển động.
      if (distance < 0.5 && zoomDifference < 0.01) {
        popupElement.style.visibility = 'visible'
        return
      }

      // Chỉ có một lần di chuyển:
      // đến thẳng tâm bản đồ đã tính cho popup.
      const showPopupAfterMove = () => {
        pendingMoveHandlerRef.current = null

        if (cancelled) return

        const currentPopupElement = popup.getElement()

        if (currentPopupElement) {
          currentPopupElement.style.visibility = 'visible'
        }
      }

      pendingMoveHandlerRef.current = showPopupAfterMove

      map.once('moveend', showPopupAfterMove)

      // Chỉ di chuyển tâm bản đồ, tuyệt đối không thay đổi zoom.
      map.panTo(targetCenter, {
        animate: true,
        duration: 0.7,
        easeLinearity: 0.25,
      })
    })

    return () => {
      cancelled = true

      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId)
      }

      if (pendingMoveHandlerRef.current) {
        map.off('moveend', pendingMoveHandlerRef.current)
        pendingMoveHandlerRef.current = null
      }

      map.stop()
    }
  }, [selectedRestaurant, restaurants, selectionVersion])

  // =====================================================
  // 6. GIAO DIỆN
  // =====================================================

  const canMarkOrder = Boolean(
    isAuthenticated &&
      gpsPosition &&
      !isGpsExpired &&
      !isGpsInaccurate &&
      !markingOrder
  )

  let markOrderTitle = 'Đánh dấu vị trí nhận đơn tại tọa độ GPS vừa lấy'
  if (!isAuthenticated) {
    markOrderTitle = 'Vui lòng đăng nhập để đánh dấu nhận đơn'
  } else if (!gpsPosition) {
    markOrderTitle = 'Nhấn "Vị trí của tôi" để lấy GPS trước'
  } else if (isGpsExpired) {
    markOrderTitle = 'Vị trí GPS đã quá 2 phút, vui lòng lấy lại vị trí'
  } else if (isGpsInaccurate) {
    markOrderTitle = 'GPS chưa đủ chính xác (sai số vượt quá 1000m)'
  }

  return (
    <div className="map-container">
      <div
        ref={mapRef}
        className="leaflet-map"
        style={{
          height: '100%',
          minHeight: '100%',
          width: '100%',
        }}
      />

      <div className="map-tools">
        <button
          type="button"
          className={
            showHeatmap
              ? 'map-tool active'
              : 'map-tool'
          }
          onClick={() =>
            setShowHeatmap((value) => !value)
          }
          aria-label={
            showHeatmap
              ? 'Tắt bản đồ nhiệt'
              : 'Bật bản đồ nhiệt'
          }
        >
          {showHeatmap ? 'Tắt nhiệt' : 'Bản đồ nhiệt'}
        </button>

        {showHeatmap && (
          <>
            <select
              value={heatMode}
              onChange={(e) =>
                setHeatMode(e.target.value)
              }
              aria-label="Chế độ bản đồ nhiệt"
            >
              <option value="density">Mật độ</option>
              <option value="open">Đang mở</option>
              <option value="quality">Chất lượng</option>
              <option value="reviews">Lượt đánh giá</option>
              <option value="demand">Đã từng nhận</option>
            </select>

            <select
              value={heatRadiusKm}
              onChange={(e) =>
                setHeatRadiusKm(Number(e.target.value))
              }
              aria-label="Bán kính bản đồ nhiệt"
            >
              <option value={1}>1 km</option>
              <option value={3}>3 km</option>
              <option value={5}>5 km</option>
              <option value={10}>10 km</option>
            </select>
          </>
        )}

        <div className="map-location-actions">
          <button
            type="button"
            className="map-tool locate-button"
            onClick={handleLocateMe}
            disabled={locating}
            aria-label="Xác định vị trí của tôi"
            title="Xác định vị trí hiện tại"
          >
            {locating
              ? 'Đang tìm...'
              : '◎ Vị trí của tôi'}
          </button>

          <button
            type="button"
            className="map-tool mark-order-button"
            onClick={handleRequestMarkOrder}
            disabled={!canMarkOrder}
            aria-label="Đánh dấu nhận đơn"
            title={markOrderTitle}
          >
            {markingOrder ? 'Đang lưu...' : 'Đánh dấu nhận đơn'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default memo(RestaurantMap)
