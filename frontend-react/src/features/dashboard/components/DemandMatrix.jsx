export default function DemandMatrix({ data = [] }) {
  const counts = new Map(data.map((cell) => [
    `${cell.weekday}-${cell.hour}`,
    Number(cell.reports) || 0,
  ]))
  const max = Math.max(0, ...counts.values())
  const hours = Array.from({ length: 24 }, (_, hour) => hour)

  return (
    <div className="dashboard-matrix-scroll" role="region" aria-label="Ma trận ghi nhận theo thứ và giờ">
      <div className="dashboard-matrix">
        <div className="dashboard-matrix-label" />
        {hours.map((hour) => <div className="dashboard-matrix-hour" key={hour}>{hour}</div>)}
        {Array.from({ length: 7 }, (_, index) => {
          const weekday = index + 1
          return (
            <div className="dashboard-matrix-row" key={weekday}>
              <strong>{['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'][index]}</strong>
              {hours.map((hour) => {
                const value = counts.get(`${weekday}-${hour}`) || 0
                const intensity = max === 0 ? 0 : Math.max(0.08, value / max)
                return (
                  <span
                    key={hour}
                    className="dashboard-matrix-cell"
                    style={{ '--cell-intensity': intensity }}
                    title={`${weekday}, ${hour}:00 — ${value} lượt ghi nhận`}
                    aria-label={`${weekday}, ${hour}:00: ${value} lượt ghi nhận`}
                  />
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}
