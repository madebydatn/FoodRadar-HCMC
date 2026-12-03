const currencyFormatter = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 0,
})

export function formatCurrency(value, unit = 'đ') {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return 'Chưa xác định'
  }

  const formatted = currencyFormatter.format(Number(value))
  return unit ? `${formatted} ${unit}` : formatted
}
