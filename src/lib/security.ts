import type { DocumentFormat, FileValidationResult } from './types'

/** Strict security limits for client-side document processing */
export const SECURITY_LIMITS = {
  MAX_FILE_BYTES: 25 * 1024 * 1024, // 25 MB per file
  MAX_ZIP_ENTRIES: 500,
  MAX_ZIP_UNCOMPRESSED_BYTES: 60 * 1024 * 1024, // 60 MB decompression cap
  MAX_ZIP_ENTRY_BYTES: 20 * 1024 * 1024, // 20 MB per XML entry
  MAX_ZIP_RATIO: 120, // Zip-bomb compression ratio safeguard
  MAX_PDF_PAGES: 40,
  MAX_TEXT_LENGTH: 20_000,
} as const

const ALLOWED_EXTENSIONS: Record<string, { format: DocumentFormat; mime: string }> = {
  docx: {
    format: 'docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  pdf: { format: 'pdf', mime: 'application/pdf' },
  png: { format: 'image', mime: 'image/png' },
  jpg: { format: 'image', mime: 'image/jpeg' },
  jpeg: { format: 'image', mime: 'image/jpeg' },
  webp: { format: 'image', mime: 'image/webp' },
}

export function getFileExtension(fileName: string): string {
  const parts = fileName.trim().toLowerCase().split('.')
  return parts.length > 1 ? parts[parts.length - 1] : ''
}

function startsWithBytes(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false
  for (let i = 0; i < signature.length; i++) {
    if (bytes[offset + i] !== signature[i]) return false
  }
  return true
}

/** Verify actual file magic bytes against declared format */
export function verifyMagicBytes(bytes: Uint8Array, format: DocumentFormat, ext: string): boolean {
  if (bytes.length < 4) return false

  if (format === 'docx') {
    // ZIP local file header: PK\x03\x04 (or empty archive PK\x05\x06 / spanned PK\x07\x08)
    return (
      startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
      startsWithBytes(bytes, [0x50, 0x4b, 0x05, 0x06]) ||
      startsWithBytes(bytes, [0x50, 0x4b, 0x07, 0x08])
    )
  }

  if (format === 'pdf') {
    // %PDF-
    return startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])
  }

  if (ext === 'png') {
    return startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  }

  if (ext === 'jpg' || ext === 'jpeg') {
    return startsWithBytes(bytes, [0xff, 0xd8, 0xff])
  }

  if (ext === 'webp') {
    // RIFF....WEBP
    return (
      bytes.length >= 12 &&
      startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46], 0) &&
      startsWithBytes(bytes, [0x57, 0x45, 0x42, 0x50], 8)
    )
  }

  return false
}

export function validateFileMetadata(file: { name: string; size: number; type?: string }): FileValidationResult {
  const safeName = file.name.trim()
  if (!safeName || safeName.includes('\0')) {
    return {
      ok: false,
      errorCode: 'INVALID_FILENAME',
      message: 'The selected file has an invalid name.',
    }
  }

  const ext = getFileExtension(safeName)
  const spec = ALLOWED_EXTENSIONS[ext]
  if (!spec) {
    return {
      ok: false,
      errorCode: 'UNSUPPORTED_TYPE',
      message: `Unsupported file type ".${ext || 'unknown'}". Please upload a DOCX, PDF, PNG, JPG, or WebP file.`,
    }
  }

  if (file.size <= 0) {
    return {
      ok: false,
      errorCode: 'EMPTY_FILE',
      message: 'The selected file is empty.',
    }
  }

  if (file.size > SECURITY_LIMITS.MAX_FILE_BYTES) {
    return {
      ok: false,
      errorCode: 'FILE_TOO_LARGE',
      message: `File exceeds the ${Math.round(SECURITY_LIMITS.MAX_FILE_BYTES / (1024 * 1024))} MB local processing limit.`,
    }
  }

  return {
    ok: true,
    format: spec.format,
    mimeType: file.type || spec.mime,
  }
}

