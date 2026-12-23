import { VALUE_PATTERNS, normalizeLabel } from './normalize'
import { sanitizeExtractedText } from './security'
import type { ExtractedSourceField, ExtractionMethod, ParsedDoc, SourceDoc } from './types'
import { makeId } from './utils'
import { classifySourceDocument, resolveFieldDef } from './vocabulary'

// Layout patterns ordered by reliability (preserving Devanagari vowel marks!)
const COLON_KV = /^(.{2,60}?)\s*[:：]\s*(.+)$/u
const LEADER_KV = /^(.{2,60}?)\s*(?:_{2,}|\.{3,})\s*(.+)$/u
const WIDE_GAP_KV = /^(.{2,60}?)\s{3,}(.+)$/u

function isUsefulValue(val: string): boolean {
  const trimmed = val.trim()
  if (trimmed.length < 1 || trimmed.length > 180) return false
  if (/^[_.\-\s/()[\]]+$/.test(trimmed)) return false
  return true
}

function isLikelyLabel(lbl: string): boolean {
  const clean = lbl.trim()
  if (clean.length < 2 || clean.length > 65) return false
  // Avoid treating values with timestamps or numeric prefixes alone as labels
  if (/^\d[\d/\-:.\s]*$/.test(clean)) return false
  return true
}

/**
 * Extract structured label–value pairs from a ParsedDoc representing a supporting record
 * (death certificate, Aadhaar, PAN, bank passbook, family register, address proof, etc.).
 */
