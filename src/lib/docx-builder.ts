import { zipSync } from 'fflate'
import { escapeXml } from './security'
import type { AnswerEntry, DocumentAnalysis } from './types'

export type DocxSpecElement =
  | { kind: 'heading'; text: string; level?: 1 | 2; pageBreakBefore?: boolean }
  | { kind: 'paragraph'; text: string; bold?: boolean; italic?: boolean; pageBreakBefore?: boolean }
  | { kind: 'table'; rows: string[][]; headerRow?: boolean }

function renderRun(text: string, opts?: { bold?: boolean; italic?: boolean; sizeHalfPt?: number; color?: string }): string {
  const rPrParts: string[] = [
    '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Noto Sans Devanagari"/>',
  ]
  if (opts?.bold) rPrParts.push('<w:b/><w:bCs/>')
  if (opts?.italic) rPrParts.push('<w:i/>')
  if (opts?.color) rPrParts.push(`<w:color w:val="${opts.color}"/>`)
  const sz = opts?.sizeHalfPt ?? 22
  rPrParts.push(`<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`)
  const spaceAttr = /^\s|\s$/.test(text) ? ' xml:space="preserve"' : ''
  return `<w:r><w:rPr>${rPrParts.join('')}</w:rPr><w:t${spaceAttr}>${escapeXml(text)}</w:t></w:r>`
}

function renderParagraph(el: Extract<DocxSpecElement, { kind: 'heading' | 'paragraph' }>): string {
  const pPrParts: string[] = []
  if (el.pageBreakBefore) pPrParts.push('<w:pageBreakBefore/>')
  if (el.kind === 'heading') {
    const style = el.level === 2 ? 'Heading2' : 'Heading1'
    pPrParts.push(`<w:pStyle w:val="${style}"/>`)
    pPrParts.push('<w:spacing w:before="200" w:after="100"/>')
    const sz = el.level === 2 ? 26 : 32
    const color = el.level === 2 ? '1E3A5F' : '162032'
    return `<w:p><w:pPr>${pPrParts.join('')}</w:pPr>${renderRun(el.text, { bold: true, sizeHalfPt: sz, color })}</w:p>`
  }
  pPrParts.push('<w:spacing w:after="90"/>')
  return `<w:p><w:pPr>${pPrParts.join('')}</w:pPr>${renderRun(el.text, { bold: el.bold, italic: el.italic })}</w:p>`
}

function renderTable(el: Extract<DocxSpecElement, { kind: 'table' }>): string {
  const colCount = Math.max(1, ...el.rows.map((r) => r.length))
  const totalWidth = 9360
  const colWidth = Math.floor(totalWidth / colCount)

  const tblPr =
    '<w:tblPr>' +
    '<w:tblW w:w="9360" w:type="dxa"/>' +
    '<w:tblBorders>' +
    '<w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>' +
    '<w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>' +
    '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>' +
    '<w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>' +
    '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>' +
    '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>' +
    '</w:tblBorders>' +
    '<w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar>' +
    '</w:tblPr>'

  const grid = `<w:tblGrid>${Array.from({ length: colCount }, () => `<w:gridCol w:w="${colWidth}"/>`).join('')}</w:tblGrid>`

  const rowsXml = el.rows
    .map((row, rIdx) => {
      const isHeader = Boolean(el.headerRow && rIdx === 0)
      const cellsXml = Array.from({ length: colCount }, (_, cIdx) => {
        const value = row[cIdx] ?? ''
        const isLabelCol = !el.headerRow && cIdx % 2 === 0 && value.length > 0
        const shd = isHeader
          ? '<w:shd w:val="clear" w:color="auto" w:fill="EEF2F6"/>'
          : isLabelCol
            ? '<w:shd w:val="clear" w:color="auto" w:fill="F8F7F4"/>'
            : ''
        return (
          `<w:tc><w:tcPr><w:tcW w:w="${colWidth}" w:type="dxa"/>${shd}</w:tcPr>` +
          `<w:p><w:pPr><w:spacing w:after="20"/></w:pPr>${
            value ? renderRun(value, { bold: isHeader || isLabelCol, sizeHalfPt: 20 }) : ''
          }</w:p></w:tc>`
        )
      }).join('')
      return `<w:tr>${cellsXml}</w:tr>`
    })
    .join('')

  return `<w:tbl>${tblPr}${grid}${rowsXml}</w:tbl>`
}

