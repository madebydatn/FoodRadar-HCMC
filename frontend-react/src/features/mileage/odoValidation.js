export const INVALID_ODO_MESSAGE = 'ODO phải là số nguyên, không có phần thập phân.'
export const MAX_ODO_KM = 10000000

export function validateOdo(value, minimum) {
  if (value === '') {
    return { valid: false, value: null, error: null }
  }

  if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value))) {
    return { valid: false, value: null, error: INVALID_ODO_MESSAGE }
  }

  const odo = Number(value)
  if (odo > MAX_ODO_KM) {
    return { valid: false, value: null, error: 'ODO không được vượt quá 10.000.000.' }
  }
  if (minimum !== undefined && odo < Number(minimum)) {
    return {
      valid: false,
      value: null,
      error: 'Không thể kết thúc ca bằng ODO nhỏ hơn ODO đầu ca.',
    }
  }

  return { valid: true, value: odo, error: null }
}
