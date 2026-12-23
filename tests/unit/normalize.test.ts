import { describe, expect, it } from 'vitest'
import {
  normalizeLabel,
  shapeFitsControl,
  toIsoDateInput,
  validateFieldValue,
} from '../../src/lib/normalize'

describe('normalize and validation', () => {
  it('TC-11: preserves Devanagari vowel signs so PAN and PIN never collide', () => {
    const panHi = normalizeLabel('पैन नंबर')
    const pinHi = normalizeLabel('पिन नंबर')
    expect(panHi).not.toBe(pinHi)
    expect(panHi).toBe('पैन नंबर')
    expect(pinHi).toBe('पिन नंबर')
  })

  it('strips leading serial numbers and trailing punctuation cleanly', () => {
    expect(normalizeLabel('1. Applicant Name:')).toBe('applicant name')
    expect(normalizeLabel('(a) Date of Death — ')).toBe('date of death')
    expect(normalizeLabel('२) शाखा का नाम:')).toBe('शाखा का नाम')
  })

  it('validates control shapes accurately', () => {
    expect(shapeFitsControl('date', '14/03/2026')).toBe(true)
    expect(shapeFitsControl('date', '14 मार्च 2026')).toBe(true)
    expect(shapeFitsControl('date', 'Ramesh Kumar')).toBe(false)
    expect(shapeFitsControl('ifsc', 'SBIN0000142')).toBe(true)
    expect(shapeFitsControl('ifsc', 'NOTIFSC')).toBe(false)
    expect(shapeFitsControl('pan', 'ABCDE1234F')).toBe(true)
    expect(shapeFitsControl('aadhaar', 'XXXX XXXX 1234')).toBe(true)
    expect(shapeFitsControl('pincode', '211001')).toBe(true)
    expect(shapeFitsControl('pincode', '21100')).toBe(false)
  })

  it('validates user questionnaire input values', () => {
    expect(validateFieldValue('email', 'user@example.com').valid).toBe(true)
    expect(validateFieldValue('email', 'bad-email').valid).toBe(false)
    expect(validateFieldValue('phone', '9876501234').valid).toBe(true)
    expect(validateFieldValue('phone', '12345').valid).toBe(false)
    expect(validateFieldValue('text', '', true).valid).toBe(false)
    expect(validateFieldValue('text', '', false).valid).toBe(true)
  })

  it('converts DD/MM/YYYY to YYYY-MM-DD for calendar picker', () => {
    expect(toIsoDateInput('14/03/2026')).toBe('2026-03-14')
    expect(toIsoDateInput('2026-03-14')).toBe('2026-03-14')
    expect(toIsoDateInput('invalid')).toBe('')
  })
})