export function scrapeSourceDocument(doc: ParsedDoc): SourceDoc {
  const via: ExtractionMethod = doc.usedOcr ? 'ocr' : 'text'
  const baseConfidence = doc.usedOcr ? Math.max(0.45, Math.min(0.95, doc.ocrConfidence ?? 0.72)) : 0.94
  const fields: ExtractedSourceField[] = []
  const seenKeys = new Set<string>()
  const fullTextParts: string[] = []

  const addField = (
    rawLabel: string,
    rawValue: string,
    page: number,
    snippet: string,
    layoutWeight: number,
    inferredByPattern = false
  ) => {
    const label = sanitizeExtractedText(rawLabel.replace(/[:：\-–—*]+\s*$/, '').trim())
    const value = sanitizeExtractedText(rawValue.trim())
    if (!isLikelyLabel(label) || !isUsefulValue(value)) return

    const normLabel = normalizeLabel(label)
    if (!normLabel) return
    const dedupeKey = `${normLabel}::${value.toLowerCase()}`
    if (seenKeys.has(dedupeKey)) return
    seenKeys.add(dedupeKey)

    const resolved = resolveFieldDef(label, 'other')
    fields.push({
      id: makeId('srcf'),
      label,
      normalizedLabel: normLabel,
      value,
      fieldKey: resolved.def?.key,
      page,
      snippet: sanitizeExtractedText(snippet),
      confidence: Math.round(Math.min(0.99, baseConfidence * layoutWeight) * 100) / 100,
      via,
      inferredByPattern,
    })
  }

  for (let i = 0; i < doc.blocks.length; i++) {
    const block = doc.blocks[i]
    const text = block.text.trim()
    if (!text) continue
    fullTextParts.push(text)

    if (block.type === 'header' || block.type === 'footer' || block.type === 'heading') continue

    // Direct table-cell label/value pairs (e.g., DOCX supporting document)
    if (block.type === 'tableCell') {
      const label = block.label?.trim()
      if (
        label &&
        block.table &&
        block.table.colIndex > 0 &&
        label.toLowerCase() !== text.toLowerCase() &&
        isUsefulValue(text)
      ) {
        addField(label, text, block.page, `${label}: ${text}`, 0.99)
      }
      continue
    }

    // 1. Explicit "Label: Value"
    const colonMatch = text.match(COLON_KV)
    if (colonMatch && isLikelyLabel(colonMatch[1]) && !colonMatch[1].toLowerCase().startsWith('http')) {
      addField(colonMatch[1], colonMatch[2], block.page, text, 1.0)
      continue
    }

    // 2. Leader "Label ...... Value"
    const leaderMatch = text.match(LEADER_KV)
    if (leaderMatch && isLikelyLabel(leaderMatch[1])) {
      addField(leaderMatch[1], leaderMatch[2], block.page, text, 0.96)
      continue
    }

    // 3. Wide gap two-column flattened text "Label     Value"
    const gapMatch = text.match(WIDE_GAP_KV)
    if (gapMatch && isLikelyLabel(gapMatch[1])) {
      addField(gapMatch[1], gapMatch[2], block.page, text, 0.91)
      continue
    }

    // 4. Label ending in ":" on this line with value on the next line
    if (/^(.{2,60}?)\s*[:：]\s*$/u.test(text)) {
      const next = doc.blocks[i + 1]
      if (next && next.page === block.page && next.text.trim() && !/[:：]\s*$/u.test(next.text.trim())) {
        addField(text.replace(/[:：]\s*$/, ''), next.text.trim(), block.page, `${text} ${next.text.trim()}`, 0.85)
        continue
      }
    }

    // 5. Self-identifying standalone values (Aadhaar, PAN, IFSC, email, phone)
    const panMatch = text.match(VALUE_PATTERNS.PAN)
    if (panMatch) {
      addField('PAN Number', panMatch[0], block.page, text, 0.92, true)
    }
    const ifscMatch = text.match(VALUE_PATTERNS.IFSC)
    if (ifscMatch) {
      addField('IFSC Code', ifscMatch[0], block.page, text, 0.92, true)
    }
    const aadhaarMatch = text.match(VALUE_PATTERNS.AADHAAR)
    if (aadhaarMatch) {
      addField('Aadhaar Number', aadhaarMatch[0], block.page, text, 0.88, true)
    }
    const emailMatch = text.match(VALUE_PATTERNS.EMAIL)
    if (emailMatch && !colonMatch) {
      addField('Email Address', emailMatch[0], block.page, text, 0.85, true)
    }
    const phoneMatch = text.match(VALUE_PATTERNS.PHONE)
    if (phoneMatch && !colonMatch && text.length <= 40) {
      addField('Mobile Number', phoneMatch[0], block.page, text, 0.82, true)
    }
  }

  const classification = classifySourceDocument(fullTextParts.join(' '), doc.fileName)
  const avgConfidence =
    fields.length > 0
      ? Math.round((fields.reduce((acc, f) => acc + f.confidence, 0) / fields.length) * 100) / 100
      : Math.round(baseConfidence * 100) / 100

  return {
    id: doc.id,
    fileName: doc.fileName,
    format: doc.format,
    sizeBytes: doc.sizeBytes,
    pageCount: doc.pageCount,
    kind: classification.kind,
    kindConfidence: classification.confidence,
    fields,
    avgConfidence,
    usedOcr: doc.usedOcr,
    addedAt: Date.now(),
    warnings: doc.warnings,
  }
}

/**
 * Convenience helper to create a SourceDoc directly from synthetic/structured text lines
 * (used for built-in sample supporting documents and fast unit testing).
 */
export function scrapeSourceFromText(
  fileName: string,
  lines: string[],
  format: SourceDoc['format'] = 'pdf',
  usedOcr = false,
  ocrConfidence = 0.94
): SourceDoc {
  const parsed: ParsedDoc = {
    id: makeId('src'),
    fileName,
    format,
    mimeType: format === 'pdf' ? 'application/pdf' : 'application/octet-stream',
    sizeBytes: new TextEncoder().encode(lines.join('\n')).byteLength,
    pageCount: 1,
    pageCountEstimated: false,
    hasTextLayer: !usedOcr,
    usedOcr,
    ocrConfidence: usedOcr ? ocrConfidence : undefined,
    blocks: lines.map((line, idx) => ({
      id: makeId('blk'),
      page: 1,
      sectionId: 'other',
      type: 'paragraph',
      text: line,
      ref: `text:l${idx}`,
    })),
    sections: [{ id: 'other', title: 'Document', page: 1 }],
    warnings: [],
    parsedAt: Date.now(),
  }
  return scrapeSourceDocument(parsed)
}
