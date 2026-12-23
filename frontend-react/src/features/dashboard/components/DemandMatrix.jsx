import { useState } from 'react'
import { formatHourLabel, formatWeekdayLabel } from '../chartFormatters'

export default function DemandMatrix({ data = [] }) {
  const [selectedCell, setSelectedCell] = useState(null)
  const counts = new Map(data.map((cell) => [
    `${cell.weekday}-${cell.hour}`,
    Number(cell.reports) || 0,
  ]))
  const max = Math.max(0, ...counts.values())
  const hours = Array.from({ length: 24 }, (_, hour) => hour)

  return (
    <div className="dashboard-matrix-wrapper">
      <div className="dashboard-matrix-scroll" role="region" aria-label="Ma trận ghi nhận theo thứ và giờ">
        <div className="dashboard-matrix">
          <div className="dashboard-matrix-label" />
          {hours.map((hour) => (
            <div className="dashboard-matrix-hour" key={hour}>
              {formatHourLabel(hour, { compact: true })}
            </div>
          ))}
          {Array.from({ length: 7 }, (_, index) => {
            const weekday = index + 1
            const shortDay = formatWeekdayLabel(weekday, { short: true })
            const fullDay = formatWeekdayLabel(weekday, { short: false })
            return (
              <div className="dashboard-matrix-row" key={weekday}>
                <strong>{shortDay}</strong>
                {hours.map((hour) => {
                  const value = counts.get(`${weekday}-${hour}`) || 0
                  const intensity = max === 0 ? 0 : Math.max(0.08, value / max)
                  const hourRange = formatHourLabel(hour, { range: true })
                  const label = `${fullDay}, ${hourRange}: ${value.toLocaleString('vi-VN')} lượt ghi nhận`
                  const isSelected = selectedCell?.weekday === weekday && selectedCell?.hour === hour
                  return (
                    <button
                      type="button"
                      key={hour}
                      className={`dashboard-matrix-cell${isSelected ? ' is-selected' : ''}`}
                      style={{ '--cell-intensity': intensity }}
                      title={label}
                      aria-label={label}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedCell(
                        isSelected ? null : { weekday, hour, label },
                      )}
                    />
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
      <div className="dashboard-matrix-footer">
        <span className="dashboard-matrix-selected" aria-live="polite">
          {selectedCell
            ? selectedCell.label
            : 'Chạm vào ô để xem số lượt chi tiết'}
        </span>
        <div className="dashboard-matrix-scale" aria-hidden="true">
          <span>Ít</span>
          <span className="dashboard-matrix-scale-bar" />
          <span>Nhiều ({max.toLocaleString('vi-VN')} lượt)</span>
        </div>
      </div>
    </div>
  )
}
