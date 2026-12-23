import { normalizeValue, shapeFitsControl, tokenOverlapScore } from './normalize'
import type {
  CandidateMatch,
  ConflictRecord,
  ExtractedSourceField,
  Question,
  SourceDoc,
} from './types'
import { isAmbiguousLabel, isGenericLabel, lookupAliasOwners } from './vocabulary'

export const MATCH_FLOOR = 0.45
export const AUTO_FILL_THRESHOLD = 0.74
export const SAFETY_CAP = 0.6

export interface MatchScoreResult {
  score: number
  reasons: string[]
  cappedReason?: CandidateMatch['cappedReason']
}

/**
 * Score how strongly a scraped source field matches an unanswered form question.
 *
 * Weights (capped at 1.0):
 * - Same catalogue field key (alias match): 0.55
 * - Normalized token overlap: 0.25
 * - Value shape suits control: 0.12
 * - Section / source-type alignment: 0.08
 *
 * Hard safety rules:
 * - Shape mismatch => score 0 (hard refusal)
 * - Generic label ("Name", "Certificate No") => capped at 0.60 (never auto-filled)
 * - Shared/ambiguous label ("Father's Name", "Address") => capped at 0.60 (never auto-filled)
 * - Low OCR reading confidence (< 0.72) => capped at 0.60
 */
export function scoreCandidateMatch(
  question: Question,
  source: SourceDoc,
  field: ExtractedSourceField
): MatchScoreResult {
  // Hard refusal: value shape must fit the question's control type
  if (!shapeFitsControl(question.def.control, field.value)) {
    return { score: 0, reasons: ['Value format does not match expected field type'] }
  }

  let score = 0
  const reasons: string[] = []

  // 1. Catalogue / alias match (0.55)
  const owners = lookupAliasOwners(field.label)
  const exactCatalogueMatch =
    (field.fieldKey && field.fieldKey === question.fieldKey) ||
    owners.includes(question.fieldKey)

  if (exactCatalogueMatch) {
    score += 0.55
    reasons.push('Matched field catalogue alias')
  }

  // 2. Normalized token overlap (0.25)
  const overlapWithRaw = tokenOverlapScore(field.label, question.rawLabel)
  const overlapWithEn = tokenOverlapScore(field.label, question.def.labelEn)
  const overlapWithHi = tokenOverlapScore(field.label, question.def.labelHi)
  const bestOverlap = Math.max(overlapWithRaw, overlapWithEn, overlapWithHi)
  if (bestOverlap > 0) {
    score += bestOverlap * 0.25
    if (bestOverlap >= 0.5) reasons.push(`Label similarity (${Math.round(bestOverlap * 100)}%)`)
  }

  // 3. Value shape compatibility (0.12)
  score += 0.12
  reasons.push('Value shape matches control')

  // 4. Section & source-type proximity (0.08)
  const sourceSectionAffinity: Record<SourceDoc['kind'], string[]> = {
    death_certificate: ['death', 'deceased'],
    aadhaar: ['identity', 'address', 'claimant', 'deceased'],
    pan: ['identity', 'claimant', 'deceased'],
    bank_passbook: ['bank', 'claimant'],
    family_register: ['heirs', 'deceased', 'address'],
    address_proof: ['address', 'claimant'],
    other: [],
  }
  if (sourceSectionAffinity[source.kind]?.includes(question.sectionId)) {
    score += 0.08
    reasons.push('Document type matches section context')
  }

  // Multiply slightly by extraction confidence if OCR was used
  if (source.usedOcr) {
    score = score * Math.max(0.65, field.confidence)
  }

  score = Math.min(1, Math.round(score * 100) / 100)

  // Safety caps — never auto-apply doubtful, generic, or shared labels
  let cappedReason: CandidateMatch['cappedReason']
  if (isGenericLabel(field.label)) {
    if (score > SAFETY_CAP) score = SAFETY_CAP
    cappedReason = 'generic-label'
    reasons.push('Capped for review: generic label')
  } else if (isAmbiguousLabel(field.label) || (question.subject && question.subject.startsWith('heir-'))) {
    if (score > SAFETY_CAP) score = SAFETY_CAP
    cappedReason = 'ambiguous-label'
    reasons.push('Capped for review: label can belong to multiple people/fields')
  } else if (source.usedOcr && field.confidence < 0.72) {
    if (score > SAFETY_CAP) score = SAFETY_CAP
    cappedReason = 'low-ocr-confidence'
    reasons.push('Capped for review: low OCR confidence')
  }

  return { score, reasons, cappedReason }
}

