import type { ControlKind } from './types'

/**
 * Devanagari-safe label normalization.
 * IMPORTANT: Preserves Devanagari vowel signs (matras \u093E-\u094F, \u0901-\u0903, \u0951-\u0954, \u0962-\u0963)
 * so that words like "पैन" (PAN) and "पिन" (PIN) NEVER collide after normalization.
 */
export function normalizeLabel(raw: string): string {
  return raw
    .normalize('NFC')
    .toLowerCase()
    // Strip leading serial numbers like "1.", "2)", "(a)", "१."
    .replace(/^\s*(?:\([a-z0-9\u0966-\u096F]+\)|[a-z0-9\u0966-\u096F]+[.)])\s*/iu, '')
    // Strip trailing punctuation, colons, dandas, asterisks, blank rules
    .replace(/[\s:।.\-–—_*?？/\\()[\]]+$/gu, '')
    .replace(/^[\s:।.\-–—_*?？/\\()[\]]+/gu, '')
    // Keep letters (including Devanagari), combining marks (\p{M}), digits, and spaces
    .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Normalize a value for conflict comparison (case-insensitive, collapsed whitespace) */
export function normalizeValue(raw: string): string {
  return raw
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

const STOP_WORDS = new Set([
  'of', 'the', 'a', 'an', 'in', 'to', 'for', 'and', 'or', 'no', 'number', 'please', 'enter', 'write',
  'का', 'की', 'के', 'में', 'से', 'को', 'एवं', 'और', 'या', 'कृपया', 'लिखें', 'भरें',
])

export function tokenizeLabel(raw: string): string[] {
  const normalized = normalizeLabel(raw)
  if (!normalized) return []
  return normalized
    .split(' ')
    .filter((token) => token.length > 0 && !STOP_WORDS.has(token))
}

export function tokenOverlapScore(labelA: string, labelB: string): number {
  const a = new Set(tokenizeLabel(labelA))
  const b = new Set(tokenizeLabel(labelB))
  if (a.size === 0 || b.size === 0) return 0
  let shared = 0
  for (const token of a) {
    if (b.has(token)) shared++
  }
  const union = new Set([...a, ...b]).size
  return union === 0 ? 0 : shared / union
}

/** Self-identifying Indian legal/banking document value patterns */
export const VALUE_PATTERNS = {
  // Synthetic-friendly 12-digit grouped pattern (allows XXXX 1234 5678 or XXXX XXXX 1234)
  AADHAAR: /\b(?:[2-9]\d{3}|XXXX)\s?(?:\d{4}|XXXX)\s?\d{4}\b/i,
  PAN: /\b[A-Z]{5}\d{4}[A-Z]\b/,
  IFSC: /\b[A-Z]{4}0[A-Z0-9]{6}\b/,
  PINCODE: /\b[1-9]\d{5}\b/,
  PHONE: /(?:\+91[\s-]?)?\b[6-9]\d{9}\b/,
  EMAIL: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/,
  DATE: /\b(?:\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}|\d{4}[/\-.]\d{1,2}[/\-.]\d{1,2})\b/,
  AMOUNT: /^(?:rs\.?|inr|₹)?\s*[\d,]+(?:\.\d{1,2})?\s*(?:\/-)?$/i,
  ACCOUNT_NO: /\b\d{9,18}\b/,
} as const

/** Validate whether a candidate string fits the expected shape of a field control */
export function shapeFitsControl(control: ControlKind, value: string): boolean {
  const v = value.trim()
  if (!v) return false

  switch (control) {
    case 'date': {
      if (VALUE_PATTERNS.DATE.test(v)) return true
      // Also allow written month names like "14 March 2024" or "14 मार्च 2024"
      return /\d{1,2}\s+[\p{L}\p{M}]{3,12}\s+\d{4}/u.test(v)
    }
    case 'ifsc':
      return VALUE_PATTERNS.IFSC.test(v.toUpperCase())
    case 'pan':
      return VALUE_PATTERNS.PAN.test(v.toUpperCase())
    case 'aadhaar':
      return VALUE_PATTERNS.AADHAAR.test(v.replace(/\s+/g, ' '))
    case 'pincode':
      return /^\d{6}$/.test(v.replace(/\s+/g, ''))
    case 'phone': {
      const digits = v.replace(/\D/g, '')
      return digits.length === 10 || (digits.length === 12 && digits.startsWith('91'))
    }
    case 'email':
      return VALUE_PATTERNS.EMAIL.test(v)
    case 'number':
      return /^[\d,.\s₹RsINR/-]+$/i.test(v) && /\d/.test(v)
    case 'checkbox':
      return /^(?:yes|no|true|false|हां|हाँ|नहीं|checked|unchecked|\[x\])$/i.test(v)
    case 'select':
      return v.length >= 1 && v.length <= 120
    case 'textarea':
      return v.length >= 2
    case 'text':
    default:
      return v.length >= 1 && !/^[_.\-\s]+$/.test(v)
  }
}

/** Validate a user-entered value in the questionnaire and return an error message key if invalid */
export function validateFieldValue(
  control: ControlKind,
  value: string,
  required?: boolean
): { valid: boolean; errorKey?: string } {
  const trimmed = value.trim()
  if (!trimmed) {
    if (required) return { valid: false, errorKey: 'validation.required' }
    return { valid: true }
  }

  switch (control) {
    case 'email':
      return VALUE_PATTERNS.EMAIL.test(trimmed)
        ? { valid: true }
        : { valid: false, errorKey: 'validation.email' }
    case 'phone': {
      const digits = trimmed.replace(/\D/g, '')
      return digits.length === 10 || (digits.length === 12 && digits.startsWith('91'))
        ? { valid: true }
        : { valid: false, errorKey: 'validation.phone' }
    }
    case 'ifsc':
      return /^[A-Z]{4}0[A-Z0-9]{6}$/i.test(trimmed)
        ? { valid: true }
        : { valid: false, errorKey: 'validation.ifsc' }
    case 'pan':
      return /^[A-Z]{5}\d{4}[A-Z]$/i.test(trimmed)
        ? { valid: true }
        : { valid: false, errorKey: 'validation.pan' }
    case 'aadhaar': {
      const stripped = trimmed.replace(/[\s-]/g, '')
      return /^\d{12}$/.test(stripped) || /^XXXX\d{8}$/i.test(stripped)
        ? { valid: true }
        : { valid: false, errorKey: 'validation.aadhaar' }
    }
    case 'pincode':
      return /^[1-9]\d{5}$/.test(trimmed)
        ? { valid: true }
        : { valid: false, errorKey: 'validation.pincode' }
    case 'number':
      return /\d/.test(trimmed) && /^[\d,.\s₹RsINR/-]+$/i.test(trimmed)
        ? { valid: true }
        : { valid: false, errorKey: 'validation.number' }
    default:
      return { valid: true }
  }
}

/** Check if a date string can be converted to YYYY-MM-DD for native date input */
export function toIsoDateInput(value: string): string {
  const trimmed = value.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed
  const dmy = trimmed.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/)
  if (dmy) {
    const day = dmy[1].padStart(2, '0')
    const month = dmy[2].padStart(2, '0')
    const year = dmy[3]
    if (Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= 31) {
      return `${year}-${month}-${day}`
    }
  }
  return ''
}
