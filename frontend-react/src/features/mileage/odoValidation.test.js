import assert from 'node:assert/strict'
import test from 'node:test'
import { INVALID_ODO_MESSAGE, validateOdo } from './odoValidation.js'

test('accepts non-negative integer odometer readings', () => {
  assert.deepEqual(validateOdo('12500'), {
    valid: true,
    value: 12500,
    error: null,
  })
  assert.equal(validateOdo('12501').valid, true)
  assert.equal(validateOdo('0').valid, true)
})

test('rejects decimals, comma decimals, text, and negative readings', () => {
  for (const value of ['12500.5', '12500,5', '12500abc', 'abc', '-1']) {
    assert.deepEqual(validateOdo(value), {
      valid: false,
      value: null,
      error: INVALID_ODO_MESSAGE,
    })
  }
})

test('keeps the existing empty, range, and end-at-least-start rules', () => {
  assert.deepEqual(validateOdo(''), {
    valid: false,
    value: null,
    error: null,
  })
  assert.equal(validateOdo('10000001').valid, false)
  assert.equal(validateOdo('12500', 12501).valid, false)
  assert.equal(validateOdo('12501', 12501).valid, true)
  assert.equal(validateOdo('12501', 12500.5).valid, true)
})
