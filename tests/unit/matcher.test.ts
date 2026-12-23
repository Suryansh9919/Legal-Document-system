import { describe, expect, it } from 'vitest'
import { attachSources, analyzeDocument } from '../../src/lib/analyze'
import { scrapeSourceFromText } from '../../src/lib/doc-scraper'
import { AUTO_FILL_THRESHOLD, MATCH_FLOOR, SAFETY_CAP, scoreCandidateMatch } from '../../src/lib/matcher'
import type { ParsedDoc } from '../../src/lib/types'
import { FIELD_BY_KEY } from '../../src/lib/vocabulary'

function buildMiniDoc(): ParsedDoc {
  return {
    id: 'doc_mini',
    fileName: 'mini.docx',
    format: 'docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    sizeBytes: 512,
    pageCount: 1,
    pageCountEstimated: false,
    hasTextLayer: true,
    usedOcr: false,
    blocks: [
      { id: 'b1', page: 1, sectionId: 'death', type: 'paragraph', text: 'Date of Death: ______', ref: 'p:0' },
      { id: 'b2', page: 1, sectionId: 'heirs', type: 'paragraph', text: "Father's Name: ______", ref: 'p:1' },
      { id: 'b3', page: 1, sectionId: 'death', type: 'paragraph', text: 'Death Certificate Number: ______', ref: 'p:2' },
      { id: 'b4', page: 1, sectionId: 'bank', type: 'paragraph', text: 'Bank Name: Already Printed Bank', ref: 'p:3' },
    ],
    sections: [{ id: 'death', title: 'Death', page: 1 }],
    warnings: [],
    parsedAt: Date.now(),
  }
}

describe('matching engine safety rules', () => {
  it('TC-12: high-confidence exact alias match resolves above AUTO_FILL_THRESHOLD', () => {
    const base = analyzeDocument(buildMiniDoc())
    const src = scrapeSourceFromText('cert.pdf', ['Date of Death: 14/03/2026'])
    const attached = attachSources(base, [src])
    const deathQ = attached.questions.find((q) => q.fieldKey === 'death.date')
    expect(deathQ?.autoCandidate?.value).toBe('14/03/2026')
    expect(deathQ!.autoCandidate!.score).toBeGreaterThanOrEqual(AUTO_FILL_THRESHOLD)
  })

  it('TC-13: generic label "Certificate Number" is capped at <= 0.60', () => {
    const base = analyzeDocument(buildMiniDoc())
    const certQ = base.questions.find((q) => q.fieldKey === 'death.certNumber')!
    const src = scrapeSourceFromText('cert.pdf', ['Certificate Number: UP-SAMPLE-001'])
    const scored = scoreCandidateMatch(certQ, src, src.fields[0])
    expect(scored.score).toBeGreaterThanOrEqual(MATCH_FLOOR)
    expect(scored.score).toBeLessThanOrEqual(SAFETY_CAP)
    expect(scored.cappedReason).toBe('generic-label')
  })

  it('TC-14: shared/ambiguous label "Father\'s Name" is capped below auto-fill', () => {
    const base = analyzeDocument(buildMiniDoc())
    const heirFatherQ = base.questions.find((q) => q.rawLabel.includes('Father'))!
    const src = scrapeSourceFromText('cert.pdf', ["Father's Name: Late Hari Prasad"])
    const scored = scoreCandidateMatch(heirFatherQ, src, src.fields[0])
    expect(scored.score).toBeLessThan(AUTO_FILL_THRESHOLD)
    expect(scored.cappedReason).toBe('ambiguous-label')
  })

  it('TC-15: shape mismatch refuses match with score 0', () => {
    const q = {
      id: 'q1',
      fieldKey: 'death.date',
      def: FIELD_BY_KEY.get('death.date')!,
      rawLabel: 'Date of Death',
      sectionId: 'death' as const,
      locations: [],
      status: 'blank' as const,
      suggestions: [],
      order: 0,
    }
    const src = scrapeSourceFromText('cert.pdf', ['Date of Death: Ramesh Verma'])
    const scored = scoreCandidateMatch(q, src, src.fields[0])
    expect(scored.score).toBe(0)
  })

  it('TC-16: detects conflict when two supporting documents disagree', () => {
    const base = analyzeDocument(buildMiniDoc())
    const src1 = scrapeSourceFromText('cert_1.pdf', ['Date of Death: 14/03/2026'])
    const src2 = scrapeSourceFromText('cert_2.pdf', ['Date of Death: 15/03/2026'])
    const attached = attachSources(base, [src1, src2])
    const deathQ = attached.questions.find((q) => q.fieldKey === 'death.date')!
    expect(deathQ.autoCandidate).toBeUndefined()
    expect(deathQ.conflict).toBeDefined()
    expect(deathQ.conflict!.candidates).toHaveLength(2)
    expect(attached.conflicts).toHaveLength(1)
  })

  it('TC-17 & TC-18: removing a source restores exact base counts; attaching twice is idempotent', () => {
    const base = analyzeDocument(buildMiniDoc())
    const src = scrapeSourceFromText('cert.pdf', ['Date of Death: 14/03/2026'])
    const once = attachSources(base, [src])
    const twice = attachSources(base, [src, src])
    expect(twice.stats.autoMatched).toBe(once.stats.autoMatched)
    expect(twice.stats.remainingBlanks).toBe(once.stats.remainingBlanks)

    const removed = attachSources(base, [])
    expect(removed.stats.autoMatched).toBe(0)
    expect(removed.stats.remainingBlanks).toBe(base.stats.totalQuestions)
  })
})
