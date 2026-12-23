import { normalizeLabel } from './normalize'
import type { BlankKind, Block, SectionId } from './types'
import { detectSectionFromHeading } from './vocabulary'

export interface DetectedBlank {
  blockId: string
  ref: string
  page: number
  pageEstimated?: boolean
  sectionId: SectionId
  blankKind: BlankKind
  rawLabel: string
  snippet: string
  markerStart?: number
  markerEnd?: number
  markerText?: string
  optionLabel?: string
  /** Optional subject key for repeatable table rows (e.g., "heir-2") */
  subject?: string
}

export interface DetectedPrinted {
  blockId: string
  ref: string
  page: number
  pageEstimated?: boolean
  sectionId: SectionId
  label: string
  value: string
  snippet: string
}

/** Match 3+ underscores, middle dots, or dotted runs */
const RULE_RUN_RE = /(?:_{3,}|\.{3,}|…{2,}|-{4,})/g
/** Unticked checkbox glyphs */
const UNTICKED_BOX_RE = /(?:☐|□|\[[\s_]{0,2}\]|\([\s_]{0,2}\))/g
/** Ticked checkbox glyphs */
const TICKED_BOX_RE = /(?:☑|☒|✓|✔|\[[xX✓✓]\]|\([xX✓]\))/
/** Colon label followed by value */
const COLON_KV_RE = /^(.{2,68}?)\s*[:：]\s*(.+)$/u
/** Colon label ending empty */
const COLON_EMPTY_RE = /^(.{2,68}?)\s*[:：]\s*$/u
/** Label separated by dotted/underscore leader with printed value */
const LEADER_KV_RE = /^(.{2,60}?)\s*(?:_{2,}|\.{3,})\s*([^\s_.].*)$/u

function isBlankPlaceholder(val: string): boolean {
  const trimmed = val.trim()
  if (!trimmed) return true
  if (/^[_.…\-\s/()[\]]+$/.test(trimmed)) return true
  if (/^(?:dd[/\-.]mm[/\-.]yyyy|____|n\/a\s*\(blank\))$/i.test(trimmed)) return true
  return false
}

function looksLikeHeaderFooterNoise(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return true
  if (/^page\s+\d+(\s+of\s+\d+)?$/i.test(trimmed)) return true
  if (/^पृष्ठ\s+\d+/u.test(trimmed)) return true
  if (/^confidential|for office use only/i.test(trimmed)) return true
  return false
}

function looksLikeSectionHeading(text: string): boolean {
  const clean = text.trim().replace(/[:：]\s*$/, '')
  if (!clean || clean.length > 90) return false
  // Short uppercase headings or numbered section headers
  if (/^(?:section|part|annexure|भाग|खंड|परिशिष्ट)\s+[a-z0-9ivx\u0966-\u096F]+/iu.test(clean)) {
    return true
  }
  const detected = detectSectionFromHeading(clean)
  if (detected && clean.split(/\s+/).length <= 7 && !/\b(?:name|number|no|date|code|ifsc|amount|pan|aadhaar)\b/i.test(clean)) {
    return true
  }
  if (clean.endsWith('Details') || clean.endsWith('विवरण') || clean.endsWith('जानकारी')) {
    return true
  }
  return false
}

