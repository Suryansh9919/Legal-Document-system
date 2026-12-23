import { describe, expect, it } from 'vitest'
import {
  assertSafeXml,
  escapeXml,
  sanitizeExtractedText,
  validateFileBytes,
  validateFileMetadata,
  validateZipExpansion,
} from '../../src/lib/security'
import { buildSampleSimpleApplicationDocx } from '../../src/lib/samples'

describe('security safeguards', () => {
  it('TC-37: rejects unsupported file extensions', () => {
    const res = validateFileMetadata({ name: 'notes.txt', size: 120, type: 'text/plain' })
    expect(res.ok).toBe(false)
    expect(res.errorCode).toBe('UNSUPPORTED_TYPE')
  })

  it('rejects empty files and oversized files', () => {
    expect(validateFileMetadata({ name: 'a.pdf', size: 0 }).errorCode).toBe('EMPTY_FILE')
    expect(validateFileMetadata({ name: 'big.pdf', size: 30 * 1024 * 1024 }).errorCode).toBe('FILE_TOO_LARGE')
  })

  it('verifies magic bytes for valid DOCX and rejects spoofed bytes', () => {
    const realDocx = buildSampleSimpleApplicationDocx()
    expect(validateFileBytes('form.docx', realDocx).ok).toBe(true)

    const fakeDocx = new TextEncoder().encode('not a zip file at all')
    const spoofed = validateFileBytes('spoof.docx', fakeDocx)
    expect(spoofed.ok).toBe(false)
    expect(spoofed.errorCode).toBe('MAGIC_BYTE_MISMATCH')
  })

  it('blocks XXE / DTD declarations in XML', () => {
    expect(() =>
      assertSafeXml('<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><w:document/>')
    ).toThrow()
    expect(() => assertSafeXml('<?xml version="1.0"?><w:document/>')).not.toThrow()
  })

  it('blocks unsafe ZIP entry paths (Zip Slip)', () => {
    expect(() =>
      validateZipExpansion({ '../evil.xml': new Uint8Array([1, 2, 3]) }, 10)
    ).toThrow()
  })

  it('sanitizes control characters and escapes XML entities safely', () => {
    expect(sanitizeExtractedText('Hello\x00World\nLine2')).toBe('HelloWorld\nLine2')
    expect(escapeXml('<script>alert("x&y")</script>')).toBe(
      '&lt;script&gt;alert(&quot;x&amp;y&quot;)&lt;/script&gt;'
    )
  })
})
