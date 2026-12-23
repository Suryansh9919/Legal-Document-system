import { unzipSync } from 'fflate'
import { parseXmlDocument, sanitizeExtractedText, validateZipExpansion } from './security'
import type { Block, ParsedDoc, SectionId } from './types'
import { makeId } from './utils'
import { detectSectionFromHeading } from './vocabulary'

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'

function getChildrenByLocalName(node: Element, localName: string): Element[] {
  const out: Element[] = []
  for (let i = 0; i < node.childNodes.length; i++) {
    const child = node.childNodes[i]
    if (child.nodeType === 1) {
      const el = child as Element
      const name = el.localName || el.nodeName.replace(/^[^:]+:/, '')
      if (name === localName) out.push(el)
    }
  }
  return out
}

function getElementsByLocalName(root: Element | Document, localName: string): Element[] {
  const byNs = (root as Document).getElementsByTagNameNS?.(W_NS, localName)
  if (byNs && byNs.length > 0) return Array.from(byNs)
  const fallback = root.getElementsByTagName(`w:${localName}`)
  if (fallback && fallback.length > 0) return Array.from(fallback)
  return Array.from(root.getElementsByTagName(localName))
}

function extractParagraphText(pEl: Element): string {
  const parts: string[] = []
  const walk = (node: Node) => {
    if (node.nodeType !== 1) return
    const el = node as Element
    const name = el.localName || el.nodeName.replace(/^[^:]+:/, '')
    if (name === 't') {
      parts.push(el.textContent ?? '')
      return
    }
    if (name === 'tab') {
      parts.push(' ')
      return
    }
    if (name === 'br' || name === 'cr') {
      parts.push(' ')
      return
    }
    for (let i = 0; i < el.childNodes.length; i++) {
      walk(el.childNodes[i])
    }
  }
  walk(pEl)
  return sanitizeExtractedText(parts.join('').replace(/\s+/g, ' ').trim())
}

function paragraphHasPageBreak(pEl: Element): boolean {
  const brs = getElementsByLocalName(pEl, 'br')
  for (const br of brs) {
    const type = br.getAttribute('w:type') || br.getAttribute('type')
    if (type === 'page') return true
  }
  if (getElementsByLocalName(pEl, 'lastRenderedPageBreak').length > 0) return true
  const pPr = getChildrenByLocalName(pEl, 'pPr')[0]
  if (pPr && getChildrenByLocalName(pPr, 'pageBreakBefore').length > 0) return true
  return false
}

function paragraphIsHeading(pEl: Element, text: string): boolean {
  const pPr = getChildrenByLocalName(pEl, 'pPr')[0]
  if (pPr) {
    const pStyle = getChildrenByLocalName(pPr, 'pStyle')[0]
    const styleVal = (pStyle?.getAttribute('w:val') || pStyle?.getAttribute('val') || '').toLowerCase()
    if (styleVal.startsWith('heading') || styleVal === 'title' || styleVal === 'subtitle') {
      return true
    }
  }
  // Heuristic fallback for styled form headings (numbered section titles without blanks/colons)
  if (
    text.length >= 3 &&
    text.length <= 80 &&
    !/[_]{3,}|\.{3,}|☐|□|\[\s*\]/.test(text) &&
    /^(?:section|part|annexure|भाग|खंड|परिशिष्ट)\s+[a-z0-9ivx\u0966-\u096F]+/iu.test(text)
  ) {
    return true
  }
  return false
}

function extractCellText(tcEl: Element): string {
  const paras = getChildrenByLocalName(tcEl, 'p')
  return paras.map(extractParagraphText).filter(Boolean).join(' ').trim()
}

export function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
}

/**
 * Parse a DOCX binary into a structured ParsedDoc with stable XML locators.
 * Works identically in browser and Node/jsdom tests.
 */