/** Build a valid minimal OOXML DOCX archive in memory */
export function buildDocxBytes(
  elements: DocxSpecElement[],
  opts?: { headerText?: string; footerText?: string; title?: string }
): Uint8Array {
  const encoder = new TextEncoder()
  const bodyContent = elements
    .map((el) => (el.kind === 'table' ? renderTable(el) : renderParagraph(el)))
    .join('')

  const hasHeader = Boolean(opts?.headerText)
  const hasFooter = Boolean(opts?.footerText)

  const headerRef = hasHeader ? '<w:headerReference w:type="default" r:id="rIdHeader1"/>' : ''
  const footerRef = hasFooter ? '<w:footerReference w:type="default" r:id="rIdFooter1"/>' : ''

  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<w:body>${bodyContent}` +
    `<w:sectPr>${headerRef}${footerRef}` +
    '<w:pgSz w:w="11906" w:h="16838"/>' +
    '<w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="540" w:footer="540"/>' +
    '</w:sectPr></w:body></w:document>'

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>' +
    '</w:styles>'

  const contentTypesOverrides: string[] = [
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>',
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>',
  ]
  const rels: string[] = [
    '<Relationship Id="rIdStyles1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
  ]

  const entries: Record<string, Uint8Array> = {
    'word/document.xml': encoder.encode(documentXml),
    'word/styles.xml': encoder.encode(stylesXml),
  }

  if (hasHeader && opts?.headerText) {
    contentTypesOverrides.push(
      '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'
    )
    rels.push(
      '<Relationship Id="rIdHeader1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>'
    )
    entries['word/header1.xml'] = encoder.encode(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        `<w:p>${renderRun(opts.headerText, { sizeHalfPt: 18, color: '64748B' })}</w:p></w:hdr>`
    )
  }

  if (hasFooter && opts?.footerText) {
    contentTypesOverrides.push(
      '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'
    )
    rels.push(
      '<Relationship Id="rIdFooter1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>'
    )
    entries['word/footer1.xml'] = encoder.encode(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        `<w:p>${renderRun(opts.footerText, { sizeHalfPt: 18, color: '64748B' })}</w:p></w:ftr>`
    )
  }

  entries['[Content_Types].xml'] = encoder.encode(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      contentTypesOverrides.join('') +
      '</Types>'
  )

  entries['_rels/.rels'] = encoder.encode(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>'
  )

  entries['word/_rels/document.xml.rels'] = encoder.encode(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      rels.join('') +
      '</Relationships>'
  )

  return zipSync(entries, { level: 6 })
}

/**
 * Reconstruct a structured DOCX from a PDF or image-based form with answers applied.
 * Always clearly marked as a reconstruction (because exact PDF layout preservation is not possible).
 */
export function buildReconstructedDocxFromAnalysis(
  analysis: DocumentAnalysis,
  answers: Record<string, AnswerEntry>
): Uint8Array {
  const answerByRef = new Map<string, string>()
  for (const q of analysis.questions) {
    const entry = answers[q.id]
    if (!entry?.value.trim()) continue
    for (const loc of q.locations) {
      answerByRef.set(loc.ref, entry.value.trim())
    }
  }

  const elements: DocxSpecElement[] = [
    { kind: 'heading', text: analysis.doc.fileName.replace(/\.[^.]+$/, ''), level: 1 },
    {
      kind: 'paragraph',
      text: 'Note: This DOCX was reconstructed from a PDF/image form using Purti. Original PDF layout, stamps, and vector borders are not preserved. Please verify every field before submission.',
      italic: true,
    },
  ]

  let lastPage = 1
  const pendingRows: string[][] = []

  const flushRows = () => {
    if (pendingRows.length > 0) {
      elements.push({ kind: 'table', rows: [...pendingRows] })
      pendingRows.length = 0
    }
  }

  for (const block of analysis.doc.blocks) {
    if (block.type === 'header' || block.type === 'footer') continue
    const pageBreakBefore = block.page > lastPage
    if (pageBreakBefore) {
      flushRows()
      lastPage = block.page
    }

    const filled = answerByRef.get(block.ref)
    if (block.type === 'heading') {
      flushRows()
      elements.push({ kind: 'heading', text: block.text, level: 2, pageBreakBefore })
      continue
    }

    if (filled) {
      const q = analysis.questions.find((item) => item.locations.some((l) => l.ref === block.ref))
      const label = q?.rawLabel || block.label || 'Field'
      pendingRows.push([label, filled])
      continue
    }

    flushRows()
    elements.push({ kind: 'paragraph', text: block.text, pageBreakBefore })
  }

  flushRows()

  // Include any remaining answered questions not directly tied to a block
  const remainingAnswered = analysis.questions.filter((q) => {
    const val = answers[q.id]?.value.trim()
    return val && !q.locations.some((l) => answerByRef.has(l.ref))
  })
  if (remainingAnswered.length > 0) {
    elements.push({ kind: 'heading', text: 'Completed Field Summary', level: 2 })
    elements.push({
      kind: 'table',
      headerRow: true,
      rows: [
        ['Field', 'Value'],
        ...remainingAnswered.map((q) => [q.def.labelEn, answers[q.id].value]),
      ],
    })
  }

  return buildDocxBytes(elements, {
    headerText: `Purti Reconstructed Copy — ${analysis.doc.fileName}`,
    footerText: 'Generated locally in browser • Review before official submission',
  })
}
