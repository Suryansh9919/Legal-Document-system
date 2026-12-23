import { detectBlanksAndPrinted } from './blanks'
import { matchSourcesToQuestions } from './matcher'
import { normalizeLabel } from './normalize'
import type {
  AnalysisStats,
  AnswerEntry,
  DocumentAnalysis,
  FieldDef,
  FieldLocation,
  ParsedDoc,
  PrintedValue,
  Question,
  SectionId,
  SourceDoc,
} from './types'
import { makeId } from './utils'
import { SECTION_META, resolveFieldDef } from './vocabulary'

function inferControlFromLabel(label: string): FieldDef['control'] {
  const norm = normalizeLabel(label)
  if (/date|dob|तिथि|दिनांक/.test(norm)) return 'date'
  if (/email|ईमेल/.test(norm)) return 'email'
  if (/mobile|phone|contact|मोबाइल|दूरभाष/.test(norm)) return 'phone'
  if (/ifsc|आईएफएससी/.test(norm)) return 'ifsc'
  if (/pan|पैन/.test(norm)) return 'pan'
  if (/aadhaar|aadhar|आधार/.test(norm)) return 'aadhaar'
  if (/pin code|pincode|पिन/.test(norm)) return 'pincode'
  if (/address|पता/.test(norm)) return 'textarea'
  if (/amount|age|राशि|आयु|रकम/.test(norm)) return 'number'
  return 'text'
}

/**
 * Pure base analysis of a parsed form document.
 * Produces printed values, grouped questions (merging repeated identical occurrences),
 * and accurate document statistics. Never calls the network or DOM.
 */