export function validateFileBytes(fileName: string, bytes: Uint8Array, mimeType?: string): FileValidationResult {
  const meta = validateFileMetadata({ name: fileName, size: bytes.byteLength, type: mimeType })
  if (!meta.ok || !meta.format) return meta

  const ext = getFileExtension(fileName)
  if (!verifyMagicBytes(bytes, meta.format, ext)) {
    return {
      ok: false,
      errorCode: 'MAGIC_BYTE_MISMATCH',
      message: `The contents of "${fileName}" do not match a valid ${meta.format.toUpperCase()} file signature.`,
    }
  }

  return meta
}

/** Reject dangerous XML constructs (XXE, external DTD, entity expansion bombs) before DOMParser */
export function assertSafeXml(xmlText: string): void {
  if (xmlText.length > SECURITY_LIMITS.MAX_ZIP_ENTRY_BYTES) {
    throw new Error('Document XML exceeds safe parsing size limit.')
  }
  const upper = xmlText.slice(0, 8192).toUpperCase()
  if (upper.includes('<!DOCTYPE') || upper.includes('<!ENTITY')) {
    throw new Error('Document XML contains disallowed DTD or entity declarations.')
  }
}

/** Validate decompressed ZIP entry sizes & ratios against zip-bomb attacks */
export function validateZipExpansion(
  entries: Record<string, Uint8Array>,
  compressedSizeBytes: number
): void {
  const names = Object.keys(entries)
  if (names.length > SECURITY_LIMITS.MAX_ZIP_ENTRIES) {
    throw new Error('DOCX archive contains too many entries to process safely.')
  }
  let totalUncompressed = 0
  for (const name of names) {
    if (name.includes('..') || name.startsWith('/') || name.startsWith('\\')) {
      throw new Error('DOCX archive contains an unsafe file path.')
    }
    const data = entries[name]
    if (data.byteLength > SECURITY_LIMITS.MAX_ZIP_ENTRY_BYTES) {
      throw new Error(`DOCX archive entry "${name}" exceeds the safe size limit.`)
    }
    totalUncompressed += data.byteLength
    if (totalUncompressed > SECURITY_LIMITS.MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new Error('DOCX archive exceeds the safe decompressed size limit.')
    }
  }
  if (compressedSizeBytes > 0 && totalUncompressed / compressedSizeBytes > SECURITY_LIMITS.MAX_ZIP_RATIO) {
    throw new Error('DOCX archive compression ratio exceeds safe limits.')
  }
}

/** Strip control characters from untrusted extracted text before display or XML writing */
export function sanitizeExtractedText(input: string): string {
  // Preserve tabs (9), LF (10), CR (13), and all printable Unicode including Devanagari
  let out = ''
  const limit = Math.min(input.length, SECURITY_LIMITS.MAX_TEXT_LENGTH)
  for (let i = 0; i < limit; i++) {
    const code = input.charCodeAt(i)
    if (
      code === 9 ||
      code === 10 ||
      code === 13 ||
      (code >= 32 && code !== 127)
    ) {
      out += input[i]
    }
  }
  return out
}

/** Safe XML text escaper when generating DOCX XML nodes */
export function escapeXml(text: string): string {
  return sanitizeExtractedText(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** Mask sensitive IDs when showing optional summary logs (never log raw document content) */
export function maskSensitiveValue(value: string): string {
  const clean = value.trim()
  if (clean.length <= 4) return '••••'
  return `${'•'.repeat(Math.min(clean.length - 4, 8))}${clean.slice(-4)}`
}

/** Create a safe DOMParser across browser and Node/jsdom test environments */
export function parseXmlDocument(xmlText: string): Document {
  assertSafeXml(xmlText)
  const parser = new DOMParser()
  const doc = parser.parseFromString(xmlText, 'application/xml')
  const parserError = doc.getElementsByTagName('parsererror')
  if (parserError && parserError.length > 0) {
    throw new Error('The document XML is malformed and could not be parsed safely.')
  }
  return doc
}
