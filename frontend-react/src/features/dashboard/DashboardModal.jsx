import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { AuthScreen, useMileage } from '../mileage/MileageProvider'
import { mileageApi } from '../mileage/mileageService'
import AreaLineChart from './components/AreaLineChart'
import DemandMatrix from './components/DemandMatrix'
import SectionState from './components/SectionState'
import { prepareDailyHourlyIncomeData, prepareIncomeChartData } from './incomeChartData'
import {
  formatComparisonPercent as formatComparisonPercentLabel,
  formatComparisonPeriods,
  hasCoverageDenominator,
} from './comparisonHelpers'
import { formatCurrency } from './formatCurrency'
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
  const isEmptyCoverage = coverage?.valid_shifts === 0 &&
    coverage?.eligible_shifts === 0 &&
    coverage?.missing_shifts === 0
  if (
    !coverage ||
    !Number.isSafeInteger(coverage.valid_shifts) ||
    !Number.isSafeInteger(coverage.eligible_shifts) ||
    !Number.isSafeInteger(coverage.missing_shifts) ||
    coverage.valid_shifts < 0 ||
    coverage.eligible_shifts < 0 ||
    coverage.missing_shifts < 0 ||
    coverage.missing_shifts !== coverage.eligible_shifts - coverage.valid_shifts ||
    (!hasCoverageDenominator(coverage) && !isEmptyCoverage)
  ) {
    return 'Chưa có thông tin Coverage'
  }

  const shifts = `${coverage.valid_shifts}/${coverage.eligible_shifts} ca`
  if (coverage.coverage_percent === null) {
    return `${shifts} · Chưa đủ dữ liệu`
  }
  if (
    typeof coverage.coverage_percent !== 'number' ||
    !Number.isFinite(coverage.coverage_percent) ||
    coverage.coverage_percent < 0 ||
    coverage.coverage_percent > 100
  ) {
    return 'Chưa có thông tin Coverage'
  }

  const percent = coverage.coverage_percent.toLocaleString('vi-VN', {
    maximumFractionDigits: 1,
  })
  return `${shifts} · ${percent}% dữ liệu`
}

function formatFuelComparisonPercent(comparison) {
  return formatComparisonPercentLabel(
    comparison,
    [[comparison?.current_coverage, comparison?.previous_coverage]],
    formatPercent,
  )
}

function formatComparisonPercent(comparison, coveragePairs) {
  return formatComparisonPercentLabel(comparison, coveragePairs, formatPercent)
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
      {showCoverage && coverage && (
        <small className="dashboard-metric-coverage">
          Coverage: {formatCoverage(coverage).replace(' · ', '\n')}
        </small>
      )}
      {hint && <p>{hint}</p>}
    </article>
  )
}

function DataQualityNotice({ data }) {
  const warnings = [...new Set(data?.data_quality?.warnings || [])]
  if (warnings.length === 0) return null

  return (
    <div className="dashboard-notice" role="status">
      {warnings.map((warning) => <p key={warning}>{warning}</p>)}
    </div>
  )
}

function ComparisonPeriodLabels({ period, range, previousPeriod }) {
  const formatted = formatComparisonPeriods(period, range, previousPeriod)
  return (
    <div className="dashboard-comparison-periods">
      <p>
        <strong>Kỳ này{period === 'month' ? ' (đầu tháng đến lúc xem)' : ''}:</strong>{' '}
        {formatted.current}
      </p>
      <p>
        <strong>Kỳ trước{period === 'month' ? ' (toàn bộ tháng trước)' : ''}:</strong>{' '}
        {formatted.previous}
      </p>
    </div>
  )
}