export function analyzeDocument(doc: ParsedDoc): DocumentAnalysis {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const { blanks, printed, blankKindCounts } = detectBlanksAndPrinted(doc.blocks)

  // Map printed values and assign catalogue keys when recognizable
  const printedValues: PrintedValue[] = printed.map((p) => {
    const resolved = resolveFieldDef(p.label, p.sectionId)
    return {
      id: makeId('pv'),
      fieldKey: resolved.def?.key,
      label: p.label,
      value: p.value,
      page: p.page,
      pageEstimated: p.pageEstimated,
      sectionId: p.sectionId,
      ref: p.ref,
      blockId: p.blockId,
    }
  })

  // Group blanks into unique Questions.
  // Never merge fields simply because their labels look similar —
  // only merge when they resolve to the SAME exact catalogue key AND same subject (or exact normalized label + section).
  const questionMap = new Map<string, Question>()
  let repeatedMerged = 0
  let orderCounter = 0

  for (const blank of blanks) {
    const resolved = resolveFieldDef(blank.rawLabel, blank.sectionId)
    const subject = blank.subject || 'doc'

    // For checkbox options, keep unique per block to prevent collapsing distinct declarations
    let groupKey: string
    let fieldKey: string
    let def: FieldDef

    if (blank.blankKind === 'checkbox') {
      const norm = normalizeLabel(blank.rawLabel)
      fieldKey = resolved.def?.key || `custom.checkbox.${norm || orderCounter}`
      groupKey = `checkbox::${blank.blockId}::${norm}`
      const options = blank.optionLabel
        ? blank.optionLabel.split('|').map((o) => o.trim()).filter(Boolean)
        : []
      def =
        options.length >= 2
          ? {
              key: fieldKey,
              sectionId: blank.sectionId,
              labelEn: blank.rawLabel,
              labelHi: blank.rawLabel,
              control: 'select',
              options: options.map((opt) => ({ value: opt, labelEn: opt, labelHi: opt })),
            }
          : {
              key: fieldKey,
              sectionId: blank.sectionId,
              labelEn: blank.rawLabel,
              labelHi: blank.rawLabel,
              control: 'checkbox',
              options: [
                { value: 'Yes', labelEn: 'Yes / Tick box', labelHi: 'हाँ / चिह्नित करें' },
                { value: 'No', labelEn: 'No / Leave unticked', labelHi: 'नहीं / खाली छोड़ें' },
              ],
            }
    } else if (resolved.def && !resolved.ambiguous) {
      fieldKey = resolved.def.key
      groupKey = `${fieldKey}::${subject}`
      def = resolved.def
    } else {
      const norm = normalizeLabel(blank.rawLabel) || `field-${orderCounter}`
      fieldKey = resolved.def ? `${resolved.def.key}` : `custom.${blank.sectionId}.${norm}`
      // Ambiguous or custom labels are scoped to section + normalized label + subject so distinct people aren't merged
      groupKey = `${blank.sectionId}::${norm}::${subject}`
      def = {
        key: fieldKey,
        sectionId: blank.sectionId,
        labelEn: blank.rawLabel,
        labelHi: resolved.def && resolved.ambiguous ? `${blank.rawLabel} (${resolved.def.labelHi})` : blank.rawLabel,
        control: inferControlFromLabel(blank.rawLabel),
      }
    }

    const location: FieldLocation = {
      blockId: blank.blockId,
      ref: blank.ref,
      page: blank.page,
      pageEstimated: blank.pageEstimated,
      sectionId: blank.sectionId,
      blankKind: blank.blankKind,
      rawLabel: blank.rawLabel,
      snippet: blank.snippet,
      markerStart: blank.markerStart,
      markerEnd: blank.markerEnd,
      markerText: blank.markerText,
      optionLabel: blank.optionLabel,
    }

    const existing = questionMap.get(groupKey)
    if (existing) {
      existing.locations.push(location)
      repeatedMerged++
    } else {
      const qId = `${groupKey}::${orderCounter}`
      questionMap.set(groupKey, {
        id: qId,
        fieldKey,
        subject: blank.subject,
        def,
        rawLabel: blank.rawLabel,
        sectionId: blank.sectionId,
        locations: [location],
        status: 'blank',
        suggestions: [],
        order: orderCounter++,
      })
    }
  }

  const questions = [...questionMap.values()]
  const stats: AnalysisStats = {
    pages: doc.pageCount,
    pageCountEstimated: doc.pageCountEstimated,
    blocks: doc.blocks.length,
    sections: Math.max(1, new Set(questions.map((q) => q.sectionId)).size),
    fieldInstances: printedValues.length + blanks.length,
    printedValues: printedValues.length,
    blankPositions: blanks.length,
    emptyTableCells: blankKindCounts.cell,
    checkboxes: blankKindCounts.checkbox,
    repeatedMerged,
    totalQuestions: questions.length,
    autoMatched: 0,
    suggestedMatches: 0,
    conflicts: 0,
    remainingBlanks: questions.length,
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now()
  return {
    doc,
    printedValues,
    questions,
    sources: [],
    unmatchedSourceFields: [],
    conflicts: [],
    stats,
    durationMs: Math.max(1, Math.round(t1 - t0)),
  }
}

/**
 * Attach supporting documents to a BASE analysis (never mutating baseAnalysis).
 * Adding, deduplicating, or removing a source recomputes cleanly and deterministically.
 */
export function attachSources(
  baseAnalysis: DocumentAnalysis,
  sources: SourceDoc[],
  rejectedKeys: Set<string> = new Set()
): DocumentAnalysis {
  // Deduplicate sources by id
  const uniqueSources: SourceDoc[] = []
  const seenIds = new Set<string>()
  for (const s of sources) {
    if (seenIds.has(s.id)) continue
    seenIds.add(s.id)
    uniqueSources.push(s)
  }

  const { questions, conflicts, unmatchedSourceFields } = matchSourcesToQuestions(
    baseAnalysis.questions,
    uniqueSources,
    rejectedKeys
  )

  return recountAnalysis({
    ...baseAnalysis,
    questions,
    sources: uniqueSources,
    conflicts,
    unmatchedSourceFields,
  })
}

export function recountAnalysis(analysis: DocumentAnalysis): DocumentAnalysis {
  let autoMatched = 0
  let suggestedMatches = 0
  for (const q of analysis.questions) {
    if (q.autoCandidate) autoMatched++
    else if (q.suggestions.length > 0 && !q.conflict) suggestedMatches++
  }
  const conflicts = analysis.conflicts.length
  const remainingBlanks = Math.max(0, analysis.questions.length - autoMatched)

  return {
    ...analysis,
    stats: {
      ...analysis.stats,
      totalQuestions: analysis.questions.length,
      autoMatched,
      suggestedMatches,
      conflicts,
      remainingBlanks,
    },
  }
}

/** Merge auto-matched candidates (where user hasn't explicitly overridden/answered) with user answers */
export function getEffectiveAnswers(
  analysis: DocumentAnalysis,
  userAnswers: Record<string, AnswerEntry>
): Record<string, AnswerEntry> {
  const merged: Record<string, AnswerEntry> = {}
  for (const q of analysis.questions) {
    if (userAnswers[q.id]?.value !== undefined) {
      merged[q.id] = userAnswers[q.id]
    } else if (q.autoCandidate) {
      merged[q.id] = {
        value: q.autoCandidate.value,
        origin: 'auto',
        updatedAt: Date.now(),
        provenance: q.autoCandidate.provenance,
      }
    }
  }
  return merged
}

export interface SectionGroup {
  sectionId: SectionId
  labelEn: string
  labelHi: string
  order: number
  questions: Question[]
  answeredCount: number
}

export function buildSectionGroups(
  questions: Question[],
  effectiveAnswers: Record<string, AnswerEntry>
): SectionGroup[] {
  const map = new Map<SectionId, Question[]>()
  for (const q of questions) {
    const arr = map.get(q.sectionId) ?? []
    arr.push(q)
    map.set(q.sectionId, arr)
  }

  return [...map.entries()]
    .map(([sectionId, qs]) => {
      const meta = SECTION_META[sectionId] || SECTION_META.other
      const answeredCount = qs.filter((q) => Boolean(effectiveAnswers[q.id]?.value.trim())).length
      return {
        sectionId,
        labelEn: meta.labelEn,
        labelHi: meta.labelHi,
        order: meta.order,
        questions: qs,
        answeredCount,
      }
    })
    .sort((a, b) => a.order - b.order)
}