function cleanLabelText(raw: string): string {
  return raw
    .replace(/^\s*(?:\([a-z0-9\u0966-\u096F]+\)|[a-z0-9\u0966-\u096F]+[.)])\s*/iu, '')
    .replace(/[:：\-–—*]+\s*$/u, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function isDecorativeRuleOnly(text: string): boolean {
  const stripped = text.replace(/[_\-.…=*\s]/g, '')
  return stripped.length === 0
}

/**
 * Detect blanks and already-printed label/value pairs across a parsed document's blocks.
 * Pure 6-rule detector:
 * 1. rule: underscore / dotted runs (e.g., "Name: ______")
 * 2. cell: empty table cell with a row/column label
 * 3. checkbox: unticked checkbox glyph or "[ ]"
 * 4. colon: label ending in ":" with nothing after it
 * 5. no-value: label on one line followed by an empty/blank line
 * 6. question: printed interrogative ending in "?" with no blank
 */
export function detectBlanksAndPrinted(blocks: Block[]): {
  blanks: DetectedBlank[]
  printed: DetectedPrinted[]
  blankKindCounts: Record<BlankKind, number>
} {
  const blanks: DetectedBlank[] = []
  const printed: DetectedPrinted[] = []
  const blankKindCounts: Record<BlankKind, number> = {
    rule: 0,
    cell: 0,
    checkbox: 0,
    colon: 0,
    'no-value': 0,
    question: 0,
  }

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]
    const text = block.text.trim()

    // Skip headers/footers unless they clearly contain an actionable blank rule
    if (block.type === 'header' || block.type === 'footer') {
      if (looksLikeHeaderFooterNoise(text)) continue
      if (!RULE_RUN_RE.test(text)) continue
      RULE_RUN_RE.lastIndex = 0
    }

    if (block.type === 'heading') continue

    // RULE 2: Empty table cell with a row/col label
    if (block.type === 'tableCell') {
      const label = (block.label || block.table?.rowLabel || block.table?.colHeader || '').trim()
      const cleanLbl = cleanLabelText(label)

      // Determine subject for repeatable rows (e.g., Legal Heirs table with col headers)
      let subject: string | undefined
      if (block.table && block.table.rowIndex > 0 && block.table.colHeader && block.sectionId === 'heirs') {
        subject = `heir-${block.table.rowIndex}`
      } else if (block.table && block.table.rowIndex > 0 && block.table.rowCount >= 3 && block.table.colCount >= 3 && !block.table.rowLabel) {
        subject = `row-${block.table.tableIndex}-${block.table.rowIndex}`
      }

      if (isBlankPlaceholder(text)) {
        if (cleanLbl && cleanLbl.length >= 2 && !/^(?:sr\.?\s*no|s\.?\s*no|क्र\.?\s*सं|signature|हस्ताक्षर)$/i.test(cleanLbl)) {
          blanks.push({
            blockId: block.id,
            ref: block.ref,
            page: block.page,
            pageEstimated: block.pageEstimated,
            sectionId: block.sectionId,
            blankKind: 'cell',
            rawLabel: cleanLbl,
            snippet: `${cleanLbl}: [empty cell]`,
            subject,
          })
          blankKindCounts.cell++
        }
        continue
      }

      // Checkboxes inside table cells
      if (UNTICKED_BOX_RE.test(text)) {
        UNTICKED_BOX_RE.lastIndex = 0
        const optionLabel = text.replace(UNTICKED_BOX_RE, '').trim()
        blanks.push({
          blockId: block.id,
          ref: block.ref,
          page: block.page,
          pageEstimated: block.pageEstimated,
          sectionId: block.sectionId,
          blankKind: 'checkbox',
          rawLabel: cleanLbl || optionLabel || 'Checkbox',
          snippet: text,
          markerText: text.match(UNTICKED_BOX_RE)?.[0],
          optionLabel: optionLabel || undefined,
          subject,
        })
        blankKindCounts.checkbox++
        continue
      }

      // Non-empty table cell paired with a label => already printed value!
      if (
        cleanLbl &&
        !TICKED_BOX_RE.test(text) &&
        !RULE_RUN_RE.test(text) &&
        block.table &&
        block.table.colIndex > 0 &&
        cleanLbl.toLowerCase() !== text.toLowerCase() &&
        text.length <= 180
      ) {
        printed.push({
          blockId: block.id,
          ref: block.ref,
          page: block.page,
          pageEstimated: block.pageEstimated,
          sectionId: block.sectionId,
          label: cleanLbl,
          value: text,
          snippet: `${cleanLbl}: ${text}`,
        })
        continue
      }
      RULE_RUN_RE.lastIndex = 0

      // Underscore/dotted rule inside a table cell
      const ruleMatches = [...text.matchAll(RULE_RUN_RE)]
      if (ruleMatches.length > 0 && !isDecorativeRuleOnly(text)) {
        const first = ruleMatches[0]
        const before = cleanLabelText(text.slice(0, first.index ?? 0))
        blanks.push({
          blockId: block.id,
          ref: block.ref,
          page: block.page,
          pageEstimated: block.pageEstimated,
          sectionId: block.sectionId,
          blankKind: 'rule',
          rawLabel: before || cleanLbl || 'Value',
          snippet: text,
          markerStart: first.index,
          markerEnd: (first.index ?? 0) + first[0].length,
          markerText: first[0],
          subject,
        })
        blankKindCounts.rule++
      }
      continue
    }

    if (!text || isDecorativeRuleOnly(text)) continue

    // RULE 3: Checkbox block or paragraph with unticked boxes
    if (block.type === 'checkbox' || UNTICKED_BOX_RE.test(text)) {
      UNTICKED_BOX_RE.lastIndex = 0
      const boxMatches = [...text.matchAll(UNTICKED_BOX_RE)]
      if (boxMatches.length > 0) {
        // Group "[ ] Yes  [ ] No" into a single choice question
        const firstBoxIdx = boxMatches[0].index ?? 0
        const prefixLabel = cleanLabelText(text.slice(0, firstBoxIdx))
        const options = boxMatches
          .map((m, idx) => {
            const start = (m.index ?? 0) + m[0].length
            const end = idx + 1 < boxMatches.length ? (boxMatches[idx + 1].index ?? text.length) : text.length
            return text.slice(start, end).trim().replace(/^[/|,\-–—]+|[/|,\-–—]+$/g, '').trim()
          })
          .filter(Boolean)

        const rawLabel = prefixLabel || (options.length === 1 ? options[0] : 'Select option')
        blanks.push({
          blockId: block.id,
          ref: block.ref,
          page: block.page,
          pageEstimated: block.pageEstimated,
          sectionId: block.sectionId,
          blankKind: 'checkbox',
          rawLabel,
          snippet: text,
          markerStart: boxMatches[0].index,
          markerEnd: (boxMatches[0].index ?? 0) + boxMatches[0][0].length,
          markerText: boxMatches[0][0],
          optionLabel: options.join(' | ') || undefined,
        })
        blankKindCounts.checkbox++
        continue
      }
      // Ticked checkbox is NOT a blank (TC-04)
      if (TICKED_BOX_RE.test(text)) continue
    }

    // Check printed leader KV first: "Branch Name ........ Civil Lines" (skip if value also contains blank rules)
    const leaderKv = text.match(LEADER_KV_RE)
    if (leaderKv && !isBlankPlaceholder(leaderKv[2]) && !/(?:_{3,}|\.{3,}|…{2,})/.test(leaderKv[2])) {
      const lbl = cleanLabelText(leaderKv[1])
      if (lbl.length >= 2) {
        printed.push({
          blockId: block.id,
          ref: block.ref,
          page: block.page,
          pageEstimated: block.pageEstimated,
          sectionId: block.sectionId,
          label: lbl,
          value: leaderKv[2].trim(),
          snippet: text,
        })
        continue
      }
    }

    // RULE 1: Underscore or dotted run(s) in paragraph
    const ruleMatches = [...text.matchAll(RULE_RUN_RE)]
    if (ruleMatches.length > 0) {
      let prevEnd = 0
      for (let mIdx = 0; mIdx < ruleMatches.length; mIdx++) {
        const match = ruleMatches[mIdx]
        const start = match.index ?? 0
        const beforeText = text.slice(prevEnd, start)
        const rawLabel = cleanLabelText(beforeText)
        prevEnd = start + match[0].length

        // Guard: if a sentence has two blanks ("Name ____ Address ____"), attach label to its own segment
        const labelToUse =
          rawLabel.length >= 2
            ? rawLabel
            : mIdx === 0
              ? cleanLabelText(text.slice(0, start)) || 'Field'
              : `Continued field ${mIdx + 1}`

        blanks.push({
          blockId: block.id,
          ref: block.ref,
          page: block.page,
          pageEstimated: block.pageEstimated,
          sectionId: block.sectionId,
          blankKind: 'rule',
          rawLabel: labelToUse,
          snippet: text,
          markerStart: start,
          markerEnd: prevEnd,
          markerText: match[0],
        })
        blankKindCounts.rule++
      }
      continue
    }

    // Printed "Label: Value" line vs empty "Label:" line
    const colonKv = text.match(COLON_KV_RE)
    if (colonKv) {
      const rawLbl = cleanLabelText(colonKv[1])
      const rawVal = colonKv[2].trim()
      // Avoid mistaking time "10:30" or URLs "https://" as KV
      const hasNumericOnlyLabel = /^\d+$/.test(rawLbl)
      if (!hasNumericOnlyLabel && rawLbl.length >= 2 && !rawLbl.toLowerCase().startsWith('http')) {
        if (isBlankPlaceholder(rawVal)) {
          blanks.push({
            blockId: block.id,
            ref: block.ref,
            page: block.page,
            pageEstimated: block.pageEstimated,
            sectionId: block.sectionId,
            blankKind: 'colon',
            rawLabel: rawLbl,
            snippet: text,
          })
          blankKindCounts.colon++
        } else {
          printed.push({
            blockId: block.id,
            ref: block.ref,
            page: block.page,
            pageEstimated: block.pageEstimated,
            sectionId: block.sectionId,
            label: rawLbl,
            value: rawVal,
            snippet: text,
          })
        }
        continue
      }
    }

    // RULE 4 & RULE 5: Label ending in ":" with nothing after it (skip headings!)
    const colonEmpty = text.match(COLON_EMPTY_RE)
    if (colonEmpty) {
      if (looksLikeSectionHeading(text)) continue
      const nextBlock = blocks[i + 1]
      const nextIsEmpty = !nextBlock || !nextBlock.text.trim() || isDecorativeRuleOnly(nextBlock.text)
      const rawLbl = cleanLabelText(colonEmpty[1])
      if (rawLbl.length >= 2 && !/^(?:note|tip|important|नोट|सूचना)$/i.test(normalizeLabel(rawLbl))) {
        blanks.push({
          blockId: block.id,
          ref: block.ref,
          page: block.page,
          pageEstimated: block.pageEstimated,
          sectionId: block.sectionId,
          blankKind: nextIsEmpty ? 'no-value' : 'colon',
          rawLabel: rawLbl,
          snippet: text,
        })
        if (nextIsEmpty) blankKindCounts['no-value']++
        else blankKindCounts.colon++
      }
      continue
    }

    // RULE 6: Printed interrogative ending in "?" with no blank
    if (
      text.length >= 8 &&
      text.length <= 160 &&
      (text.endsWith('?') || text.endsWith('？')) &&
      !/^(?:note|faq|why\s+is\s+this)/i.test(text)
    ) {
      blanks.push({
        blockId: block.id,
        ref: block.ref,
        page: block.page,
        pageEstimated: block.pageEstimated,
        sectionId: block.sectionId,
        blankKind: 'question',
        rawLabel: cleanLabelText(text.replace(/[?？]+$/, '')),
        snippet: text,
      })
      blankKindCounts.question++
    }
  }

  return { blanks, printed, blankKindCounts }
}