/**
 * Match all extracted source fields against unanswered questions.
 * Detects conflicts whenever two distinct supporting values exceed MATCH_FLOOR
 * for the same question — never choosing a winner silently.
 */
export function matchSourcesToQuestions(
  baseQuestions: Question[],
  sources: SourceDoc[],
  rejectedKeys: Set<string> = new Set()
): {
  questions: Question[]
  conflicts: ConflictRecord[]
  unmatchedSourceFields: Array<{ sourceId: string; fileName: string; field: ExtractedSourceField }>
} {
  const matchedSourceFieldIds = new Set<string>()
  const conflicts: ConflictRecord[] = []

  const updatedQuestions: Question[] = baseQuestions.map((q) => {
    const candidates: CandidateMatch[] = []

    for (const source of sources) {
      for (const field of source.fields) {
        const rejectionKey = `${q.id}::${source.id}::${field.value}`
        if (rejectedKeys.has(rejectionKey)) continue

        const scored = scoreCandidateMatch(q, source, field)
        if (scored.score < MATCH_FLOOR) continue

        matchedSourceFieldIds.add(`${source.id}::${field.id}`)
        const category: CandidateMatch['category'] =
          scored.score >= AUTO_FILL_THRESHOLD ? 'high' : 'suggested'

        candidates.push({
          value: field.value,
          score: scored.score,
          category,
          reasons: scored.reasons,
          cappedReason: scored.cappedReason,
          provenance: {
            sourceId: source.id,
            fileName: source.fileName,
            sourceKind: source.kind,
            page: field.page,
            snippet: field.snippet,
            matchedLabel: field.label,
            confidence: Math.round(Math.min(scored.score, field.confidence) * 100) / 100,
            via: field.via,
          },
        })
      }
    }

    // Sort highest score first
    candidates.sort((a, b) => b.score - a.score)

    // Deduplicate identical normalized values keeping highest provenance score
    const uniqueByValue: CandidateMatch[] = []
    const seenVals = new Set<string>()
    for (const c of candidates) {
      const normVal = normalizeValue(c.value)
      if (seenVals.has(normVal)) continue
      seenVals.add(normVal)
      uniqueByValue.push(c)
    }

    if (uniqueByValue.length === 0) {
      return {
        ...q,
        autoCandidate: undefined,
        suggestions: [],
        conflict: undefined,
        status: 'blank',
      }
    }

    // Conflict detection: two or more distinct values across sources
    const distinctSources = new Set(uniqueByValue.map((c) => c.provenance.sourceId))
    const hasConflict =
      uniqueByValue.length >= 2 &&
      (distinctSources.size >= 2 || uniqueByValue[0].score - uniqueByValue[1].score < 0.15)

    if (hasConflict) {
      const conflictCandidates = uniqueByValue.map((c) => ({
        ...c,
        category: 'conflict' as const,
      }))
      const record: ConflictRecord = {
        questionId: q.id,
        fieldLabelEn: q.def.labelEn,
        fieldLabelHi: q.def.labelHi,
        candidates: conflictCandidates,
      }
      conflicts.push(record)
      return {
        ...q,
        autoCandidate: undefined,
        suggestions: conflictCandidates,
        conflict: record,
        status: 'confirm',
      }
    }

    const best = uniqueByValue[0]
    if (best.score >= AUTO_FILL_THRESHOLD) {
      return {
        ...q,
        autoCandidate: best,
        suggestions: uniqueByValue.slice(1),
        conflict: undefined,
        status: 'confirm',
      }
    }

    return {
      ...q,
      autoCandidate: undefined,
      suggestions: uniqueByValue,
      conflict: undefined,
      status: 'blank',
    }
  })

  const unmatchedSourceFields: Array<{
    sourceId: string
    fileName: string
    field: ExtractedSourceField
  }> = []

  for (const source of sources) {
    for (const field of source.fields) {
      if (!matchedSourceFieldIds.has(`${source.id}::${field.id}`)) {
        unmatchedSourceFields.push({
          sourceId: source.id,
          fileName: source.fileName,
          field,
        })
      }
    }
  }

  return {
    questions: updatedQuestions,
    conflicts,
    unmatchedSourceFields,
  }
}
