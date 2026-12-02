import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { AuthScreen, useMileage } from '../mileage/MileageProvider'
import { mileageApi } from '../mileage/mileageService'
import AreaLineChart from './components/AreaLineChart'
import DemandMatrix from './components/DemandMatrix'
import SectionState from './components/SectionState'
import './dashboard.css'

const PERIODS = [
  ['today', 'Hôm nay'],
  ['7d', '7 ngày'],
  ['30d', '30 ngày'],
  ['month', 'Tháng này'],
]

const CHART_COLORS = {
  income: '#1686d9',
  fuel: '#f59e0b',
  afterFuel: '#16a579',
  demand: '#8b5cf6',
}

function formatCurrency(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return 'Chưa xác định'
  }
  return `${Math.round(Number(value)).toLocaleString('vi-VN')} đ`
}

function formatNumber(value, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return 'Chưa xác định'
  }
  return Number(value).toLocaleString('vi-VN', { maximumFractionDigits: digits })
}

function formatPercent(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return 'Chưa đủ dữ liệu'
  }
  const prefix = Number(value) > 0 ? '+' : ''
  return `${prefix}${Number(value).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`
}

function formatCoverage(coverage) {
  if (
    !coverage ||
    !Number.isSafeInteger(coverage.valid_shifts) ||
    !Number.isSafeInteger(coverage.eligible_shifts) ||
    !Number.isSafeInteger(coverage.missing_shifts) ||
    coverage.valid_shifts < 0 ||
    coverage.eligible_shifts < 0 ||
    coverage.missing_shifts < 0
  ) {
    return 'Chưa có thông tin Coverage'
  }

  const shifts = `${coverage.valid_shifts}/${coverage.eligible_shifts} ca`
  if (coverage.coverage_percent === null) {
    return `${shifts} · Chưa đủ dữ liệu`
  }
  if (typeof coverage.coverage_percent !== 'number' || !Number.isFinite(coverage.coverage_percent)) {
    return 'Chưa có thông tin Coverage'
  }

  const percent = coverage.coverage_percent.toLocaleString('vi-VN', {
    maximumFractionDigits: 1,
  })
  return `${shifts} · ${percent}% dữ liệu`
}

function hasCoverageDenominator(coverage) {
  return Number.isSafeInteger(coverage?.valid_shifts) &&
    Number.isSafeInteger(coverage?.eligible_shifts) &&
    coverage.eligible_shifts > 0 &&
    coverage.valid_shifts >= 0 &&
    coverage.valid_shifts <= coverage.eligible_shifts
}

function hasSameCoverage(current, previous) {
  if (!hasCoverageDenominator(current) || !hasCoverageDenominator(previous)) {
    return false
  }
  return BigInt(current.valid_shifts) * BigInt(previous.eligible_shifts) ===
    BigInt(previous.valid_shifts) * BigInt(current.eligible_shifts)
}

function formatFuelComparisonPercent(comparison) {
  if (!hasCoverageDenominator(comparison?.current_coverage) ||
    !hasCoverageDenominator(comparison?.previous_coverage)) {
    return 'Chưa đủ dữ liệu để so sánh %'
  }
  if (!hasSameCoverage(comparison.current_coverage, comparison.previous_coverage)) {
    return 'Không so sánh % do Coverage khác nhau'
  }
  if (
    !Number.isFinite(comparison.current) ||
    !Number.isFinite(comparison.previous) ||
    !Number.isFinite(comparison.change_percent)
  ) {
    return 'Chưa đủ dữ liệu để so sánh %'
  }
  return formatPercent(comparison.change_percent)
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(`${value}T00:00:00+07:00`)
  return date.toLocaleDateString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: 'numeric',
    month: 'numeric',
  })
}

