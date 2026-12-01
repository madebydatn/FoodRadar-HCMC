export default function SectionState({ status, error, onRetry }) {
  if (status === 'loading') {
    return <div className="dashboard-state" role="status">Đang tải dữ liệu...</div>
  }

  if (status === 'error') {
    return (
      <div className="dashboard-state dashboard-state-error" role="alert">
        <span>{error || 'Không thể tải dữ liệu.'}</span>
        <button type="button" onClick={onRetry}>Thử lại</button>
      </div>
    )
  }

  return null
}
