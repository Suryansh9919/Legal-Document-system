import { runOcrOnCanvas } from './ocr'
import { SECURITY_LIMITS, sanitizeExtractedText } from './security'
import type { Block, ParsedDoc, ProcessingProgress, SectionId } from './types'
import { makeId } from './utils'
import { detectSectionFromHeading } from './vocabulary'

let pdfWorkerConfigured = false

async function loadPdfJs() {
  const pdfjs = await import('pdfjs-dist')
  if (!pdfWorkerConfigured) {
    // Vite resolves ?url into a local bundled asset path — zero external CDN dependency
    const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default
    pdfWorkerConfigured = true
  }
  return pdfjs
}

interface TextItemLike {
  str?: string
  transform?: number[]
  width?: number
  hasEOL?: boolean
}

/** Group PDF.js text items into reading-order lines preserving horizontal spacing gaps */
export function groupPdfTextItemsIntoLines(items: TextItemLike[]): string[] {
  const positioned = items
    .filter((item) => typeof item.str === 'string' && item.str.trim().length > 0)
    .map((item) => ({
      str: item.str ?? '',
      x: item.transform?.[4] ?? 0,
      y: item.transform?.[5] ?? 0,
      w: item.width ?? 0,
    }))

  if (positioned.length === 0) return []

  // Sort top-to-bottom (descending PDF y), then left-to-right
  positioned.sort((a, b) => {
    if (Math.abs(a.y - b.y) > 4.5) return b.y - a.y
    return a.x - b.x
  })

  const lines: Array<{ y: number; items: typeof positioned }> = []
  for (const item of positioned) {
    const last = lines[lines.length - 1]
    if (!last || Math.abs(last.y - item.y) > 5) {
      lines.push({ y: item.y, items: [item] })
    } else {
      last.items.push(item)
    }
  }

  return lines
    .map((line) => {
      line.items.sort((a, b) => a.x - b.x)
      let text = ''
      let prevEnd = -Infinity
      for (const item of line.items) {
        if (prevEnd !== -Infinity) {
          const gap = item.x - prevEnd
          if (gap > 22) text += '   ' // wide column gap cue for scraper
          else if (gap > 2) text += ' '
        }
        text += item.str
        prevEnd = item.x + Math.max(item.w, item.str.length * 4)
      }
      return sanitizeExtractedText(text.replace(/\t+/g, '   ').trim())
    })
    .filter((line) => line.length > 0)
}

/**
 * Parse a PDF using lazy-loaded PDF.js.
 * Reads text layer first; falls back to Tesseract.js OCR per page when a page has no text layer.
 */