function formatDateTime(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function MetricCard({ label, value, unit, hint, coverage, showCoverage = false, prominent = false }) {
  return (
    <article className={`dashboard-metric-card${prominent ? ' is-prominent' : ''}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      {unit && <small>{unit}</small>}
      {showCoverage && (
        <small className="dashboard-metric-coverage">
          Coverage: {formatCoverage(coverage).replace(' · ', '\n')}
        </small>
      )}
      {hint && <p>{hint}</p>}
    </article>
  )
}

function DataQualityNotice({ data }) {
  const warnings = data?.data_quality?.warnings || []
  const hasMissingIncome = data?.data_quality?.income?.coverage?.missing_shifts > 0
  const hasPartial = warnings.length > 0
  if (!hasPartial && !hasMissingIncome) return null

  return (
    <div className="dashboard-notice" role="status">
      {warnings.map((warning) => <p key={warning}>{warning}</p>)}
      {hasMissingIncome && (
        <p>
          Thu nhập ở đây là số tiền đã ghi nhận; hệ thống không thể xác nhận
          rằng mọi đơn của ca đã được nhập.
        </p>
      )}
    </div>
  )
}

function DashboardSection({ title, children, className = '' }) {
  return (
    <section className={`dashboard-section ${className}`}>
      <div className="dashboard-section-heading"><h2>{title}</h2></div>
      {children}
    </section>
  )
}

function usePageScrollLock() {
  useEffect(() => {
    const scrollY = window.scrollY
    const body = document.body
    const html = document.documentElement
    const previous = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: html.style.overflow,
    }

    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'
    html.style.overflow = 'hidden'

    return () => {
      body.style.position = previous.position
      body.style.top = previous.top
      body.style.left = previous.left
      body.style.right = previous.right
      body.style.width = previous.width
      html.style.overflow = previous.overflow
      window.scrollTo(0, scrollY)
    }
  }, [])
}

function StatusSection({ state, retry, children }) {
  return (
    <>
      <SectionState status={state.status} error={state.error} onRetry={retry} />
      {state.data && children(state.data)}
    </>
  )
}

export default function DashboardModal({ onClose }) {
  const { token, user, loading: authLoading } = useMileage()
  const [period, setPeriod] = useState('7d')
  const [summaryRetry, setSummaryRetry] = useState(0)
  const [demandRetry, setDemandRetry] = useState(0)
  const [summary, setSummary] = useState({ status: 'loading', data: null, error: '' })
  const [demand, setDemand] = useState({ status: 'loading', data: null, error: '' })
  const summaryRequestKey = `${token || ''}:${period}:${summaryRetry}`
  const demandRequestKey = `${token || ''}:${period}:${demandRetry}`
  const summaryView = summary.requestKey === summaryRequestKey
    ? summary
    : { status: 'loading', data: null, error: '' }
  const demandView = demand.requestKey === demandRequestKey
    ? demand
    : { status: 'loading', data: null, error: '' }

  usePageScrollLock()

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  useEffect(() => {
    if (!token || !user) return undefined
    let active = true
    mileageApi.dashboardSummary(token, period)
      .then((data) => {
        if (active) setSummary({ status: 'success', data, error: '', requestKey: summaryRequestKey })
      })
      .catch((error) => {
        if (active) setSummary({ status: 'error', data: null, error: error.message, requestKey: summaryRequestKey })
      })
    return () => { active = false }
  }, [token, user, period, summaryRetry, summaryRequestKey])

  useEffect(() => {
    if (!token || !user) return undefined
    let active = true
    mileageApi.dashboardDemand(token, period)
      .then((data) => {
        if (active) setDemand({ status: 'success', data, error: '', requestKey: demandRequestKey })
      })
      .catch((error) => {
        if (active) setDemand({ status: 'error', data: null, error: error.message, requestKey: demandRequestKey })
      })
    return () => { active = false }
  }, [token, user, period, demandRetry, demandRequestKey])

  const insights = useMemo(() => [
    ...(summaryView.data?.insights || []),
    ...(demandView.data?.insights || []),
  ].slice(0, 3), [summaryView.data, demandView.data])

  const modal = authLoading
    ? (
      <div className="dashboard-auth-loading" role="status">Đang kiểm tra phiên đăng nhập...</div>
    )
    : !user || !token
      ? <AuthScreen onClose={onClose} onAuthenticated={() => {}} />
      : (
        <div className="dashboard-modal" role="dialog" aria-modal="true" aria-labelledby="dashboard-title">
          <header className="dashboard-header">
            <div>
              <span className="dashboard-eyebrow">FOODRADAR HCMC</span>
              <h1 id="dashboard-title">Dashboard tài xế</h1>
              <p>Số liệu thu nhập đã ghi nhận và hoạt động</p>
            </div>
            <button type="button" className="mileage-close-button" onClick={onClose} aria-label="Đóng Dashboard">×</button>
          </header>

          <div className="dashboard-period-filter" aria-label="Khoảng thời gian">
            {PERIODS.map(([key, label]) => (
              <button
                type="button"
                key={key}
                className={period === key ? 'is-selected' : ''}
                aria-pressed={period === key}
                onClick={() => setPeriod(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <main className="dashboard-content">
            <DashboardSection title="Tổng quan kỳ" className="dashboard-overview">
              <StatusSection
                state={summaryView}
                retry={() => setSummaryRetry((value) => value + 1)}
              >
                {(data) => (
                  <>
                    <div className="dashboard-metrics-grid">
                      <MetricCard
                        prominent
                        label="Thu nhập sau xăng · đã ghi nhận"
                        value={formatCurrency(data.period_summary?.income_after_fuel)}
                        hint="Không phải lợi nhuận; chỉ tính khi income và fuel coverage đầy đủ."
                      />
                      <MetricCard
                        label="Thu nhập đã ghi nhận"
                        value={formatCurrency(data.period_summary?.total_income)}
                        hint={data.period_summary?.total_income === null
                          ? `Đã ghi nhận một phần: ${formatCurrency(data.period_summary?.total_income_known_subset)}`
                          : 'Tổng order rows đã ghi nhận; không xác minh được tính đầy đủ.'}
                      />
                      <MetricCard
                        label="Chi phí xăng đã biết"
                        value={formatCurrency(data.period_summary?.fuel_cost)}
                        hint={data.period_summary?.fuel_cost === null
                          ? 'Chưa có snapshot nhiên liệu hợp lệ.'
                          : data.data_quality?.fuel?.coverage?.missing_shifts > 0
                            ? 'Tổng các ca có snapshot; một số ca còn thiếu.'
                            : 'Từ snapshot đã chốt trong ca.'}
                      />
                      <MetricCard label="Quãng đường đã biết" value={`${formatNumber(data.period_summary?.distance_km)} km`} />
                      <MetricCard
                        label="Số đơn / Số ca"
                        value={`${formatNumber(data.period_summary?.total_orders, 0)} / ${formatNumber(data.period_summary?.completed_shifts, 0)}`}
                        hint="Đơn đã ghi nhận / ca hoàn tất"
                      />
                    </div>
                    <DataQualityNotice data={data} />
                    <div className="dashboard-comparison">
                      <span>So với kỳ trước</span>
                      <div className="dashboard-comparison-row">
                        <strong>Thu nhập đã ghi nhận</strong>
                        <span>
                          Kỳ này: {formatCurrency(data.comparison?.total_income?.current)}
                          {' · '}Kỳ trước: {formatCurrency(data.comparison?.total_income?.previous)}
                          {' · '}{formatPercent(data.comparison?.total_income?.change_percent)}
                        </span>
                      </div>
                      <div className="dashboard-comparison-row">
                        <strong>Chi phí xăng</strong>
                        <span>
                          Kỳ này: {formatCurrency(data.comparison?.fuel_cost?.current)}
                          {' · '}Kỳ trước: {formatCurrency(data.comparison?.fuel_cost?.previous)}
                          {' · '}{formatFuelComparisonPercent(data.comparison?.fuel_cost)}
                        </span>
                        <small>
                          Coverage kỳ này: {formatCoverage(data.comparison?.fuel_cost?.current_coverage)}
                          {' · '}kỳ trước: {formatCoverage(data.comparison?.fuel_cost?.previous_coverage)}
                        </small>
                      </div>
                      <div className="dashboard-comparison-row">
                        <strong>Sau xăng</strong>
                        <span>
                          Kỳ này: {formatCurrency(data.comparison?.income_after_fuel?.current)}
                          {' · '}Kỳ trước: {formatCurrency(data.comparison?.income_after_fuel?.previous)}
                          {' · '}{formatPercent(data.comparison?.income_after_fuel?.change_percent)}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </StatusSection>
            </DashboardSection>

            <DashboardSection title="Ca đang chạy">
              <StatusSection
                state={summaryView}
                retry={() => setSummaryRetry((value) => value + 1)}
              >
                {(data) => {
                  const shift = data.current_shift
                  return shift?.active
                    ? (
                      <div className="dashboard-current-shift">
                        <div>
                          <span className="dashboard-running-indicator" />
                          <strong>Đang chạy · tạm tính</strong>
                          <small>Bắt đầu {formatDateTime(shift.started_at)}</small>
                        </div>
                        <MetricCard label="ODO đầu" value={`${formatNumber(shift.start_km)} km`} />
                        <MetricCard
                          label="Thu nhập đã ghi nhận"
                          value={formatCurrency(shift.total_income)}
                          hint={shift.data_quality?.income_status === 'unknown'
                            ? 'Chưa có order rows.'
                            : 'Không xác nhận đã nhập đủ đơn.'}
                        />
                        <MetricCard label="Quãng đường hiện tại" value="Chưa xác định" />
                        <MetricCard label="Chi phí xăng" value="Chưa xác định" />
                        <MetricCard label="Thu nhập sau xăng" value="Chưa xác định" />
                      </div>
                    )
                    : <p className="dashboard-empty-inline">Hiện không có ca đang chạy.</p>
                }}
              </StatusSection>
            </DashboardSection>

            <DashboardSection title="Thu nhập và chi phí">
              <StatusSection
                state={summaryView}
                retry={() => setSummaryRetry((value) => value + 1)}
              >
                {(data) => (
                  <>
                    {data.daily?.length > 0
                      ? (
                        <AreaLineChart
                          data={data.daily}
                          xKey="date"
                          formatX={formatDate}
                          unit="VND"
                          series={[
                            { key: 'total_income', label: 'Thu nhập', color: CHART_COLORS.income },
                            { key: 'fuel_cost', label: 'Xăng', color: CHART_COLORS.fuel },
                            { key: 'income_after_fuel', label: 'Sau xăng', color: CHART_COLORS.afterFuel },
                          ]}
                        />
                      )
                      : <p className="dashboard-empty-inline">Không có ngày trong kỳ để hiển thị.</p>}
                    <div className="dashboard-breakdown">
                      <MetricCard label="Cước đã ghi nhận" value={formatCurrency(data.income_breakdown?.known_subset?.fare)} />
                      <MetricCard label="Thưởng đã ghi nhận" value={formatCurrency(data.income_breakdown?.known_subset?.bonus)} />
                      <MetricCard label="Tip đã ghi nhận" value={formatCurrency(data.income_breakdown?.known_subset?.tip)} />
                    </div>
                    <DataQualityNotice data={data} />
                  </>
                )}
              </StatusSection>
            </DashboardSection>

            <DashboardSection title="Hiệu quả chạy xe">
              <StatusSection
                state={summaryView}
                retry={() => setSummaryRetry((value) => value + 1)}
              >
                {(data) => (
                  <>
                    <div className="dashboard-metrics-grid dashboard-efficiency-grid">
                      <MetricCard
                        label="Thu nhập / km"
                        value={formatNumber(data.efficiency?.income_per_km?.value, 0)}
                        unit="VND/km"
                        coverage={data.efficiency?.income_per_km?.coverage}
                        showCoverage
                      />
                      <MetricCard
                        label="Xăng / km"
                        value={formatNumber(data.efficiency?.fuel_cost_per_km?.value, 0)}
                        unit="VND/km"
                        coverage={data.efficiency?.fuel_cost_per_km?.coverage}
                        showCoverage
                      />
                      <MetricCard
                        label="Sau xăng / km"
                        value={formatNumber(data.efficiency?.after_fuel_per_km?.value, 0)}
                        unit="VND/km"
                        coverage={data.efficiency?.after_fuel_per_km?.coverage}
                        showCoverage
                      />
                      <MetricCard
                        label="Tiêu hao"
                        value={formatNumber(data.efficiency?.fuel_economy?.value, 2)}
                        unit="km/lít"
                        coverage={data.efficiency?.fuel_economy?.coverage}
                        showCoverage
                      />
                      <MetricCard
                        label="Xăng / ca"
                        value={formatCurrency(data.efficiency?.fuel_cost_per_shift?.value)}
                        unit="VND/ca"
                        coverage={data.efficiency?.fuel_cost_per_shift?.coverage}
                        showCoverage
                      />
                    </div>
                    <AreaLineChart
                      data={(data.daily || []).map((day) => {
                        const metric = day.income_after_fuel_per_km
                        const coverage = day.income_after_fuel_per_km_coverage
                        const eligibleShifts = coverage?.eligible_shifts ?? day.completed_shifts ?? 0
                        const hasCompleteCoverage = Number.isSafeInteger(coverage?.valid_shifts) &&
                          Number.isSafeInteger(coverage?.eligible_shifts) &&
                          coverage.valid_shifts === coverage.eligible_shifts
                        const incomplete = eligibleShifts > 0 &&
                          (metric === null || metric === undefined || !hasCompleteCoverage)

                        return {
                          ...day,
                          income_after_fuel_per_km: incomplete ? 0 : metric ?? 0,
                          income_after_fuel_per_km_incomplete: incomplete,
                        }
                      })}
                      xKey="date"
                      formatX={formatDate}
                      type="line"
                      unit="VND/km"
                      series={[
                        {
                          key: 'income_after_fuel_per_km',
                          label: 'Sau xăng/km',
                          color: CHART_COLORS.afterFuel,
                          qualityKey: 'income_after_fuel_per_km_incomplete',
                        },
                      ]}
                    />
                  </>
                )}
              </StatusSection>
            </DashboardSection>

            <DashboardSection title="Lượt ghi nhận nhu cầu toàn hệ thống">
              <StatusSection
                state={demandView}
                retry={() => setDemandRetry((value) => value + 1)}
              >
                {(data) => (
                  <>
                    <div className="dashboard-metrics-grid dashboard-demand-kpis">
                      <MetricCard label="Lượt ghi nhận" value={formatNumber(data.summary?.total_reports, 0)} />
                      <MetricCard label="Trung bình / ngày" value={formatNumber(data.summary?.avg_reports_per_day, 2)} />
                      <MetricCard label="Tài xế có ghi nhận" value={formatNumber(data.summary?.unique_drivers, 0)} />
                      <MetricCard label="Ô lưới trong kỳ" value={formatNumber(data.summary?.total_cells, 0)} />
                    </div>
                    <div className="dashboard-chart-grid">
                      <div className="dashboard-subsection">
                        <h3>Theo ngày</h3>
                        <AreaLineChart
                          data={data.daily || []}
                          xKey="date"
                          formatX={formatDate}
                          type="area"
                          unit="lượt"
                          series={[{ key: 'reports', label: 'Lượt ghi nhận', color: CHART_COLORS.demand }]}
                        />
                      </div>
                      <div className="dashboard-subsection">
                        <h3>Theo giờ</h3>
                        <AreaLineChart
                          data={data.hourly || []}
                          xKey="hour"
                          type="line"
                          unit="lượt"
                          formatX={(hour) => `${hour}:00`}
                          series={[{ key: 'reports', label: 'Lượt ghi nhận', color: CHART_COLORS.demand }]}
                        />
                      </div>
                      <div className="dashboard-subsection">
                        <h3>Theo thứ</h3>
                        <AreaLineChart
                          data={data.weekday || []}
                          xKey="weekday"
                          type="line"
                          unit="lượt"
                          formatX={(day) => Number(day) === 7 ? 'CN' : `T${Number(day) + 1}`}
                          series={[{ key: 'reports', label: 'Lượt ghi nhận', color: CHART_COLORS.demand }]}
                        />
                      </div>
                    </div>
                    <div className="dashboard-subsection">
                      <h3>Thứ × giờ</h3>
                      <DemandMatrix data={data.weekday_hour} />
                    </div>
                  </>
                )}
              </StatusSection>
            </DashboardSection>

            <DashboardSection title="Nhận xét">
              {insights.length > 0
                ? (
                  <ul className="dashboard-insights">
                    {insights.map((insight) => (
                      <li key={insight.code}>
                        <span className={`dashboard-insight-severity is-${insight.severity}`} />
                        {insight.message}
                      </li>
                    ))}
                  </ul>
                )
                : <p className="dashboard-empty-inline">Chưa đủ cơ sở thống kê để đưa ra nhận xét.</p>}
            </DashboardSection>

            <footer className="dashboard-footer">
              Các khoản sau xăng không bao gồm bảo dưỡng, khấu hao hoặc chi phí vận hành khác.
              Income được tính từ order rows đã ghi nhận; dữ liệu hiện không xác nhận đã nhập đủ mọi đơn.
            </footer>
          </main>
        </div>
      )

  return createPortal(
    <div className="dashboard-portal">
      {modal}
    </div>,
    document.body,
  )
}
