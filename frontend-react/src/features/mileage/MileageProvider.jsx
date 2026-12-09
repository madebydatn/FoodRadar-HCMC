
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useFeedback } from '../../components/FeedbackContext'
import { mileageApi, getStoredToken, storeToken } from './mileageService'
import { INVALID_ODO_MESSAGE, validateOdo } from './odoValidation'
import { useOverlayBack } from '../navigation/useOverlayBack'
import './Mileage.css'

const MileageContext = createContext(null)

export function AuthScreen({ onClose, onAuthenticated }) {
  const [mode, setMode] = useState('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { login, register, globalError } = useMileage()

  const submit = async (event) => {
    event.preventDefault()
    setError('')

    if (mode === 'register' && password !== confirmPassword) {
      setError('Mật khẩu nhập lại không khớp.')
      return
    }

    setBusy(true)
    try {
      if (mode === 'register') await register(username.trim(), password)
      else await login(username.trim(), password)

      if (onAuthenticated) onAuthenticated()
      else onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mileage-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="mileage-modal mileage-auth-modal" role="dialog" aria-modal="true" aria-labelledby="mileage-auth-title">
        <button
          className="mileage-close-button mileage-auth-close"
          type="button"
          onClick={onClose}
          aria-label="Đóng"
        >×</button>

        <form className="mileage-auth-card" onSubmit={submit}>
          <div className="mileage-auth-brand">FoodRadar <span>HCMC</span></div>
          <h1 id="mileage-auth-title">{mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</h1>
          <p className="mileage-muted">Đăng nhập để quản lý ODO ca làm việc.</p>

          {globalError && <div className="mileage-alert mileage-alert-error">{globalError}</div>}

          <label htmlFor="mileage-username">Tên đăng nhập</label>
          <input
            id="mileage-username"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            minLength={3}
            maxLength={24}
            pattern="[A-Za-z0-9._\-]{3,24}"
            required
            placeholder="Ví dụ: ngodat123"
          />

          <label htmlFor="mileage-password">Mật khẩu</label>
          <input
            id="mileage-password"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={8}
            maxLength={128}
            required
            placeholder="Tối thiểu 8 ký tự"
          />

          {mode === 'register' && (
            <>
              <label htmlFor="mileage-confirm-password">Nhập lại mật khẩu</label>
              <input
                id="mileage-confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                minLength={8}
                maxLength={128}
                required
                placeholder="Nhập lại mật khẩu"
              />
              <small className="mileage-hint">
                Username gồm 3–24 ký tự: chữ, số, dấu chấm, gạch dưới hoặc gạch ngang.
              </small>
            </>
          )}

          {error && <div className="mileage-alert mileage-alert-error" role="alert">{error}</div>}

          <button className="mileage-primary-button" type="submit" disabled={busy}>
            {busy ? 'Đang xử lý...' : mode === 'login' ? 'Đăng nhập' : 'Đăng ký và sử dụng ngay'}
          </button>

          <div className="mileage-auth-switch">
            {mode === 'login' ? 'Chưa có tài khoản?' : 'Đã có tài khoản?'}{' '}
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login')
                setError('')
              }}
            >
              {mode === 'login' ? 'Đăng ký' : 'Đăng nhập'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}


export function MileageProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken())
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [currentShift, setCurrentShift] = useState(null)
  const [globalError, setGlobalError] = useState('')
  
  useEffect(() => {
    const handleAuthExpired = (event) => {
      setToken('')
      setUser(null)
      setCurrentShift(null)
      setGlobalError(
        event.detail?.message ||
        'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
      )
    }
  
    window.addEventListener(
      'foodradar-mileage-auth-expired',
      handleAuthExpired
    )
  
    return () => {
      window.removeEventListener(
        'foodradar-mileage-auth-expired',
        handleAuthExpired
      )
    }
  }, [])

  const refreshCurrentShift = useCallback(async (activeToken = token) => {
    if (!activeToken) {
      setCurrentShift(null)
      return null
    }
    const result = await mileageApi.currentShift(activeToken)
    setCurrentShift(result.shift)
    return result.shift
  }, [token])

  const acceptSession = useCallback(async (result) => {
    storeToken(result.token)
    setToken(result.token)
    setUser(result.user)
    setGlobalError('')
    const current = await mileageApi.currentShift(result.token)
    setCurrentShift(current.shift)
  }, [])

  const login = useCallback(async (username, password) => {
    const result = await mileageApi.login(username, password)
    await acceptSession(result)
  }, [acceptSession])

  const register = useCallback(async (username, password) => {
    const result = await mileageApi.register(username, password)
    await acceptSession(result)
  }, [acceptSession])

  const logout = useCallback(async () => {
    const activeToken = token
    storeToken('')
    setToken('')
    setUser(null)
    setCurrentShift(null)
    if (activeToken) {
      try { await mileageApi.logout(activeToken) } catch { /* phiên ở client đã được xóa */ }
    }
  }, [token])

  const startShift = useCallback(async (startKm) => {
    const result = await mileageApi.startShift(token, startKm)
    setCurrentShift(result.shift)
    return result.shift
  }, [token])

  const endShift = useCallback(async (shiftId, endKm, quoteToken) => {
    const result = await mileageApi.endShift(
      token,
      shiftId,
      endKm,
      quoteToken
    )
  
    setCurrentShift(null)
    return result.shift
  }, [token])

  const recordOrderLocation = useCallback(async (location) => {
    if (!token) {
      throw new Error('Vui lòng đăng nhập để đánh dấu nhận đơn.')
    }
    return mileageApi.recordOrderLocation(token, location)
  }, [token])

  useEffect(() => {
    let cancelled = false
    const restore = async () => {
      if (!token) {
        setLoading(false)
        return
      }
      try {
        const result = await mileageApi.me(token)
        if (cancelled) return
        setUser(result.user)
        await refreshCurrentShift(token)
      } catch (error) {
        if (!cancelled) {
          storeToken('')
          setToken('')
          setUser(null)
          setCurrentShift(null)
          setGlobalError(error.message)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    restore()
    return () => { cancelled = true }
  }, [token, refreshCurrentShift])

  const value = useMemo(() => ({
    token, user, loading, currentShift, globalError,
    login, register, logout, startShift, endShift, refreshCurrentShift,
    recordOrderLocation,
  }), [token, user, loading, currentShift, globalError, login, register, logout, startShift, endShift, refreshCurrentShift, recordOrderLocation])

  return (
    <MileageContext.Provider value={value}>
      {children}
    </MileageContext.Provider>
  )
}

export function useMileage() {
  const value = useContext(MileageContext)
  if (!value) throw new Error('useMileage phải được sử dụng bên trong MileageProvider.')
  return value
}

function formatVnd(value) {
  if (value === null || value === undefined || value === '') return '—'

  return `${Math.round(Number(value)).toLocaleString('vi-VN')} đ`
}

function getOrdersSignature(orders) {
  return JSON.stringify(orders.map((order) => [
    order.id,
    order.created_at,
    order.fare,
    order.bonus,
    order.tip,
    order.total_income,
  ]))
}

function parseOrderFormValues(fareInput, bonusInput, tipInput) {
  const values = [
    fareInput,
    bonusInput === '' ? '0' : bonusInput,
    tipInput === '' ? '0' : tipInput,
  ]

  const valid = values.every(value =>
    /^\d+$/.test(String(value)) &&
    Number.isSafeInteger(Number(value))
  )

  if (!valid) {
    return { error: 'Các khoản tiền phải là số nguyên không âm.' }
  }

  const order = {
    fare: Number(fareInput),
    bonus: Number(bonusInput || 0),
    tip: Number(tipInput || 0),
  }

  if (!Number.isSafeInteger(order.fare + order.bonus + order.tip)) {
    return { error: 'Tổng thu nhập vượt giới hạn cho phép.' }
  }

  return { order }
}

function OrderCard({
  order,
  index,
  busy,
  isEditing,
  editValues,
  onEditChange,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
  idPrefix,
}) {
  return (
    <article className="mileage-order-card" key={order.id}>
      <div className="mileage-order-heading">
        <strong>Đơn #{index + 1}</strong>
        <small>{formatDateTime(order.created_at)}</small>
      </div>

      {isEditing ? (
        <form className="mileage-order-edit-form" onSubmit={onSaveEdit}>
          <label htmlFor={`${idPrefix}-fare-${order.id}`}>Cước chuyến (VNĐ)</label>
          <input
            id={`${idPrefix}-fare-${order.id}`}
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            required
            disabled={busy}
            value={editValues.fare}
            onChange={(event) => onEditChange('fare', event.target.value)}
            placeholder="Ví dụ: 35000"
          />

          <label htmlFor={`${idPrefix}-bonus-${order.id}`}>Thưởng (VNĐ)</label>
          <input
            id={`${idPrefix}-bonus-${order.id}`}
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            disabled={busy}
            value={editValues.bonus}
            onChange={(event) => onEditChange('bonus', event.target.value)}
            placeholder="0"
          />

          <label htmlFor={`${idPrefix}-tip-${order.id}`}>Típ (VNĐ)</label>
          <input
            id={`${idPrefix}-tip-${order.id}`}
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            disabled={busy}
            value={editValues.tip}
            onChange={(event) => onEditChange('tip', event.target.value)}
            placeholder="0"
          />

          <div className="mileage-order-edit-actions">
            <button
              type="submit"
              className="mileage-primary-button"
              disabled={busy || editValues.fare === ''}
            >
              {busy ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
            <button
              type="button"
              className="mileage-secondary-button"
              disabled={busy}
              onClick={onCancelEdit}
            >
              Hủy
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="mileage-order-values">
            <span>Cước chuyến: {formatVnd(order.fare)}</span>
            <span>Thưởng: {formatVnd(order.bonus)}</span>
            <span>Típ: {formatVnd(order.tip)}</span>
          </div>

          <div className="mileage-order-total">
            <strong>{formatVnd(order.total_income)}</strong>

            <div className="mileage-order-actions">
              <button
                type="button"
                className="mileage-order-edit-btn"
                disabled={busy}
                onClick={() => onStartEdit(order)}
              >
                Sửa
              </button>
              <button
                type="button"
                className="mileage-order-delete-btn"
                disabled={busy}
                onClick={() => onDelete(order)}
              >
                Xóa
              </button>
            </div>
          </div>
        </>
      )}
    </article>
  )
}

function preventInvalidOdoKey(event, setError) {
  if (
    event.key.length === 1 &&
    !/^\d$/.test(event.key) &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey
  ) {
    event.preventDefault()
    setError(INVALID_ODO_MESSAGE)
  }
}

function preventInvalidOdoInput(event, setError) {
  if (event.data && !/^\d+$/.test(event.data)) {
    event.preventDefault()
    setError(INVALID_ODO_MESSAGE)
  }
}

function preventInvalidOdoPaste(event, setError, minimum) {
  const pasted = event.clipboardData?.getData('text')
  if (typeof pasted !== 'string') return

  const validation = validateOdo(pasted, minimum)
  if (!validation.valid) {
    event.preventDefault()
    if (validation.error) setError(validation.error)
  }
}

function formatFuel(value) {
  if (value === null || value === undefined || value === '') return '—'

  return `${Number(value).toLocaleString('vi-VN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} lít`
}

function formatKm(value) {
  if (value === null || value === undefined || value === '') return '—'
  return `${Number(value).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`
}

function formatDateTime(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit',
    year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

function dateInVietnam(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(value))
}

function sumDistance(shifts, fromDate) {
  return shifts.reduce((total, shift) => {
    if (shift.status !== 'completed' || !shift.ended_at) return total
    const date = dateInVietnam(shift.ended_at)
    return date >= fromDate ? total + Number(shift.distance_km || 0) : total
  }, 0)
}

function MileagePanel({ onClose }) {
  const { token, user, currentShift, startShift, endShift } = useMileage()
  const [tab, setTab] = useState('shift')
  const [startKm, setStartKm] = useState('')
  const [endKm, setEndKm] = useState('')
  const [endOdoError, setEndOdoError] = useState('')
  const [history, setHistory] = useState([])

  const [selectedHistoryShiftId, setSelectedHistoryShiftId] = useState(null)
  const [historyOrders, setHistoryOrders] = useState([])
  const [historyOrdersBusy, setHistoryOrdersBusy] = useState(false)
  const [editingHistoryOrderId, setEditingHistoryOrderId] = useState(null)
  const [editHistoryOrderValues, setEditHistoryOrderValues] = useState({
    fare: '',
    bonus: '',
    tip: '',
  })

  const [lastShiftBusy, setLastShiftBusy] = useState(false)
  const [lastShiftMessage, setLastShiftMessage] = useState('')

  const [orders, setOrders] = useState([])
  const [ordersLoadedShiftId, setOrdersLoadedShiftId] = useState(null)
  const [confirmNoOrders, setConfirmNoOrders] = useState(false)
  const [orderFare, setOrderFare] = useState('')
  const [orderBonus, setOrderBonus] = useState('')
  const [orderTip, setOrderTip] = useState('')
  const [orderBusy, setOrderBusy] = useState(false)
  const [editingOrderId, setEditingOrderId] = useState(null)
  const [editingOrderShiftId, setEditingOrderShiftId] = useState(null)
  const [editOrderValues, setEditOrderValues] = useState({
    fare: '',
    bonus: '',
    tip: '',
  })
  const ordersSignatureRef = useRef('[]')
  const ordersShiftIdRef = useRef(null)
  const ordersVersionRef = useRef(0)
  const orderLoadRequestRef = useRef(0)

  const [overview, setOverview] = useState(null)
  const [users, setUsers] = useState([])
  const [allShifts, setAllShifts] = useState([])
  const [selectedUser, setSelectedUser] = useState('')
  
  const adminHistoryRef = useRef(null)
  const handleViewAccountShifts = (accountId) => {
    setSelectedUser(accountId)  
    requestAnimationFrame(() => {
      adminHistoryRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    })
  }  
  
  const [resetPasswords, setResetPasswords] = useState({})
  const [busy, setBusy] = useState(false)
  const { confirm, toast } = useFeedback()
  const setMessage = useCallback((text) => {
    if (text) toast.success(text)
  }, [toast])
  const setError = useCallback((text) => {
    if (text) toast.error(text)
  }, [toast])

  const [vehicle, setVehicle] = useState(undefined)
  const [vehicleName, setVehicleName] = useState('')
  const [fuelType, setFuelType] = useState('Xăng E5 RON 92 Mức 2')
  const [fuelPriceResult, setFuelPriceResult] = useState(null)
  const [fuelEfficiency, setFuelEfficiency] = useState('')
  const [vehicleBusy, setVehicleBusy] = useState(false)
  
  const [preview, setPreview] = useState(null)
  const [previewOrdersVersion, setPreviewOrdersVersion] = useState(null)
  const [manualMode, setManualMode] = useState(false)
  const [manualPrice, setManualPrice] = useState('')

  const clearPreview = () => {
    setPreview(null)
    setPreviewOrdersVersion(null)
  }

  const loadHistory = useCallback(async () => {
    const result = await mileageApi.shifts(token, 200)
    setHistory(result.shifts || [])
  }, [token])

  const handleOpenHistoryDetails = async (shiftId) => {
    setSelectedHistoryShiftId(shiftId)
    setHistoryOrders([])
    setEditingHistoryOrderId(null)
    setHistoryOrdersBusy(true)
    setError('')
    setMessage('')

    try {
      const result = await mileageApi.shiftOrders(token, shiftId)
      setHistoryOrders(result.orders || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setHistoryOrdersBusy(false)
    }
  }

  const handleBackToHistory = () => {
    setSelectedHistoryShiftId(null)
    setHistoryOrders([])
    setEditingHistoryOrderId(null)
    setHistoryOrdersBusy(false)
  }

  const handleStartEditHistoryOrder = (order) => {
    if (historyOrdersBusy) return
    setEditingHistoryOrderId(order.id)
    setEditHistoryOrderValues({
      fare: String(order.fare ?? ''),
      bonus: String(order.bonus ?? 0),
      tip: String(order.tip ?? 0),
    })
  }

  const handleCancelEditHistoryOrder = () => {
    if (historyOrdersBusy) return
    setEditingHistoryOrderId(null)
  }

  const handleChangeEditHistoryOrder = (field, value) => {
    setEditHistoryOrderValues((prev) => ({ ...prev, [field]: value }))
  }

  const handleSaveEditHistoryOrder = async (event) => {
    event.preventDefault()
    if (!editingHistoryOrderId || historyOrdersBusy) return

    const parsed = parseOrderFormValues(
      editHistoryOrderValues.fare,
      editHistoryOrderValues.bonus,
      editHistoryOrderValues.tip
    )

    if (parsed.error) {
      setError(parsed.error)
      return
    }

    setHistoryOrdersBusy(true)
    setError('')
    setMessage('')

    try {
      await mileageApi.updateShiftOrder(token, editingHistoryOrderId, parsed.order)
      const result = await mileageApi.shiftOrders(
        token,
        selectedHistoryShiftId
      )
      setHistoryOrders(result.orders || [])
      setEditingHistoryOrderId(null)
      toast.success('Đã cập nhật đơn hàng.')
    } catch (err) {
      setError(err.message)
    } finally {
      setHistoryOrdersBusy(false)
    }
  }

  const handleDeleteHistoryOrder = (order) => {
    confirm({
      title: 'Xóa đơn hàng',
      message: 'Bạn có chắc chắn muốn xóa đơn này khỏi lịch sử ca? Thu nhập của ca sẽ bị giảm tương ứng.',
      confirmText: 'Xóa đơn',
      cancelText: 'Hủy',
      tone: 'danger',
      onConfirm: async () => {
        setHistoryOrdersBusy(true)
        try {
          await mileageApi.deleteShiftOrder(token, order.id)
          if (editingHistoryOrderId === order.id) {
            setEditingHistoryOrderId(null)
          }
          const result = await mileageApi.shiftOrders(
            token,
            selectedHistoryShiftId
          )
          setHistoryOrders(result.orders || [])
          toast.success('Đã xóa đơn hàng khỏi lịch sử.')
        } finally {
          setHistoryOrdersBusy(false)
        }
      },
    })
  }
  
  const loadVehicle = useCallback(async () => {
    const result = await mileageApi.getVehicle(token)
    const saved = result.vehicle
  
    setVehicle(saved)
  
    if (saved) {
      setVehicleName(saved.vehicle_name || '')
      setFuelType(saved.fuel_type)
      setFuelEfficiency(String(saved.fuel_efficiency))
    }
  }, [token])
  
  useEffect(() => {
    loadVehicle().catch((err) => setError(err.message))
  }, [loadVehicle])

  useEffect(() => {
    if (tab !== 'vehicle') return undefined

    let active = true
    mileageApi.fuelPrice(token, fuelType)
      .then((result) => {
        if (!active) return

        const price = Number(result.fuel_price)
        setFuelPriceResult({
          fuelType,
          price: Number.isFinite(price) && price > 0 ? price : null,
          error: '',
        })
      })
      .catch((error) => {
        if (!active) return
        setFuelPriceResult({
          fuelType,
          price: null,
          error: error instanceof Error
            ? error.message
            : 'Không thể tải giá nhiên liệu hiện tại.',
        })
      })

    return () => { active = false }
  }, [token, fuelType, tab])

  const selectedFuelPrice = fuelPriceResult?.fuelType === fuelType
    ? fuelPriceResult
    : null
  const currentFuelEfficiency = fuelEfficiency.trim() === ''
    ? null
    : Number(fuelEfficiency)
  const savedFuelEfficiency =
    vehicle?.fuel_efficiency === null ||
    vehicle?.fuel_efficiency === undefined ||
    vehicle?.fuel_efficiency === ''
      ? null
      : Number(vehicle.fuel_efficiency)
  const hasValidVehicleConfiguration =
    fuelType.trim() !== '' &&
    currentFuelEfficiency !== null &&
    Number.isFinite(currentFuelEfficiency) &&
    currentFuelEfficiency > 0
  const hasVehicleConfigurationChanged = vehicle === null || (
    vehicle !== undefined && (
      vehicleName.trim() !== String(vehicle.vehicle_name ?? '').trim() ||
      fuelType !== String(vehicle.fuel_type ?? '') ||
      currentFuelEfficiency !== savedFuelEfficiency
    )
  )
  const canSaveVehicle =
    vehicle !== undefined &&
    hasValidVehicleConfiguration &&
    hasVehicleConfigurationChanged

  const deleteHistory = (account) => {
    confirm({
      title: 'Xóa lịch sử ca',
      message: `Bạn có chắc muốn xóa toàn bộ lịch sử ca đã kết thúc của ${account.username}?\n\nCa đang chạy sẽ được giữ nguyên. Tài khoản và quyền đăng nhập không bị ảnh hưởng.`,
      confirmText: 'Xóa lịch sử',
      cancelText: 'Hủy',
      tone: 'danger',
      onConfirm: async () => {
        setBusy(true)
        try {
          const result = await mileageApi.deleteCompletedShifts(
            token,
            account.id
          )
          await loadAdmin()
          toast.success(result.message)
        } finally {
          setBusy(false)
        }
      },
    })
  }

  const loadAdmin = useCallback(async () => {
    const [stats, accountResult, shiftResult] = await Promise.all([
      mileageApi.adminOverview(token), mileageApi.adminUsers(token), mileageApi.adminShifts(token, selectedUser),
    ])
    setOverview(stats)
    setUsers(accountResult.users || [])
    setAllShifts(shiftResult.shifts || [])
  }, [token, selectedUser])

  const deleteShift = (shift) => {
    confirm({
      title: 'Xóa ca làm việc',
      message: `Xóa ca làm việc của ${shift.username}?`,
      confirmText: 'Xóa ca',
      cancelText: 'Hủy',
      tone: 'danger',
      onConfirm: async () => {
        setBusy(true)
        try {
          const result = await mileageApi.deleteShift(token, shift.id)
          await loadAdmin()
          toast.success(result.message || 'Đã xóa ca làm việc.')
        } finally {
          setBusy(false)
        }
      },
    })
  }

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        setError('')
        if (tab === 'history') await loadHistory()
        if (tab === 'admin' && user.role === 'admin') await loadAdmin()
        if (!cancelled) setError('')
      } catch (err) {
        if (!cancelled) setError(err.message)
      }
    }
    load()
    return () => { cancelled = true }
  }, [tab, user.role, loadHistory, loadAdmin])

  const handleSaveVehicle = async (event) => {
    event.preventDefault()
    
    const efficiency = Number(fuelEfficiency)
  
    if (!Number.isFinite(efficiency) || efficiency <= 0) {
      setError('Mức tiêu hao phải lớn hơn 0 km/lít.')
      return
    }
  
    setVehicleBusy(true)
    setError('')
    setMessage('')
  
    try {
      const result = await mileageApi.saveVehicle(token, {
        vehicle_name: vehicleName.trim(),
        fuel_type: fuelType,
        fuel_efficiency: efficiency,
      })
  
      setVehicle(result.vehicle)
      setMessage('Đã lưu cấu hình xe.')
      clearPreview()
    } catch (err) {
      setError(err.message)
    } finally {
      setVehicleBusy(false)
    }
  }

  const handleStart = async (event) => {
    event.preventDefault()
    const odo = validateOdo(startKm)
    if (!odo.valid) {
      if (odo.error) setError(odo.error)
      return
    }

    setBusy(true); setError(''); setMessage('')
    try {
      await startShift(odo.value)
      setStartKm('')
      setMessage('Đã bắt đầu ca làm việc.')
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }

  const handleLoadLastOdo = async () => {
    setLastShiftBusy(true)
    setLastShiftMessage('')
    setError('')

    try {
      const result = await mileageApi.lastCompletedShift(token)
      const lastShift = result.last_shift

      if (!lastShift || lastShift.end_km === null || lastShift.end_km === undefined) {
        setLastShiftMessage(
          'Chưa có ca hoàn tất trước đó. Bạn có thể nhập ODO thủ công.'
        )
        return
      }

      const previousOdo = String(lastShift.end_km)
      const odo = validateOdo(previousOdo)
      if (!odo.valid) {
        setLastShiftMessage(
          'ODO ca trước không phải số nguyên hợp lệ. Vui lòng nhập ODO hiện tại bằng số nguyên.'
        )
        return
      }

      setStartKm(previousOdo)

      setLastShiftMessage(
        `Đã lấy ODO cuối ca trước: ${formatKm(lastShift.end_km)}`
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setLastShiftBusy(false)
    }
  }

  const replaceOrders = useCallback((nextOrders, shiftId) => {
    const updatedOrders = Array.isArray(nextOrders) ? nextOrders : []
    const signature = getOrdersSignature(updatedOrders)
    const changed = signature !== ordersSignatureRef.current ||
      shiftId !== ordersShiftIdRef.current

    if (changed) {
      ordersVersionRef.current += 1
      setPreview(null)
      setPreviewOrdersVersion(null)
      setConfirmNoOrders(false)
    }

    ordersSignatureRef.current = signature
    ordersShiftIdRef.current = shiftId
    setOrders(updatedOrders)
    setOrdersLoadedShiftId(shiftId)
    return updatedOrders
  }, [])

  const invalidateOrderState = () => {
    orderLoadRequestRef.current += 1
    ordersVersionRef.current += 1
    setOrdersLoadedShiftId(null)
    setPreview(null)
    setPreviewOrdersVersion(null)
    setConfirmNoOrders(false)
  }

  const loadOrders = useCallback(async (shiftId) => {
    const requestId = ++orderLoadRequestRef.current
    if (!shiftId) return []

    const result = await mileageApi.shiftOrders(token, shiftId)
    if (requestId !== orderLoadRequestRef.current) return []
    return replaceOrders(result.orders || [], shiftId)
  }, [token, replaceOrders])

  useEffect(() => {
    if (!currentShift?.id) {
      orderLoadRequestRef.current += 1
      return
    }

    loadOrders(currentShift.id).catch((err) => {
      setError(err.message)
    })
  }, [currentShift?.id, loadOrders, replaceOrders, setError])

  const validateOrderConfirmation = () => {
    if (ordersLoadedShiftId !== currentShift?.id) {
      setError('Đang tải danh sách đơn hàng. Vui lòng thử lại.')
      return false
    }
    if (orderBusy) {
      setError('Đang cập nhật danh sách đơn hàng. Vui lòng thử lại.')
      return false
    }
    if (orders.length === 0 && !confirmNoOrders) {
      setError('Vui lòng xác nhận ca này thực sự không phát sinh đơn hàng.')
      return false
    }
    return true
  }

  const handleAddOrder = async (event) => {
    event.preventDefault()

    const parsed = parseOrderFormValues(orderFare, orderBonus, orderTip)
    if (parsed.error) {
      setError(parsed.error)
      return
    }

    setOrderBusy(true)
    setError('')
    setMessage('')

    try {
      await mileageApi.createShiftOrder(
        token,
        currentShift.id,
        parsed.order
      )

      invalidateOrderState()
      await loadOrders(currentShift.id)

      setOrderFare('')
      setOrderBonus('')
      setOrderTip('')

      setMessage('Đã lưu đơn hàng.')
    } catch (err) {
      setError(err.message)
    } finally {
      setOrderBusy(false)
    }
  }

  const handleStartEditOrder = (order) => {
    if (orderBusy) return
    setEditingOrderId(order.id)
    setEditingOrderShiftId(currentShift?.id || null)
    setEditOrderValues({
      fare: String(order.fare ?? ''),
      bonus: String(order.bonus ?? 0),
      tip: String(order.tip ?? 0),
    })
  }

  const handleCancelEditOrder = () => {
    if (orderBusy) return
    setEditingOrderId(null)
    setEditingOrderShiftId(null)
  }

  const handleChangeEditOrder = (field, value) => {
    setEditOrderValues((prev) => ({ ...prev, [field]: value }))
  }

  const handleSaveEditOrder = async (event) => {
    event.preventDefault()
    if (!editingOrderId || orderBusy) return

    const parsed = parseOrderFormValues(
      editOrderValues.fare,
      editOrderValues.bonus,
      editOrderValues.tip
    )
    if (parsed.error) {
      setError(parsed.error)
      return
    }

    setOrderBusy(true)
    setError('')
    setMessage('')

    try {
      await mileageApi.updateShiftOrder(token, editingOrderId, parsed.order)
      invalidateOrderState()
      await loadOrders(currentShift.id)
      setEditingOrderId(null)
      setEditingOrderShiftId(null)
      setMessage('Đã cập nhật đơn hàng.')
    } catch (err) {
      setError(err.message)
    } finally {
      setOrderBusy(false)
    }
  }

  const handleDeleteOrder = (order) => {
    confirm({
      title: 'Xóa đơn hàng',
      message: 'Bạn có chắc chắn muốn xóa đơn này khỏi lịch sử ca? Thu nhập của ca sẽ bị giảm tương ứng.',
      confirmText: 'Xóa đơn',
      cancelText: 'Hủy',
      tone: 'danger',
      onConfirm: async () => {
        setOrderBusy(true)
        try {
          await mileageApi.deleteShiftOrder(token, order.id)
          if (editingOrderId === order.id) {
            setEditingOrderId(null)
          }
          invalidateOrderState()
          await loadOrders(currentShift.id)
          toast.success('Đã xóa đơn hàng.')
        } finally {
          setOrderBusy(false)
        }
      },
    })
  }

  const handleEnd = async (event) => {
    event.preventDefault()
    const odo = validateOdo(endKm, currentShift.start_km)
    if (!odo.valid) {
      if (odo.error) setError(odo.error)
      return
    }
    if (!validateOrderConfirmation()) return

    const ordersVersion = ordersVersionRef.current
  
    setBusy(true)
    setError('')
    setMessage('')
    clearPreview()
  
    try {
      const result = await mileageApi.previewFuel(
        token,
        currentShift.id,
        odo.value
      )
  
      if (!result.price_available) {
        setManualMode(true)
        setError(
          `${result.error} Bạn có thể nhập giá nhiên liệu thủ công.`
        )
        return
      }

      if (ordersVersion !== ordersVersionRef.current) {
        setError('Danh sách đơn đã thay đổi. Vui lòng xem trước chi phí lại.')
        return
      }
  
      setManualMode(false)
      setPreview(result)
      setPreviewOrdersVersion(ordersVersion)
    } catch (err) {
      setManualMode(true)
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  
  const handleManualPreview = async () => {
    const odo = validateOdo(endKm, currentShift.start_km)
    if (!odo.valid) {
      if (odo.error) setError(odo.error)
      return
    }
    if (!validateOrderConfirmation()) return

    const price = Number(manualPrice)
  
    if (!Number.isFinite(price) || price <= 0) {
      setError('Giá nhiên liệu phải lớn hơn 0.')
      return
    }
  
    const ordersVersion = ordersVersionRef.current
    setBusy(true)
    setError('')
    clearPreview()
  
    try {
      const result = await mileageApi.previewFuel(
        token,
        currentShift.id,
        odo.value,
        price
      )
  
      if (!result.price_available) {
        throw new Error(result.error || 'Không thể tính chi phí.')
      }

      if (ordersVersion !== ordersVersionRef.current) {
        setError('Danh sách đơn đã thay đổi. Vui lòng xem trước chi phí lại.')
        return
      }
  
      setPreview(result)
      setPreviewOrdersVersion(ordersVersion)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  
  const handleConfirmEnd = async () => {
    const odo = validateOdo(endKm, currentShift.start_km)
    if (!odo.valid) {
      if (odo.error) setError(odo.error)
      return
    }
    if (!validateOrderConfirmation()) return
    if (!preview?.quote_token) {
      setError('Vui lòng xem trước chi phí trước khi xác nhận.')
      return
    }
    if (previewOrdersVersion !== ordersVersionRef.current) {
      clearPreview()
      setError('Danh sách đơn đã thay đổi. Vui lòng xem trước chi phí lại.')
      return
    }
  
    setBusy(true)
    setError('')
  
    try {
      const shift = await endShift(
        currentShift.id,
        odo.value,
        preview.quote_token
      )
  
      setEndKm('')
      clearPreview()
      setConfirmNoOrders(false)
      setManualPrice('')
      setManualMode(false)
  
      setMessage(
        `Đã kết thúc ca. Quãng đường: ${formatKm(shift.distance_km)}. Chi phí nhiên liệu: ${formatVnd(shift.fuel_cost)}.`
      )
  
      await loadHistory()
    } catch (err) {
      setError(err.message)
  
      if (err.message.includes('Cấu hình xe đã thay đổi')) {
        clearPreview()
        setManualMode(false)
      }
    } finally {
      setBusy(false)
    }
  }

  const updateAccount = async (target, changes) => {
    setBusy(true)
    try {
      await mileageApi.updateUser(token, target.id, changes)
      await loadAdmin()
      toast.success(`Đã cập nhật tài khoản ${target.username}.`)
    } finally {
      setBusy(false)
    }
  }

  const handleToggleStatus = (account) => {
    const isActive = account.status === 'active'
    const nextAction = isActive ? 'khóa' : 'mở khóa'

    confirm({
      title: isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản',
      message: `Bạn có chắc muốn ${nextAction} tài khoản "${account.username}"?`,
      confirmText: isActive ? 'Khóa' : 'Mở khóa',
      cancelText: 'Hủy',
      tone: isActive ? 'danger' : 'default',
      onConfirm: () =>
        updateAccount(account, {
          status: isActive ? 'locked' : 'active',
        }),
    })
  }

  const handleToggleRole = (account) => {
    const isAdmin = account.role === 'admin'
    const nextRole = isAdmin ? 'Tài xế' : 'Admin'
    const nextAction = isAdmin ? 'hạ quyền' : 'cấp quyền Admin'

    confirm({
      title: isAdmin ? 'Hạ quyền Admin' : 'Cấp quyền Admin',
      message: `Bạn có chắc muốn ${nextAction} cho tài khoản "${account.username}"?\n\nVai trò mới: ${nextRole}.`,
      confirmText: 'Xác nhận',
      cancelText: 'Hủy',
      tone: isAdmin ? 'danger' : 'default',
      onConfirm: () =>
        updateAccount(account, {
          role: isAdmin ? 'user' : 'admin',
        }),
    })
  }

  const resetPassword = (target) => {
    const password = resetPasswords[target.id] || ''

    if (password.length < 8) {
      toast.error('Mật khẩu mới phải có ít nhất 8 ký tự.')
      return
    }

    confirm({
      title: 'Đặt lại mật khẩu',
      message: `Bạn có chắc muốn đặt lại mật khẩu cho tài khoản "${target.username}"?\n\nCác phiên đăng nhập hiện tại của tài khoản này sẽ bị thu hồi.`,
      confirmText: 'Đặt lại',
      cancelText: 'Hủy',
      tone: 'danger',
      onConfirm: async () => {
        setBusy(true)
        try {
          await mileageApi.resetPassword(token, target.id, password)
          setResetPasswords((current) => ({ ...current, [target.id]: '' }))
          toast.success(
            `Đã đặt lại mật khẩu cho ${target.username}; các phiên cũ đã bị thu hồi.`
          )
        } finally {
          setBusy(false)
        }
      },
    })
  }
  
  const today = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const weekStart = new Date(Date.now() + 7 * 60 * 60 * 1000 - 6 * 86400000).toISOString().slice(0, 10)
  const monthStart = `${today.slice(0, 7)}-01`

  const selectedHistoryShift = history.find(
    (shift) => shift.id === selectedHistoryShiftId
  )

  const historyOrderTotals = historyOrders.reduce(
    (totals, order) => ({
      count: totals.count + 1,
      fare: totals.fare + Number(order.fare || 0),
      bonus: totals.bonus + Number(order.bonus || 0),
      tip: totals.tip + Number(order.tip || 0),
      income: totals.income + Number(order.total_income || 0),
    }),
    { count: 0, fare: 0, bonus: 0, tip: 0, income: 0 }
  )

  const historyFuelCost = Number(selectedHistoryShift?.fuel_cost || 0)

  return (
    <div className="mileage-modal-backdrop mileage-fullscreen-backdrop" role="presentation">
      <section className="mileage-modal mileage-fullscreen" role="dialog" aria-modal="true" aria-labelledby="mileage-panel-title">
        <header className="mileage-modal-header">
          <div>
            <span className="mileage-kicker">FOODRADAR</span>
            <h2 id="mileage-panel-title">Quản lý việc</h2>
            <p>Đăng nhập: <strong>{user.username}</strong> · {user.role === 'admin' ? 'Quản trị viên' : 'Tài xế'}</p>
          </div>
          <button className="mileage-close-button" type="button" onClick={onClose} aria-label="Đóng">×</button>
        </header>

        <nav className="mileage-tabs" aria-label="Chức năng quản lý ca làm việc">
          <button className={tab === 'shift' ? 'active' : ''} onClick={() => setTab('shift')} type="button">Ca hiện tại</button>
          <button className={tab === 'vehicle' ? 'active' : ''} onClick={() => setTab('vehicle')} type="button">Cấu hình xe</button>
          <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')} type="button">Lịch sử</button>
          {user.role === 'admin' && <button className={tab === 'admin' ? 'active' : ''} onClick={() => setTab('admin')} type="button">Quản trị</button>}
        </nav>

        {tab === 'vehicle' && (
          <div className="mileage-panel-body">
            <form className="mileage-vehicle-card" onSubmit={handleSaveVehicle}>
              <div className="mileage-section-title">
                <strong>Cấu hình xe mặc định</strong>
                <span>{vehicle ? 'Đã cấu hình' : 'Chưa cấu hình'}</span>
              </div>

              <label htmlFor="mileage-vehicle-name">Tên xe (không bắt buộc)</label>
              <input
                id="mileage-vehicle-name"
                value={vehicleName}
                onChange={(event) => setVehicleName(event.target.value)}
                maxLength={80}
                placeholder="Ví dụ: Honda Vision"
              />

              <label htmlFor="mileage-fuel-type">Loại nhiên liệu</label>
              <select
                id="mileage-fuel-type"
                value={fuelType}
                onChange={(event) => {
                  setFuelType(event.target.value)
                  clearPreview()
                }}
              >
                <option value="Dầu hỏa 2-K">Dầu hỏa 2-K</option>
                <option value="DO 0,001S Mức 5">DO 0,001S Mức 5</option>
                <option value="DO 0,05S Mức 2">DO 0,05S Mức 2</option>
                <option value="Xăng E10 RON 95 Mức 3">Xăng E10 RON 95 Mức 3</option>
                <option value="Xăng E10 RON 95 Mức 5">Xăng E10 RON 95 Mức 5</option>
                <option value="Xăng E5 RON 92 Mức 2">Xăng E5 RON 92 Mức 2</option>
              </select>

              <label htmlFor="mileage-fuel-price">Giá nhiên liệu</label>
              <input
                id="mileage-fuel-price"
                type="text"
                readOnly
                value={selectedFuelPrice
                  ? selectedFuelPrice.price === null
                    ? 'Chưa có dữ liệu'
                    : `${formatVnd(selectedFuelPrice.price)}/lít`
                  : 'Đang tải...'}
                aria-describedby="mileage-fuel-price-source"
              />
              <small id="mileage-fuel-price-source" className="mileage-hint">
                Giá được hệ thống lấy tự động theo loại nhiên liệu đã chọn.
              </small>
              {selectedFuelPrice?.error && (
                <small className="mileage-hint" role="status">
                  {selectedFuelPrice.error}
                </small>
              )}

              <label htmlFor="mileage-fuel-efficiency">
                Mức tiêu hao (km/lít)
              </label>
              <input
                id="mileage-fuel-efficiency"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                required
                value={fuelEfficiency}
                onChange={(event) => {
                  setFuelEfficiency(event.target.value)
                  clearPreview()
                }}
                placeholder="Ví dụ: 45"
              />

              <button
                className="mileage-primary-button"
                type="submit"
                disabled={vehicleBusy || !canSaveVehicle}
              >
                {vehicleBusy ? 'Đang lưu...' : 'Lưu cấu hình xe'}
              </button>
            </form>
          </div>
        )}

        {tab === 'shift' && (
          <div className="mileage-panel-body">
           
            {currentShift ? (
              <>
                <div className="mileage-status-line"><span className="mileage-status-dot" />Đang trong ca làm việc</div>
                <div className="mileage-km-summary">
                  <div><span>ODO đầu ca</span><strong>{formatKm(currentShift.start_km)}</strong></div>
                  <div><span>Bắt đầu lúc</span><strong>{formatDateTime(currentShift.started_at)}</strong></div>
                </div>
                <div className="mileage-order-section">
                  <div className="mileage-section-title">
                    <strong>Quản lý đơn hàng</strong>
                    <span>{orders.length} đơn</span>
                  </div>

                  <form className="mileage-form" onSubmit={handleAddOrder}>
                    <label htmlFor="order-fare">Cước chuyến (VNĐ)</label>
                    <input
                      id="order-fare"
                      type="number"
                      inputMode="numeric"
                      min="0"
                      step="1"
                      required
                      value={orderFare}
                      onChange={(event) => setOrderFare(event.target.value)}
                      placeholder="Ví dụ: 35000"
                    />

                    <label htmlFor="order-bonus">Thưởng (VNĐ)</label>
                    <input
                      id="order-bonus"
                      type="number"
                      inputMode="numeric"
                      min="0"
                      step="1"
                      value={orderBonus}
                      onChange={(event) => setOrderBonus(event.target.value)}
                      placeholder="Không có"
                    />

                    <label htmlFor="order-tip">Típ (VNĐ)</label>
                    <input
                      id="order-tip"
                      type="number"
                      inputMode="numeric"
                      min="0"
                      step="1"
                      value={orderTip}
                      onChange={(event) => setOrderTip(event.target.value)}
                      placeholder="Không có"
                    />

                    <button
                      type="submit"
                      className="mileage-primary-button"
                      disabled={orderBusy || orderFare === ''}
                    >
                      {orderBusy ? 'Đang lưu...' : '+ Thêm đơn'}
                    </button>
                  </form>

                  <div className="mileage-order-list">
                    {orders.length === 0 ? (
                      <p className="mileage-empty-copy">
                        Chưa có đơn hàng trong ca này.
                      </p>
                    ) : (
                      orders.map((order, index) => (
                        <OrderCard
                          key={order.id}
                          order={order}
                          index={index}
                          busy={orderBusy}
                          isEditing={
                            editingOrderId === order.id &&
                            editingOrderShiftId === currentShift?.id
                          }
                          editValues={editOrderValues}
                          onEditChange={handleChangeEditOrder}
                          onStartEdit={handleStartEditOrder}
                          onCancelEdit={handleCancelEditOrder}
                          onSaveEdit={handleSaveEditOrder}
                          onDelete={handleDeleteOrder}
                          idPrefix="active-edit"
                        />
                      ))
                    )}
                  </div>

                  <div className="mileage-order-summary">
                    <span>Tổng thu nhập đơn hàng</span>
                    <strong>
                      {formatVnd(
                        orders.reduce(
                          (sum, order) => sum + Number(order.total_income || 0),
                          0
                        )
                      )}
                    </strong>
                  </div>
                </div>  
                  <form className="mileage-form" onSubmit={handleEnd}>
                    <label htmlFor="mileage-end-km">
                      ODO hiện tại khi kết thúc ca
                    </label>
                  
                    <input
                      id="mileage-end-km"
                      type="text"
                      inputMode="numeric"
                      required
                      value={endKm}
                      aria-invalid={Boolean(endOdoError)}
                      aria-describedby="mileage-end-odo-hint mileage-end-odo-error"
                      onKeyDown={(event) => preventInvalidOdoKey(event, setEndOdoError)}
                      onBeforeInput={(event) => preventInvalidOdoInput(event, setEndOdoError)}
                      onPaste={(event) => preventInvalidOdoPaste(event, setEndOdoError, currentShift.start_km)}
                      onChange={(event) => {
                        const value = event.target.value
                        setEndKm(value)
                        clearPreview()
                        const odo = validateOdo(value, currentShift.start_km)
                        setEndOdoError(odo.error || '')
                      }}
                      placeholder="Ví dụ: 12642"
                    />
                    <small id="mileage-end-odo-hint" className="mileage-hint">
                      ODO phải là số nguyên, không có phần thập phân và không được nhỏ hơn ODO đầu ca.
                    </small>
                    <small id="mileage-end-odo-error" className="mileage-odo-error" aria-live="polite">
                      {endOdoError}
                    </small>

                    {ordersLoadedShiftId === currentShift.id && orders.length === 0 && (
                      <div className="mileage-no-orders-confirmation">
                        <p>Ca này hiện chưa có đơn hàng.</p>
                        <label htmlFor="mileage-no-orders-confirmed">
                          <input
                            id="mileage-no-orders-confirmed"
                            type="checkbox"
                            checked={confirmNoOrders}
                            disabled={busy || orderBusy}
                            onChange={(event) => setConfirmNoOrders(event.target.checked)}
                          />
                          <span>Tôi xác nhận ca này thực sự không phát sinh đơn hàng.</span>
                        </label>
                      </div>
                    )}
                  
                    <button
                      className="mileage-primary-button"
                      type="submit"
                      disabled={busy || orderBusy || endKm === '' || ordersLoadedShiftId !== currentShift.id}
                    >
                      {busy ? 'Đang tính...' : 'Xem trước chi phí'}
                    </button>
                  </form>
                  
                  {manualMode && (
                    <div className="mileage-manual-price">
                      <label htmlFor="mileage-manual-price">
                        Giá nhiên liệu thủ công (đồng/lít)
                      </label>
                  
                      <input
                        id="mileage-manual-price"
                        type="number"
                        inputMode="numeric"
                        min="1"
                        step="1"
                        value={manualPrice}
                        onChange={(event) => {
                          setManualPrice(event.target.value)
                          clearPreview()
                        }}
                        placeholder="Ví dụ: 20000"
                      />
                  
                      <button
                        type="button"
                        className="mileage-primary-button"
                        disabled={busy || orderBusy || manualPrice === '' || ordersLoadedShiftId !== currentShift.id}
                        onClick={handleManualPreview}
                      >
                        Tính lại chi phí
                      </button>
                    </div>
                  )}
                  
                  {preview?.preview && (
                    <div className="mileage-preview-card">
                      <h3>Xem trước chi phí ca làm việc</h3>
                  
                      {preview.preview.fuel_price_source === 'api' && (
                        <button
                          type="button"
                          className="mileage-manual-edit-button"
                          onClick={() => {
                            setManualPrice(String(preview.preview.fuel_price))
                            setManualMode(true)
                            clearPreview()
                          }}
                        >
                          Chỉnh sửa giá thủ công
                        </button>
                      )}

                      <div>
                        <span>Loại nhiên liệu</span>
                        <strong>{preview.preview.fuel_type}</strong>
                      </div>
                  
                      <div>
                        <span>Quãng đường</span>
                        <strong>{formatKm(preview.preview.distance_km)}</strong>
                      </div>
                  
                      <div>
                        <span>Mức tiêu hao</span>
                        <strong>{preview.preview.fuel_efficiency} km/lít</strong>
                      </div>
                  
                      <div>
                        <span>Giá nhiên liệu</span>
                        <strong>{formatVnd(preview.preview.fuel_price)}/lít</strong>
                      </div>
                  
                      <div>
                        <span>Nhiên liệu tiêu thụ</span>
                        <strong>{formatFuel(preview.preview.fuel_consumed)}</strong>
                      </div>
                  
                      <div>
                        <span>Nguồn giá</span>
                        <strong>
                          {preview.preview.fuel_price_source === 'api'
                            ? 'API giá nhiên liệu'
                            : 'Nhập thủ công'}
                        </strong>
                      </div>
                  
                      <div className="mileage-preview-total">
                        <span>Chi phí nhiên liệu</span>
                        <strong>{formatVnd(preview.preview.fuel_cost)}</strong>
                      </div>
                  
                      <button
                        type="button"
                        className="mileage-danger-button"
                        disabled={busy || orderBusy}
                        onClick={handleConfirmEnd}
                      >
                        {busy ? 'Đang xác nhận...' : 'Xác nhận kết thúc ca'}
                      </button>
                    </div>
                  )}

                <p className="mileage-hint">Bạn chỉ có thể mở ca mới sau khi chốt ca hiện tại.</p>
              </>
            ) : (
              <>
                <div className="mileage-empty-state"><span>◷</span><strong>Bạn chưa bắt đầu ca nào</strong><p>Nhập ODO trên đồng hồ xe để bắt đầu ca mới.</p></div>
                {!vehicle && (
                  <p className="mileage-hint">
                    Bạn cần lưu cấu hình xe trước khi bắt đầu ca làm việc.
                  </p>
                )}
                <form className="mileage-form" onSubmit={handleStart}>
                  <label htmlFor="mileage-start-km">
                    ODO hiện tại khi bắt đầu ca
                  </label>

                  <input
                    id="mileage-start-km"
                    type="text"
                    inputMode="numeric"
                    required
                    value={startKm}
                    onKeyDown={(event) => preventInvalidOdoKey(event, setError)}
                    onBeforeInput={(event) => preventInvalidOdoInput(event, setError)}
                    onPaste={(event) => preventInvalidOdoPaste(event, setError)}
                    onChange={(event) => {
                      const value = event.target.value
                      setStartKm(value)
                      const odo = validateOdo(value)
                      if (odo.error) setError(odo.error)
                    }}
                    placeholder="Ví dụ: 12580"
                  />

                  <button
                    type="button"
                    className="mileage-secondary-button"
                    disabled={lastShiftBusy}
                    onClick={handleLoadLastOdo}
                  >
                    {lastShiftBusy ? 'Đang lấy ODO...' : 'Lấy ODO từ ca trước'}
                  </button>

                  {lastShiftMessage && (
                    <p className="mileage-hint">{lastShiftMessage}</p>
                  )}

                  <button
                    className="mileage-primary-button"
                    type="submit"
                    disabled={busy || startKm === '' || !vehicle}
                  >
                    {busy ? 'Đang lưu...' : 'Bắt đầu ca'}
                  </button>
                </form>
              </>
            )}
          </div>
        )}

        {tab === 'history' && (
          <div className={`mileage-panel-body${selectedHistoryShiftId ? ' mileage-history-detail-body' : ''}`}>
            {!selectedHistoryShiftId ? (
              <>
                <div className="mileage-stats-grid">
                  <div>
                    <span>Hôm nay</span>
                    <strong>{formatKm(sumDistance(history, today))}</strong>
                  </div>
                  <div>
                    <span>7 ngày gần nhất</span>
                    <strong>{formatKm(sumDistance(history, weekStart))}</strong>
                  </div>
                  <div>
                    <span>Tháng này</span>
                    <strong>{formatKm(sumDistance(history, monthStart))}</strong>
                  </div>
                </div>

                <div className="mileage-section-title">
                  <strong>Lịch sử ca làm việc</strong>
                  <button
                    type="button"
                    onClick={() => loadHistory().catch((err) => setError(err.message))}
                  >
                    Làm mới
                  </button>
                </div>

                {history.length === 0 ? (
                  <p className="mileage-empty-copy">
                    Chưa có lịch sử ca làm việc.
                  </p>
                ) : (
                  <div className="mileage-table-wrap">
                    <table className="mileage-table">
                      <thead>
                        <tr>
                          <th>Đơn hàng</th>
                          <th>Thời gian</th>
                          <th>Đầu ca</th>
                          <th>Cuối ca</th>
                          <th>Quãng đường</th>
                          <th>Nhiên liệu</th>
                          <th>Chi phí</th>
                          <th>Trạng thái</th>
                        </tr>
                      </thead>

                      <tbody>
                        {history.map((shift) => (
                          <tr key={shift.id}>
                            <td>
                              {shift.status === 'completed' && (
                                <button
                                  type="button"
                                  className="mileage-history-detail-button"
                                  onClick={() => handleOpenHistoryDetails(shift.id)}
                                >
                                  Xem đơn
                                </button>
                              )}
                            </td>
                            <td>
                              {formatDateTime(shift.started_at)}
                              <small className={shift.ended_at ? 'mileage-history-time-end' : undefined}>
                                {shift.ended_at
                                  ? `→ ${formatDateTime(shift.ended_at)}`
                                  : 'Chưa kết thúc'}
                              </small>
                            </td>

                            <td>{formatKm(shift.start_km)}</td>
                            <td>{formatKm(shift.end_km)}</td>

                            <td>
                              <strong>{formatKm(shift.distance_km)}</strong>
                            </td>

                            <td>{formatFuel(shift.fuel_consumed)}</td>

                            <td>
                              <strong>{formatVnd(shift.fuel_cost)}</strong>
                              {shift.fuel_price_source && (
                                <small>
                                  {shift.fuel_price_source === 'api'
                                    ? 'API'
                                    : 'Thủ công'}
                                </small>
                              )}
                            </td>

                            <td>
                              <span className={`mileage-pill ${shift.status}`}>
                                {shift.status === 'active'
                                  ? 'Đang chạy'
                                  : 'Đã chốt'}
                              </span>
                            </td>

                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : (
              <div className="mileage-history-detail-screen">
                <div className="mileage-section-title">
                  <button
                    type="button"
                    className="mileage-secondary-button"
                    onClick={handleBackToHistory}
                  >
                    Quay lại
                  </button>

                  <strong>Chi tiết đơn hàng</strong>
                </div>

                {selectedHistoryShift && (
                  <div className="mileage-history-shift-meta">
                    <div>
                      <span>Thời gian bắt đầu</span>
                      <strong>
                        {formatDateTime(selectedHistoryShift.started_at)}
                      </strong>
                    </div>

                    <div>
                      <span>Thời gian kết thúc</span>
                      <strong>
                        {formatDateTime(selectedHistoryShift.ended_at)}
                      </strong>
                    </div>

                    <div>
                      <span>Quãng đường</span>
                      <strong>{formatKm(selectedHistoryShift.distance_km)}</strong>
                    </div>

                    <div>
                      <span>Nhiên liệu tiêu thụ</span>
                      <strong>{formatFuel(selectedHistoryShift.fuel_consumed)}</strong>
                    </div>
                  </div>
                )}

                <div className="mileage-history-income">
                  <div>
                    <span>Số đơn hàng</span>
                    <strong>{historyOrderTotals.count}</strong>
                  </div>

                  <div>
                    <span>Cước chuyến</span>
                    <strong>{formatVnd(historyOrderTotals.fare)}</strong>
                  </div>

                  <div>
                    <span>Thưởng</span>
                    <strong>{formatVnd(historyOrderTotals.bonus)}</strong>
                  </div>

                  <div>
                    <span>Típ</span>
                    <strong>{formatVnd(historyOrderTotals.tip)}</strong>
                  </div>

                  <div>
                    <span>Tổng thu nhập</span>
                    <strong>{formatVnd(historyOrderTotals.income)}</strong>
                  </div>

                  <div>
                    <span>Chi phí nhiên liệu</span>
                    <strong>{formatVnd(historyFuelCost)}</strong>
                  </div>

                  <div className="mileage-history-net">
                    <span>Tổng thực nhận</span>
                    <strong>
                      {formatVnd(historyOrderTotals.income - historyFuelCost)}
                    </strong>
                  </div>
                </div>

                <div className="mileage-income-scroll-note">
                  ← Vuốt ngang để xem thêm các khoản thu nhập →
                </div>

                <div className="mileage-history-orders">
                  <h4>Danh sách đơn hàng</h4>

                  {historyOrdersBusy && historyOrders.length === 0 ? (
                    <p className="mileage-empty-copy">
                      Đang tải đơn hàng...
                    </p>
                  ) : historyOrders.length === 0 ? (
                    <p className="mileage-empty-copy">
                      Ca này chưa có đơn hàng.
                    </p>
                  ) : (
                    <div className="mileage-order-list">
                      {historyOrders.map((order, index) => (
                        <OrderCard
                          key={order.id}
                          order={order}
                          index={index}
                          busy={historyOrdersBusy}
                          isEditing={editingHistoryOrderId === order.id}
                          editValues={editHistoryOrderValues}
                          onEditChange={handleChangeEditHistoryOrder}
                          onStartEdit={handleStartEditHistoryOrder}
                          onCancelEdit={handleCancelEditHistoryOrder}
                          onSaveEdit={handleSaveEditHistoryOrder}
                          onDelete={handleDeleteHistoryOrder}
                          idPrefix="history-edit"
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'admin' && user.role === 'admin' && (
          <div className="mileage-panel-body mileage-admin-panel-body">
            {overview && <div className="mileage-stats-grid mileage-admin-stats">
              <div><span>Tài khoản hoạt động</span><strong>{overview.active_users}</strong></div>
              <div><span>Đang trong ca</span><strong>{overview.active_shifts}</strong></div>
              <div><span>Ca đã chốt hôm nay</span><strong>{overview.completed_shifts_today}</strong></div>
              <div><span>ODO hôm nay</span><strong>{formatKm(overview.distance_today)}</strong></div>
            </div>}
            <div className="mileage-section-title">
              <strong>Quản lý tài khoản ({users.length})</strong>
              <button
                type="button"
                className="mileage-admin-refresh-button"
                onClick={() => loadAdmin().catch((err) => setError(err.message))}
              >
                Làm mới
              </button>
            </div>
            
            <div className="mileage-admin-users">
              {users.map((account) => (
                <article className="mileage-user-row" key={account.id}>
                  <div className="mileage-user-main">
                    <strong>{account.username}</strong>
                    <span>
                      {account.role === 'admin' ? 'Admin' : 'Tài xế'} · {account.status === 'active' ? 'Đang hoạt động' : 'Đã khóa'} · {formatKm(account.distance_today)} hôm nay
                    </span>
                  </div>
            
                  <div className="mileage-user-actions">
                    <button
                      type="button"
                      disabled={busy || account.id === user.id}
                      onClick={() => handleToggleStatus(account)}
                    >
                      {account.status === 'active' ? 'Khóa' : 'Mở khóa'}
                    </button>
            
                    <button
                      type="button"
                      disabled={busy || account.id === user.id}
                      onClick={() => handleToggleRole(account)}
                    >
                      {account.role === 'admin' ? 'Hạ quyền' : 'Cấp admin'}
                    </button>
            
                    <button
                      type="button"
                      onClick={() => handleViewAccountShifts(account.id)}
                    >
                      Xem ca
                    </button>
            
                    <button
                      type="button"
                      className="mileage-delete-history-button"
                      disabled={busy}
                      onClick={() => deleteHistory(account)}
                    >
                      Xóa lịch sử
                    </button>
                  </div>
            
                  <div className="mileage-reset-row">
                    <input
                      type="password"
                      autoComplete="new-password"
                      minLength="8"
                      placeholder="Mật khẩu mới (ít nhất 8 ký tự)"
                      value={resetPasswords[account.id] || ''}
                      onChange={(event) =>
                        setResetPasswords((current) => ({
                          ...current,
                          [account.id]: event.target.value,
                        }))
                      }
                    />
                    <button
                      type="button"
                      disabled={
                        busy ||
                        account.id === user.id ||
                        (resetPasswords[account.id] || '').length < 8
                      }
                      onClick={() => resetPassword(account)}
                    >
                      Đặt lại mật khẩu
                    </button>
                  </div>
                </article>
              ))}
            </div>
            <div ref={adminHistoryRef} className="mileage-section-title mileage-admin-history-title">
              <strong>Lịch sử toàn hệ thống</strong>
              <select value={selectedUser} onChange={(event) => setSelectedUser(event.target.value)} aria-label="Lọc theo tài khoản">
                <option value="">Tất cả tài khoản</option>
                {users.map((account) => <option key={account.id} value={account.id}>{account.username}</option>)}
              </select>
            </div>
            <div className="mileage-table-wrap">
              <table className="mileage-table">
                <thead>
                  <tr>
                    <th>Tài khoản</th>
                    <th>Bắt đầu</th>
                    <th>Kết thúc</th>
                    <th>Km</th>
                    <th>Nhiên liệu</th>
                    <th>Chi phí</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {allShifts.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="mileage-admin-empty">
                        Không có ca làm việc nào.
                      </td>
                    </tr>
                  ) : (
                    allShifts.map((shift) => (
                      <tr key={shift.id}>
                        <td>{shift.username}</td>
                        <td>{formatDateTime(shift.started_at)}</td>
                        <td>{formatDateTime(shift.ended_at)}</td>
                        <td>{formatKm(shift.distance_km)}</td>
                        <td>{formatFuel(shift.fuel_consumed)}</td>
                        <td>{formatVnd(shift.fuel_cost)}</td>
                        <td>{shift.status === 'active' ? 'Đang chạy' : 'Đã chốt'}</td>
                        <td>
                          {shift.status === 'completed' && (
                            <button
                              type="button"
                              className="mileage-admin-delete-shift-button"
                              disabled={busy}
                              onClick={() => deleteShift(shift)}
                            >
                              Xóa
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}


export function MileageHeader({ children }) {
  const { user, token, logout, currentShift, loading } = useMileage()
  const [open, setOpen] = useState(false)
  const closeModal = useCallback(() => setOpen(false), [])

  useOverlayBack(open, closeModal, 'mileage')

  // Khóa cuộn trang chính khi mở modal
  useEffect(() => {
    if (!open) return

    const scrollY = window.scrollY
    const body = document.body
    const html = document.documentElement

    const previousBodyStyle = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
    }

    const previousHtmlOverflow = html.style.overflow

    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'
    html.style.overflow = 'hidden'

    return () => {
      body.style.position = previousBodyStyle.position
      body.style.top = previousBodyStyle.top
      body.style.left = previousBodyStyle.left
      body.style.right = previousBodyStyle.right
      body.style.width = previousBodyStyle.width
      html.style.overflow = previousHtmlOverflow

      window.scrollTo(0, scrollY)
    }
  }, [open])

  return (
    <>
      <div className="mileage-header-controls">
        <button
          className={`mileage-header-button ${user && currentShift ? 'has-active-shift' : ''}`}
          type="button"
          disabled={loading}
          onClick={() => setOpen(true)}
        >
          {loading ? 'Đang tải...' : user ? 'Quản lý việc' : 'Đăng nhập'}  
        </button>

        {user && token && children}

        {user && (
          <>
            <button className="mileage-logout-button" type="button" onClick={logout}>
              Đăng xuất
            </button>
            <span className="mileage-header-user" title={user.username}>
              {user.username}{user.role === 'admin' ? ' · Admin' : ''}
            </span>
          </>
        )}
      </div>

      {open && (
        createPortal(
          user
            ? <MileagePanel onClose={() => setOpen(false)} />
            : <AuthScreen onClose={() => setOpen(false)} />,
          document.body,
        )
      )}
    </>
  )
}