export async function parsePdfBytes(
  fileName: string,
  bytes: Uint8Array,
  options?: {
    mimeType?: string
    ocrLanguages?: string
    enableOcr?: boolean
    onProgress?: (p: ProcessingProgress) => void
  }
): Promise<ParsedDoc> {
  const pdfjs = await loadPdfJs()
  const copy = new Uint8Array(bytes)
  const loadingTask = pdfjs.getDocument({ data: copy, useSystemFonts: true })
  const pdf = await loadingTask.promise

  const totalPages = Math.min(pdf.numPages, SECURITY_LIMITS.MAX_PDF_PAGES)
  const warnings: string[] = []
  if (pdf.numPages > SECURITY_LIMITS.MAX_PDF_PAGES) {
    warnings.push(
      `This PDF has ${pdf.numPages} pages. Only the first ${SECURITY_LIMITS.MAX_PDF_PAGES} pages were processed to protect device memory.`
    )
  }

  const blocks: Block[] = []
  const sections: ParsedDoc['sections'] = []
  const seenSections = new Set<SectionId>()
  let activeSection: SectionId = 'general'
  let hasAnyTextLayer = false
  let usedOcr = false
  const ocrScores: number[] = []

  const trackSection = (id: SectionId, title: string, page: number) => {
    activeSection = id
    if (!seenSections.has(id)) {
      seenSections.add(id)
      sections.push({ id, title, page })
    }
  }

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    options?.onProgress?.({
      stage: 'extracting',
      percent: Math.round(15 + (pageNum / totalPages) * 45),
      detail: `Reading page ${pageNum} of ${totalPages}`,
      pageCurrent: pageNum,
      pageTotal: totalPages,
    })

    const page = await pdf.getPage(pageNum)
    const textContent = await page.getTextContent()
    let lines = groupPdfTextItemsIntoLines(textContent.items as TextItemLike[])
    const pageCharCount = lines.reduce((sum, l) => sum + l.length, 0)

    if (pageCharCount >= 24) {
      hasAnyTextLayer = true
    } else if (options?.enableOcr !== false && typeof document !== 'undefined') {
      // Scanned page without text layer: render to canvas & run OCR
      usedOcr = true
      const viewport = page.getViewport({ scale: 1.8 })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(viewport.width))
      canvas.height = Math.max(1, Math.round(viewport.height))
      const ctx = canvas.getContext('2d')
      if (ctx) {
        await page.render({ canvasContext: ctx, viewport, canvas }).promise
        options?.onProgress?.({
          stage: 'extracting',
          percent: Math.round(15 + (pageNum / totalPages) * 45),
          detail: `Running OCR on scanned page ${pageNum} of ${totalPages}`,
          pageCurrent: pageNum,
          pageTotal: totalPages,
        })
        try {
          const ocrResult = await runOcrOnCanvas(canvas, {
            languages: options?.ocrLanguages || 'eng+hin',
            onProgress: (ev) => {
              options?.onProgress?.({
                stage: 'extracting',
                percent: Math.round(15 + ((pageNum - 1 + ev.progress) / totalPages) * 45),
                detail: `OCR page ${pageNum}/${totalPages}: ${Math.round(ev.progress * 100)}%`,
                pageCurrent: pageNum,
                pageTotal: totalPages,
              })
            },
          })
          lines = ocrResult.lines.map((l) => sanitizeExtractedText(l.text))
          ocrScores.push(ocrResult.confidence)
          if (ocrResult.confidence < 0.65) {
            warnings.push(
              `Page ${pageNum} OCR confidence is low (${Math.round(ocrResult.confidence * 100)}%). Handwritten text or faint scans require manual review.`
            )
          }
        } catch {
          warnings.push(`OCR could not complete on page ${pageNum}. Please check network availability for OCR language data on first use.`)
        } finally {
          canvas.width = 0
          canvas.height = 0
        }
      }
    }

    lines.forEach((line, lineIdx) => {
      const secHint = detectSectionFromHeading(line)
      const isShortHeading =
        secHint &&
        line.length <= 72 &&
        !/_{3,}|\.{3,}|[:：]\s*\S+/.test(line) &&
        line.split(/\s+/).length <= 8

      if (isShortHeading && secHint) {
        trackSection(secHint, line.replace(/[:：]\s*$/, ''), pageNum)
        blocks.push({
          id: makeId('blk'),
          page: pageNum,
          sectionId: activeSection,
          type: 'heading',
          text: line,
          ref: `pdf:p${pageNum}:l${lineIdx}`,
        })
        return
      }

      const isCheckbox = /(?:☐|□|\[\s*\]|☑|☒)/.test(line)
      blocks.push({
        id: makeId('blk'),
        page: pageNum,
        sectionId: activeSection,
        type: isCheckbox ? 'checkbox' : 'paragraph',
        text: line,
        ref: `pdf:p${pageNum}:l${lineIdx}`,
        checkbox: isCheckbox ? { checked: /(?:☑|☒|\[[xX]\])/.test(line) } : undefined,
      })
    })
  }

  await loadingTask.destroy()

  const avgOcrConfidence =
    ocrScores.length > 0
      ? ocrScores.reduce((a, b) => a + b, 0) / ocrScores.length
      : undefined

  return {
    id: makeId('doc'),
    fileName,
    format: 'pdf',
    mimeType: options?.mimeType || 'application/pdf',
    sizeBytes: bytes.byteLength,
    pageCount: totalPages,
    pageCountEstimated: false,
    hasTextLayer: hasAnyTextLayer,
    usedOcr,
    ocrConfidence: avgOcrConfidence,
    blocks,
    sections: sections.length > 0 ? sections : [{ id: 'general', title: 'Document Form', page: 1 }],
    warnings,
    parsedAt: Date.now(),
  }
}

/** Render a PDF page into a data URL thumbnail for visual inspection inside Document Preview */
export async function renderPdfPagePreview(
  bytes: Uint8Array,
  pageNumber: number,
  scale = 1.25
): Promise<string> {
  const pdfjs = await loadPdfJs()
  const copy = new Uint8Array(bytes)
  const loadingTask = pdfjs.getDocument({ data: copy, useSystemFonts: true })
  const pdf = await loadingTask.promise
  try {
    const safePage = Math.max(1, Math.min(pageNumber, pdf.numPages))
    const page = await pdf.getPage(safePage)
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(viewport.width))
    canvas.height = Math.max(1, Math.round(viewport.height))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable')
    await page.render({ canvasContext: ctx, viewport, canvas }).promise
    const dataUrl = canvas.toDataURL('image/png')
    canvas.width = 0
    canvas.height = 0
    return dataUrl
  } finally {
    await loadingTask.destroy()
  }
}
