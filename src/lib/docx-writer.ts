import { unzipSync, zipSync } from 'fflate'
import { parseXmlDocument, sanitizeExtractedText, validateZipExpansion } from './security'
import type { AnswerEntry, Question } from './types'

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

function getLabelCellRunProps(tcEl: Element): Element | null {
  const row = tcEl.parentNode as Element | null
  if (!row) return null
  const cells = getChildrenByLocalName(row, 'tc')
  const myIndex = cells.indexOf(tcEl)
  const labelCell = myIndex > 0 ? cells[myIndex - 1] : cells[0]
  if (!labelCell) return null
  const rPr = getElementsByLocalName(labelCell, 'rPr')[0]
  return rPr ? (rPr.cloneNode(true) as Element) : null
}

function createTextElement(xmlDoc: Document, text: string): Element {
  const tEl = xmlDoc.createElementNS(W_NS, 'w:t')
  if (/^\s|\s$/.test(text)) {
    tEl.setAttribute('xml:space', 'preserve')
  }
  tEl.textContent = sanitizeExtractedText(text)
  return tEl
}

/** Replace the first matching placeholder run inside a paragraph while keeping formatting */
function replaceMarkerInParagraph(
  xmlDoc: Document,
  pEl: Element,
  value: string,
  markerText?: string,
  blankKind?: string
): boolean {
  const safeVal = sanitizeExtractedText(value)
  const tNodes = getElementsByLocalName(pEl, 't')

  if (blankKind === 'checkbox') {
    const isChecked = /^(?:yes|true|checked|हां|हाँ|\[x\])$/i.test(safeVal.trim())
    const glyph = isChecked ? '☑' : '☐'
    for (const tNode of tNodes) {
      const txt = tNode.textContent ?? ''
      if (/(?:☐|□|\[\s*\]|\(\s*\))/.test(txt)) {
        tNode.textContent = txt.replace(/(?:☐|□|\[\s*\]|\(\s*\))/, glyph)
        return true
      }
    }
    return false
  }

  // Case 1: replace explicit marker text directly in a single text node
  if (markerText) {
    for (const tNode of tNodes) {
      const txt = tNode.textContent ?? ''
      const idx = txt.indexOf(markerText)
      if (idx !== -1) {
        tNode.textContent = txt.slice(0, idx) + safeVal + txt.slice(idx + markerText.length)
        if (/^\s|\s$/.test(tNode.textContent)) tNode.setAttribute('xml:space', 'preserve')
        return true
      }
    }
  }

  // Case 2: marker spans multiple w:t nodes — flatten across nodes keeping first run's style
  if (tNodes.length > 0) {
    const combined = tNodes.map((n) => n.textContent ?? '').join('')
    const match =
      (markerText && combined.includes(markerText) ? markerText : null) ||
      combined.match(/(?:_{3,}|\.{3,}|…{2,}|-{4,})/)?.[0]

    if (match) {
      const start = combined.indexOf(match)
      const end = start + match.length
      let cursor = 0
      for (const tNode of tNodes) {
        const txt = tNode.textContent ?? ''
        const nodeStart = cursor
        const nodeEnd = cursor + txt.length
        cursor = nodeEnd

        if (nodeEnd <= start || nodeStart >= end) continue

        const localStart = Math.max(0, start - nodeStart)
        const localEnd = Math.min(txt.length, end - nodeStart)
        const isFirstHit = nodeStart <= start && start < nodeEnd
        const replacement = isFirstHit ? safeVal : ''
        tNode.textContent = txt.slice(0, localStart) + replacement + txt.slice(localEnd)
        if (/^\s|\s$/.test(tNode.textContent)) tNode.setAttribute('xml:space', 'preserve')
      }
      return true
    }
  }

  // Case 3: colon label or question with no inline run — append answer run
  const rEl = xmlDoc.createElementNS(W_NS, 'w:r')
  const existingRPr = getElementsByLocalName(pEl, 'rPr')[0]
  if (existingRPr) {
    const cloned = existingRPr.cloneNode(true) as Element
    // Ensure filled answer is not forced bold just because the label was bold
    const bNodes = getChildrenByLocalName(cloned, 'b')
    for (const b of bNodes) cloned.removeChild(b)
    rEl.appendChild(cloned)
  }
  rEl.appendChild(createTextElement(xmlDoc, ` ${safeVal}`))
  pEl.appendChild(rEl)
  return true
}

function fillTableCell(xmlDoc: Document, tcEl: Element, value: string, blankKind?: string, markerText?: string): boolean {
  const paras = getChildrenByLocalName(tcEl, 'p')
  if (blankKind === 'checkbox' || blankKind === 'rule') {
    for (const pEl of paras) {
      if (replaceMarkerInParagraph(xmlDoc, pEl, value, markerText, blankKind)) {
        return true
      }
    }
  }

  let targetP = paras[0]
  if (!targetP) {
    targetP = xmlDoc.createElementNS(W_NS, 'w:p')
    tcEl.appendChild(targetP)
  }

  // Remove placeholder text inside empty/underscore cell before inserting clean answer
  for (const child of Array.from(targetP.childNodes)) {
    if (child.nodeType === 1) {
      const el = child as Element
      const localName = el.localName || el.nodeName.replace(/^[^:]+:/, '')
      if (localName === 'r') targetP.removeChild(el)
    }
  }

  const rEl = xmlDoc.createElementNS(W_NS, 'w:r')
  const inheritedRPr = getLabelCellRunProps(tcEl)
  if (inheritedRPr) {
    // Drop bold from label style so filled answers read naturally
    for (const b of getChildrenByLocalName(inheritedRPr, 'b')) inheritedRPr.removeChild(b)
    for (const bCs of getChildrenByLocalName(inheritedRPr, 'bCs')) inheritedRPr.removeChild(bCs)
    rEl.appendChild(inheritedRPr)
  }
  rEl.appendChild(createTextElement(xmlDoc, value))
  targetP.appendChild(rEl)
  return true
}