function IncomeCalculationNote({ partial }) {
  return (
    <aside className="dashboard-info-note" role="note">
      {partial && 'Một số ca chưa có dữ liệu thu nhập; phần phân rã bên trên chỉ gồm số tiền đã ghi nhận. '}
      Thu nhập được tính dựa trên các đơn hàng đã ghi nhận. Hệ thống không thể xác minh
      tất cả đơn hàng thực tế trong ca đã được nhập đầy đủ.
    </aside>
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
  const [showCoverageDetails, setShowCoverageDetails] = useState(false)
  const [summaryRetry, setSummaryRetry] = useState(0)
  const [demandRetry, setDemandRetry] = useState(0)
  const [summary, setSummary] = useState({ status: 'loading', data: null, error: '' })
  const [demand, setDemand] = useState({ status: 'loading', data: null, error: '' })
  const isWeeklyIncomeChart = period === '30d' || period === 'month'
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
              <span className="dashboard-eyebrow">FOODRADAR</span>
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
            <DashboardSection title="Số liệu tổng quan" className="dashboard-overview">
              <StatusSection
                state={summaryView}
                retry={() => setSummaryRetry((value) => value + 1)}
              >
                {(data) => (
                  <>
                    <div className="dashboard-metrics-grid">
                      <MetricCard
                        prominent
                        label="Thực nhận"
                        value={formatCurrency(data.period_summary?.income_after_fuel)}
                        hint="Chỉ thống kê khi đã đủ dữ liệu thu nhập và chi phí nhiên liệu."
                      />
                      <MetricCard
                        label="Thu nhập"
                        value={formatCurrency(data.period_summary?.total_income)}
                        hint={data.period_summary?.total_income === null
                          ? data.period_summary?.total_income_known_subset === null
                            ? 'Chưa có dữ liệu thu nhập hợp lệ.'
                            : `Đã ghi nhận một phần: ${formatCurrency(data.period_summary?.total_income_known_subset)}`
                          : 'Tổng thu nhập của các đơn đã ghi nhận'}
                        coverage={data.period_summary?.data_quality?.income?.coverage}
                        showCoverage={showCoverageDetails}
                      />
                      <MetricCard
                        label="Chi phí nhiên liệu"
                        value={formatCurrency(data.period_summary?.fuel_cost)}
                        hint={data.period_summary?.fuel_cost === null
                          ? data.period_summary?.fuel_cost_known_subset === null
                            ? 'Chưa có dữ liệu nhiên liệu hợp lệ.'
                            : `Đã ghi nhận một phần: ${formatCurrency(data.period_summary?.fuel_cost_known_subset)}`
                          : data.data_quality?.fuel?.coverage?.missing_shifts > 0
                            ? 'Tổng chi phí của các ca có dữ liệu; một số ca còn thiếu.'
                            : 'Từ dữ liệu đã chốt trong ca.'}
                        coverage={data.period_summary?.data_quality?.fuel?.coverage}
                        showCoverage={showCoverageDetails}
                      />
                      <MetricCard
                        label="Quãng đường"
                        value={`${formatNumber(data.period_summary?.distance_km)} km`}
                        hint={data.period_summary?.distance_km === null
                          ? data.period_summary?.distance_known_subset === null
                            ? 'Chưa có dữ liệu quãng đường hợp lệ.'
                            : `Đã ghi nhận một phần: ${formatNumber(data.period_summary?.distance_known_subset)} km`
                          : undefined}
                        coverage={data.period_summary?.data_quality?.distance?.coverage}
                        showCoverage={showCoverageDetails}
                      />
                      <MetricCard
                        label="Số đơn/Số ca làm việc"
                        value={`${formatNumber(data.period_summary?.total_orders, 0)}/${formatNumber(data.period_summary?.completed_shifts, 0)}`}
                        hint="Số đơn đã ghi nhận/Số ca hoàn tất"
                      />
                    </div>
                    <button
                      type="button"
                      className="dashboard-coverage-toggle"
                      aria-expanded={showCoverageDetails}
                      aria-controls="dashboard-coverage-details"
                      onClick={() => setShowCoverageDetails((visible) => !visible)}
                    >
                      <span aria-hidden="true">{showCoverageDetails ? '↑' : '↓'}</span>
                      {showCoverageDetails ? 'Thu gọn Coverage' : 'Xem chi tiết Coverage'}
                    </button>
                    <DataQualityNotice data={data} />
                    <div className="dashboard-comparison" id="dashboard-coverage-details">
                      <span>So với kỳ trước</span>
                      <ComparisonPeriodLabels
                        period={period}
                        range={data.range}
                        previousPeriod={data.comparison?.previous_period}
                      />
                      <div className="dashboard-comparison-row">
                        <strong>Thu nhập</strong>
                        <span>
                          Kỳ này: {formatCurrency(data.comparison?.total_income?.current)}
                          {' · '}Kỳ trước: {formatCurrency(data.comparison?.total_income?.previous)}
                        </span>
                        <small className="dashboard-comparison-result">
                          {formatComparisonPercent(
                            data.comparison?.total_income,
                            [[
                              data.comparison?.total_income?.current_coverage,
                              data.comparison?.total_income?.previous_coverage,
                            ]],
                          )}
                        </small>
                        {showCoverageDetails && (
                          <>
                            <small>
                              Coverage thu nhập kỳ này: {formatCoverage(data.comparison?.total_income?.current_coverage)}
                            </small>
                            <small>
                              Coverage thu nhập kỳ trước: {formatCoverage(data.comparison?.total_income?.previous_coverage)}
                            </small>
                          </>
                        )}
                      </div>
                      <div className="dashboard-comparison-row">
                        <strong>Chi phí nhiên liệu</strong>
                        <span>
                          Kỳ này: {formatCurrency(data.comparison?.fuel_cost?.current)}
                          {' · '}Kỳ trước: {formatCurrency(data.comparison?.fuel_cost?.previous)}
                        </span>
                        <small className="dashboard-comparison-result">
                          {formatFuelComparisonPercent(data.comparison?.fuel_cost)}
                        </small>
                        {showCoverageDetails && (
                          <>
                            <small>
                              Coverage nhiên liệu kỳ này: {formatCoverage(data.comparison?.fuel_cost?.current_coverage)}
                            </small>
                            <small>
                              Coverage nhiên liệu kỳ trước: {formatCoverage(data.comparison?.fuel_cost?.previous_coverage)}
                            </small>
                          </>
                        )}
                      </div>
                      <div className="dashboard-comparison-row">
                        <strong>Thực nhận</strong>
                        <span>
                          Kỳ này: {formatCurrency(data.comparison?.income_after_fuel?.current)}
                          {' · '}Kỳ trước: {formatCurrency(data.comparison?.income_after_fuel?.previous)}
                        </span>
                        <small className="dashboard-comparison-result">
                          {formatComparisonPercent(
                            data.comparison?.income_after_fuel,
                            [
                              [
                                data.comparison?.income_after_fuel?.current_income_coverage,
                                data.comparison?.income_after_fuel?.previous_income_coverage,
                              ],
                              [
                                data.comparison?.income_after_fuel?.current_fuel_coverage,
                                data.comparison?.income_after_fuel?.previous_fuel_coverage,
                              ],
                            ],
                          )}
                        </small>
                        {showCoverageDetails && (
                          <>
                            <small>
                              Coverage thu nhập kỳ này: {formatCoverage(data.comparison?.income_after_fuel?.current_income_coverage)}
                            </small>
                            <small>
                              Coverage thu nhập kỳ trước: {formatCoverage(data.comparison?.income_after_fuel?.previous_income_coverage)}
                            </small>
                            <small>
                              Coverage nhiên liệu kỳ này: {formatCoverage(data.comparison?.income_after_fuel?.current_fuel_coverage)}
                            </small>
                            <small>
                              Coverage nhiên liệu kỳ trước: {formatCoverage(data.comparison?.income_after_fuel?.previous_fuel_coverage)}
                            </small>
                          </>
                        )}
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
                          label="Thu nhập"
                          value={formatCurrency(shift.total_income)}
                          hint={shift.data_quality?.income_status === 'unknown'
                            ? 'Chưa có đơn hàng.'
                            : 'Không xác nhận đã nhập đủ đơn.'}
                        />
                        <MetricCard label="Quãng đường hiện tại" value="Chưa xác định" />
                        <MetricCard label="Chi phí nhiên liệu" value="Chưa xác định" />
                        <MetricCard label="Thực nhận" value="Chưa xác định" />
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
                          data={prepareIncomeChartData(data.daily, period)}
                          type="combo"
                          xKey="date"
                          isWeekly={isWeeklyIncomeChart}
                          unit="VND"
                          series={[
                            { key: 'total_income', label: 'Thu nhập', color: CHART_COLORS.income, type: 'bar' },
                            { key: 'fuel_cost', label: 'Chi phí nhiên liệu', color: CHART_COLORS.fuel, type: 'bar' },
                            {
                              key: 'income_after_fuel',
                              label: 'Thực nhận',
                              color: CHART_COLORS.afterFuel,
                              type: 'line',
                              dot: isWeeklyIncomeChart ? false : undefined,
                            },
                          ]}
                        />
                      )
                      : <p className="dashboard-empty-inline">Không có ngày trong kỳ để hiển thị.</p>}
                    <div className="dashboard-breakdown">
                      <MetricCard label="Cước chuyến" value={formatCurrency(data.income_breakdown?.known_subset?.fare)} />
                      <MetricCard label="Thưởng" value={formatCurrency(data.income_breakdown?.known_subset?.bonus)} />
                      <MetricCard label="Típ" value={formatCurrency(data.income_breakdown?.known_subset?.tip)} />
                    </div>
                    <IncomeCalculationNote
                      partial={data.income_breakdown?.data_quality?.coverage?.missing_shifts > 0}
                    />
                  </>
                )}
              </StatusSection>
            </DashboardSection>

            <DashboardSection title="Hiệu quả công việc">
              <StatusSection
                state={summaryView}
                retry={() => setSummaryRetry((value) => value + 1)}
              >
                {(data) => (
                  <>
                    <div className="dashboard-metrics-grid dashboard-efficiency-grid">
                      <MetricCard
                        label="Thu nhập/km"
                        value={formatCurrency(data.efficiency?.income_per_km?.value, '')}
                        unit="VND/km"
                        coverage={data.efficiency?.income_per_km?.coverage}
                        showCoverage={showCoverageDetails}
                      />
                      <MetricCard
                        label="Chi phí/km"
                        value={formatCurrency(data.efficiency?.fuel_cost_per_km?.value, '')}
                        unit="VND/km"
                        coverage={data.efficiency?.fuel_cost_per_km?.coverage}
                        showCoverage={showCoverageDetails}
                      />
                      <MetricCard
                        label="Thực nhận/km"
                        value={formatCurrency(data.efficiency?.after_fuel_per_km?.value, '')}
                        unit="VND/km"
                        coverage={data.efficiency?.after_fuel_per_km?.coverage}
                        showCoverage={showCoverageDetails}
                      />
                      <MetricCard
                        label="Thực nhận/giờ"
                        value={formatCurrency(data.efficiency?.income_per_hour?.value, '')}
                        unit="VND/giờ"
                        coverage={data.efficiency?.income_per_hour?.coverage}
                        showCoverage={showCoverageDetails}
                      />
                      <MetricCard
                        label="Tiêu hao"
                        value={formatNumber(data.efficiency?.fuel_economy?.value, 2)}
                        unit="km/lít"
                        coverage={data.efficiency?.fuel_economy?.coverage}
                        showCoverage={showCoverageDetails}
                      />
                      <MetricCard
                        label="Nhiên liệu/ca"
                        value={formatCurrency(data.efficiency?.fuel_cost_per_shift?.value)}
                        unit="VND/ca"
                        coverage={data.efficiency?.fuel_cost_per_shift?.coverage}
                        showCoverage={showCoverageDetails}
                      />
                    </div>
                    <div className="dashboard-chart-grid">
                      <div className="dashboard-subsection">
                        <h3>Thực nhận/km</h3>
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
                              income_after_fuel_per_km: incomplete ? null : metric ?? 0,
                              income_after_fuel_per_km_incomplete: incomplete,
                            }
                          })}
                          xKey="date"
                          type="line"
                          unit="VND/km"
                          series={[
                            {
                              key: 'income_after_fuel_per_km',
                              label: 'Thực nhận/km',
                              color: CHART_COLORS.afterFuel,
                              qualityKey: 'income_after_fuel_per_km_incomplete',
                            },
                          ]}
                        />
                      </div>
                      <div className="dashboard-subsection">
                        <h3>Thực nhận/giờ theo ngày</h3>
                        <AreaLineChart
                          data={prepareDailyHourlyIncomeData(data.daily)}
                          xKey="date"
                          type="line"
                          unit="VND/giờ"
                          series={[
                            {
                              key: 'income_per_hour',
                              label: 'Thực nhận/giờ',
                              color: CHART_COLORS.income,
                              qualityKey: 'income_per_hour_incomplete',
                              showPointLabels: true,
                            },
                          ]}
                          getTooltipExtras={(row) => {
                            if (!row) return []
                            const incomplete = Boolean(row.income_per_hour_incomplete)
                            return [
                              {
                                label: 'Tổng thực nhận',
                                value: incomplete
                                  ? 'Chưa đủ dữ liệu'
                                  : formatCurrency(row.income_per_hour_total_after_fuel),
                                isIncomplete: incomplete,
                              },
                              {
                                label: 'Tổng giờ làm việc',
                                value: incomplete
                                  ? 'Chưa đủ dữ liệu'
                                  : `${formatNumber(row.income_per_hour_total_hours, 2)} giờ`,
                                isIncomplete: incomplete,
                              },
                            ]
                          }}
                        />
                      </div>
                    </div>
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
                      <MetricCard label="Trung bình/ngày" value={formatNumber(data.summary?.avg_reports_per_day, 2)} />
                      <MetricCard label="Tài xế có ghi nhận" value={formatNumber(data.summary?.unique_drivers, 0)} />
                      <MetricCard label="Ô lưới trong kỳ" value={formatNumber(data.summary?.total_cells, 0)} />
                    </div>
                    <div className="dashboard-chart-grid">
                      <div className="dashboard-subsection">
                        <h3>Theo ngày</h3>
                        <AreaLineChart
                          data={data.daily || []}
                          xKey="date"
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
              Các khoản Thực nhận chưa trừ chi phí bảo dưỡng, khấu hao hoặc chi phí vận hành khác. Thu nhập được tính từ các đơn hàng đã ghi nhận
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