export function parseDocxBytes(fileName: string, bytes: Uint8Array, mimeType?: string): ParsedDoc {
  if (bytes.byteLength === 0) {
    throw new Error('The DOCX file is empty.')
  }

  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(bytes)
  } catch {
    throw new Error('Could not open DOCX archive. The file may be corrupted or not a valid ZIP/DOCX document.')
  }

  validateZipExpansion(entries, bytes.byteLength)

  const docXmlBytes = entries['word/document.xml']
  if (!docXmlBytes) {
    throw new Error('This archive does not contain "word/document.xml" and is not a valid DOCX form.')
  }

  const xmlDoc = parseXmlDocument(decodeUtf8(docXmlBytes))
  const bodyEl = getElementsByLocalName(xmlDoc, 'body')[0]
  if (!bodyEl) {
    throw new Error('The DOCX document body is missing or unreadable.')
  }

  const blocks: Block[] = []
  const sections: ParsedDoc['sections'] = []
  const warnings: string[] = []
  const seenSections = new Set<SectionId>()

  let currentPage = 1
  let sawExplicitBreak = false
  let charsOnPage = 0
  let activeSection: SectionId = 'general'

  const trackSection = (sectionId: SectionId, title: string, page: number) => {
    activeSection = sectionId
    if (!seenSections.has(sectionId)) {
      seenSections.add(sectionId)
      sections.push({ id: sectionId, title, page })
    }
  }

  // Parse headers
  const headerKeys = Object.keys(entries)
    .filter((k) => /^word\/header\d*\.xml$/i.test(k))
    .sort()
  headerKeys.forEach((key, hIdx) => {
    try {
      const hDoc = parseXmlDocument(decodeUtf8(entries[key]))
      const paras = getElementsByLocalName(hDoc, 'p')
      paras.forEach((pEl, pIdx) => {
        const text = extractParagraphText(pEl)
        if (text) {
          blocks.push({
            id: makeId('blk'),
            page: 1,
            pageEstimated: true,
            sectionId: 'general',
            type: 'header',
            text,
            ref: `h:${hIdx}:p:${pIdx}`,
          })
        }
      })
    } catch {
      warnings.push(`Header part "${key}" could not be parsed cleanly.`)
    }
  })

  // Walk body children in exact document order
  let pCounter = 0
  let tCounter = 0

  for (let i = 0; i < bodyEl.childNodes.length; i++) {
    const node = bodyEl.childNodes[i]
    if (node.nodeType !== 1) continue
    const el = node as Element
    const localName = el.localName || el.nodeName.replace(/^[^:]+:/, '')

    if (localName === 'p') {
      const pIdx = pCounter++
      if (paragraphHasPageBreak(el) && blocks.length > 0) {
        currentPage++
        charsOnPage = 0
        sawExplicitBreak = true
      }
      const text = extractParagraphText(el)
      if (!text) continue

      const isHeading = paragraphIsHeading(el, text)
      if (isHeading) {
        const detected = detectSectionFromHeading(text)
        if (detected) trackSection(detected, text, currentPage)
        blocks.push({
          id: makeId('blk'),
          page: currentPage,
          pageEstimated: !sawExplicitBreak && currentPage > 1,
          sectionId: activeSection,
          type: 'heading',
          text,
          ref: `p:${pIdx}`,
        })
        continue
      }

      // Also detect section transitions from short colon-ended headings like "Bank Details:"
      if (text.endsWith(':') && text.length <= 60) {
        const detected = detectSectionFromHeading(text)
        if (detected) trackSection(detected, text.replace(/:$/, '').trim(), currentPage)
      }

      const isCheckboxLine = /(?:☐|□|\[\s*\]|☑|☒)/.test(text)
      blocks.push({
        id: makeId('blk'),
        page: currentPage,
        pageEstimated: !sawExplicitBreak && currentPage > 1,
        sectionId: activeSection,
        type: isCheckboxLine ? 'checkbox' : 'paragraph',
        text,
        ref: `p:${pIdx}`,
        checkbox: isCheckboxLine
          ? { checked: /(?:☑|☒|\[[xX]\])/.test(text) }
          : undefined,
      })

      charsOnPage += text.length
      if (!sawExplicitBreak && charsOnPage > 1900) {
        currentPage++
        charsOnPage = 0
      }
    } else if (localName === 'tbl') {
      const tIdx = tCounter++
      const rows = getChildrenByLocalName(el, 'tr')
      const grid: string[][] = rows.map((tr) =>
        getChildrenByLocalName(tr, 'tc').map(extractCellText)
      )

      const firstRowTexts = grid[0] ?? []
      const looksLikeHeaderRow =
        rows.length >= 2 &&
        firstRowTexts.length >= 2 &&
        firstRowTexts.every((c) => c.length > 0 && c.length <= 50) &&
        ((firstRowTexts.length >= 3 &&
          firstRowTexts.some((c) =>
            /^(?:sr\.?\s*no|s\.?\s*no|name|heir name|relation|relationship|age|address|नाम|संबंध|आयु|पता|क्र\.?\s*सं)/i.test(
              c.trim()
            )
          )) ||
          (firstRowTexts.length === 2 &&
            /^(?:field|particulars|item|description|विवरण)$/i.test(firstRowTexts[0].trim()) &&
            /^(?:value|details|entry|answer|उत्तर|जानकारी)$/i.test(firstRowTexts[1].trim())))

      for (let r = 0; r < rows.length; r++) {
        const cells = getChildrenByLocalName(rows[r], 'tc')
        const rowTexts = grid[r] ?? []
        const firstCellLabel = rowTexts[0]?.trim()

        // Allow a label in column 0 to switch section for the rest of a vertical key-value table
        if (!looksLikeHeaderRow && firstCellLabel) {
          const secHint = detectSectionFromHeading(firstCellLabel)
          if (secHint && rowTexts.slice(1).every((t) => !t.trim())) {
            trackSection(secHint, firstCellLabel, currentPage)
          }
        }

        for (let c = 0; c < cells.length; c++) {
          const cellText = rowTexts[c] ?? ''
          // Skip header row cells as data blanks
          if (looksLikeHeaderRow && r === 0) continue

          // Determine label for this cell:
          // - In a multi-column data table with header row: use column header
          // - In a 2-column or 4-column key-value form table: use preceding odd cell in same row
          let cellLabel: string | undefined
          let colHeader: string | undefined
          if (looksLikeHeaderRow) {
            colHeader = firstRowTexts[c]
            cellLabel = colHeader
          } else if (c > 0) {
            // Check immediately preceding cell if it looks like a label
            const prev = rowTexts[c - 1]?.trim()
            if (prev && prev.length >= 2 && !/^[_.\-\s]+$/.test(prev)) {
              cellLabel = prev
            } else if (firstCellLabel) {
              cellLabel = firstCellLabel
            }
          }

          // Check for page breaks inside cell paragraphs
          const cellParas = getChildrenByLocalName(cells[c], 'p')
          if (cellParas.some(paragraphHasPageBreak) && blocks.length > 0) {
            currentPage++
            charsOnPage = 0
            sawExplicitBreak = true
          }

          blocks.push({
            id: makeId('blk'),
            page: currentPage,
            pageEstimated: !sawExplicitBreak && currentPage > 1,
            sectionId: activeSection,
            type: 'tableCell',
            text: cellText,
            ref: `t:${tIdx}:r:${r}:c:${c}`,
            label: cellLabel,
            table: {
              tableIndex: tIdx,
              rowIndex: r,
              colIndex: c,
              rowLabel: firstCellLabel,
              colHeader,
              rowCount: rows.length,
              colCount: cells.length,
            },
          })

          charsOnPage += cellText.length + 30
        }
        if (!sawExplicitBreak && charsOnPage > 1900) {
          currentPage++
          charsOnPage = 0
        }
      }
    }
  }

  // Parse footers
  const footerKeys = Object.keys(entries)
    .filter((k) => /^word\/footer\d*\.xml$/i.test(k))
    .sort()
  footerKeys.forEach((key, fIdx) => {
    try {
      const fDoc = parseXmlDocument(decodeUtf8(entries[key]))
      const paras = getElementsByLocalName(fDoc, 'p')
      paras.forEach((pEl, pIdx) => {
        const text = extractParagraphText(pEl)
        if (text) {
          blocks.push({
            id: makeId('blk'),
            page: currentPage,
            pageEstimated: true,
            sectionId: 'general',
            type: 'footer',
            text,
            ref: `f:${fIdx}:p:${pIdx}`,
          })
        }
      })
    } catch {
      warnings.push(`Footer part "${key}" could not be parsed cleanly.`)
    }
  })

  const pageCountEstimated = !sawExplicitBreak
  if (pageCountEstimated && currentPage > 1) {
    warnings.push(
      'Page numbers are estimated from content length because this DOCX does not store explicit pagination.'
    )
  }

  return {
    id: makeId('doc'),
    fileName,
    format: 'docx',
    mimeType:
      mimeType || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    sizeBytes: bytes.byteLength,
    pageCount: Math.max(1, currentPage),
    pageCountEstimated,
    hasTextLayer: blocks.length > 0,
    usedOcr: false,
    blocks,
    sections:
      sections.length > 0
        ? sections
        : [{ id: 'general', title: 'Document Form', page: 1 }],
    warnings,
    parsedAt: Date.now(),
  }
}