export interface FillDocxResult {
  bytes: Uint8Array
  filledCount: number
  skippedCount: number
  warnings: string[]
}

/**
 * Edit an existing DOCX archive in place.
 * Only word/document.xml (and any edited header/footer XML parts) are modified;
 * every other ZIP entry (styles, theme, media, relationships, numbering) stays byte-identical.
 */
export function fillDocxBytes(
  originalBytes: Uint8Array,
  questions: Question[],
  answers: Record<string, AnswerEntry>
): FillDocxResult {
  const entries = unzipSync(originalBytes)
  validateZipExpansion(entries, originalBytes.byteLength)

  const docEntry = entries['word/document.xml']
  if (!docEntry) {
    throw new Error('Original DOCX is missing word/document.xml.')
  }

  const decoder = new TextDecoder('utf-8', { fatal: false })
  const encoder = new TextEncoder()
  const xmlDoc = parseXmlDocument(decoder.decode(docEntry))
  const bodyEl = getElementsByLocalName(xmlDoc, 'body')[0]
  if (!bodyEl) {
    throw new Error('Original DOCX document body could not be located.')
  }

  // Index top-level body paragraphs and tables once for O(1) lookup by ref
  const bodyParagraphs: Element[] = []
  const bodyTables: Element[] = []
  for (let i = 0; i < bodyEl.childNodes.length; i++) {
    const node = bodyEl.childNodes[i]
    if (node.nodeType !== 1) continue
    const el = node as Element
    const localName = el.localName || el.nodeName.replace(/^[^:]+:/, '')
    if (localName === 'p') bodyParagraphs.push(el)
    else if (localName === 'tbl') bodyTables.push(el)
  }

  let filledCount = 0
  let skippedCount = 0
  const warnings: string[] = []
  const touchedMarkers = new Map<string, number>()

  for (const question of questions) {
    const entry = answers[question.id]
    if (!entry || !entry.value.trim()) continue

    for (const loc of question.locations) {
      const ref = loc.ref
      // Paragraph location: p:<index>
      const pMatch = ref.match(/^p:(\d+)$/)
      if (pMatch) {
        const pEl = bodyParagraphs[Number(pMatch[1])]
        if (!pEl) {
          skippedCount++
          continue
        }
        const ok = replaceMarkerInParagraph(
          xmlDoc,
          pEl,
          entry.value,
          loc.markerText,
          loc.blankKind
        )
        if (ok) {
          filledCount++
          touchedMarkers.set(ref, (touchedMarkers.get(ref) ?? 0) + 1)
        } else {
          skippedCount++
        }
        continue
      }

      // Table cell location: t:<tIdx>:r:<rIdx>:c:<cIdx>
      const tMatch = ref.match(/^t:(\d+):r:(\d+):c:(\d+)$/)
      if (tMatch) {
        const tblEl = bodyTables[Number(tMatch[1])]
        const rows = tblEl ? getChildrenByLocalName(tblEl, 'tr') : []
        const trEl = rows[Number(tMatch[2])]
        const cells = trEl ? getChildrenByLocalName(trEl, 'tc') : []
        const tcEl = cells[Number(tMatch[3])]
        if (!tcEl) {
          skippedCount++
          continue
        }
        const ok = fillTableCell(xmlDoc, tcEl, entry.value, loc.blankKind, loc.markerText)
        if (ok) filledCount++
        else skippedCount++
        continue
      }

      // Non-DOCX reconstructed ref fallback ignored for in-place editing
      skippedCount++
    }
  }

  // Serialize updated document.xml and preserve all other entries untouched (byte-identical)
  const serializer = new XMLSerializer()
  let serializedXml = serializer.serializeToString(xmlDoc)
  if (!serializedXml.startsWith('<?xml')) {
    serializedXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${serializedXml}`
  }

  const nextEntries: Record<string, Uint8Array> = {}
  for (const [name, data] of Object.entries(entries)) {
    if (name === 'word/document.xml') {
      nextEntries[name] = encoder.encode(serializedXml)
    } else {
      // Unedited ZIP part copied verbatim
      nextEntries[name] = data
    }
  }

  if (filledCount === 0 && Object.values(answers).some((a) => a.value.trim())) {
    warnings.push('No matching placeholder locations were modified in the DOCX XML.')
  }

  const outBytes = zipSync(nextEntries, { level: 6 })
  return {
    bytes: outBytes,
    filledCount,
    skippedCount,
    warnings,
  }
}
