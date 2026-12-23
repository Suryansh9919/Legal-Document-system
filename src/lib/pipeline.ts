import { analyzeDocument } from './analyze'
import { scrapeSourceDocument } from './doc-scraper'
import { parseDocxBytes } from './docx-reader'
import { imageBytesToCanvas, runOcrOnCanvas } from './ocr'
import { parsePdfBytes } from './pdf-reader'
import { sanitizeExtractedText, validateFileBytes } from './security'
import type { DocumentAnalysis, ParsedDoc, ProcessingProgress, SourceDoc } from './types'
import { makeId } from './utils'
import { detectSectionFromHeading } from './vocabulary'

async function readImageBytesAsDoc(
  fileName: string,
  bytes: Uint8Array,
  mimeType: string,
  ocrLanguages: string,
  onProgress?: (p: ProcessingProgress) => void
): Promise<ParsedDoc> {
  onProgress?.({ stage: 'extracting', percent: 25, detail: 'Preparing image for local OCR' })
  const canvas = await imageBytesToCanvas(bytes, mimeType)
  try {
    const ocrResult = await runOcrOnCanvas(canvas, {
      languages: ocrLanguages,
      onProgress: (ev) => {
        onProgress?.({
          stage: 'extracting',
          percent: Math.round(25 + ev.progress * 45),
          detail: `Running OCR: ${Math.round(ev.progress * 100)}%`,
        })
      },
    })

    let activeSection: ParsedDoc['blocks'][number]['sectionId'] = 'general'
    const blocks: ParsedDoc['blocks'] = ocrResult.lines.map((line, idx) => {
      const cleaned = sanitizeExtractedText(line.text)
      const hint = detectSectionFromHeading(cleaned)
      if (hint && cleaned.length <= 70 && !/[:：]\s*\S+/.test(cleaned)) {
        activeSection = hint
      }
      return {
        id: makeId('blk'),
        page: 1,
        sectionId: activeSection,
        type: 'paragraph',
        text: cleaned,
        ref: `img:p1:l${idx}`,
      }
    })

    const warnings: string[] = []
    if (ocrResult.confidence < 0.7) {
      warnings.push(
        `OCR confidence is ${Math.round(ocrResult.confidence * 100)}%. Handwritten or low-contrast text may require manual verification.`
      )
    }

    return {
      id: makeId('doc'),
      fileName,
      format: 'image',
      mimeType,
      sizeBytes: bytes.byteLength,
      pageCount: 1,
      pageCountEstimated: false,
      hasTextLayer: false,
      usedOcr: true,
      ocrConfidence: ocrResult.confidence,
      blocks,
      sections: [{ id: 'general', title: 'Scanned Image', page: 1 }],
      warnings,
      parsedAt: Date.now(),
    }
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

export async function readDocumentBytes(
  fileName: string,
  bytes: Uint8Array,
  options?: {
    mimeType?: string
    ocrLanguages?: string
    enableOcr?: boolean
    onProgress?: (p: ProcessingProgress) => void
  }
): Promise<ParsedDoc> {
  options?.onProgress?.({ stage: 'reading', percent: 8, detail: `Validating ${fileName}` })
  const validation = validateFileBytes(fileName, bytes, options?.mimeType)
  if (!validation.ok || !validation.format) {
    throw new Error(validation.message || 'Invalid document file.')
  }

  const mimeType = validation.mimeType || 'application/octet-stream'
  const ocrLangs = options?.ocrLanguages || 'eng+hin'

  if (validation.format === 'docx') {
    options?.onProgress?.({ stage: 'extracting', percent: 35, detail: 'Parsing DOCX paragraphs, tables, headers, and footers' })
    return parseDocxBytes(fileName, bytes, mimeType)
  }

  if (validation.format === 'pdf') {
    return parsePdfBytes(fileName, bytes, {
      mimeType,
      ocrLanguages: ocrLangs,
      enableOcr: options?.enableOcr ?? true,
      onProgress: options?.onProgress,
    })
  }

  return readImageBytesAsDoc(fileName, bytes, mimeType, ocrLangs, options?.onProgress)
}

/** Run full 5-stage analysis pipeline on a primary form file */
export async function processPrimaryFormFile(
  file: File,
  options?: {
    ocrLanguages?: string
    onProgress?: (p: ProcessingProgress) => void
  }
): Promise<{ bytes: Uint8Array; analysis: DocumentAnalysis }> {
  options?.onProgress?.({ stage: 'reading', percent: 5, detail: 'Reading file bytes locally' })
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)

  const doc = await readDocumentBytes(file.name, bytes, {
    mimeType: file.type,
    ocrLanguages: options?.ocrLanguages,
    onProgress: options?.onProgress,
  })

  options?.onProgress?.({ stage: 'detecting', percent: 74, detail: 'Detecting blank rules, table cells, and checkboxes' })
  const analysis = analyzeDocument(doc)

  options?.onProgress?.({ stage: 'identifying', percent: 88, detail: 'Identifying repeated fields and already printed values' })
  await new Promise((r) => setTimeout(r, 40))

  options?.onProgress?.({ stage: 'preparing', percent: 100, detail: 'Preparing bilingual review & questionnaire' })
  return { bytes, analysis }
}

/** Run supporting document extraction pipeline on an uploaded file */
export async function processSupportingDocumentFile(
  file: File,
  options?: {
    ocrLanguages?: string
    onProgress?: (p: ProcessingProgress) => void
  }
): Promise<SourceDoc> {
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  const doc = await readDocumentBytes(file.name, bytes, {
    mimeType: file.type,
    ocrLanguages: options?.ocrLanguages,
    onProgress: options?.onProgress,
  })
  return scrapeSourceDocument(doc)
}
