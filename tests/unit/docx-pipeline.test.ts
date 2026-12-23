import { unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { analyzeDocument, attachSources, getEffectiveAnswers } from '../../src/lib/analyze'
import { buildDocxBytes, buildReconstructedDocxFromAnalysis } from '../../src/lib/docx-builder'
import { parseDocxBytes } from '../../src/lib/docx-reader'
import { fillDocxBytes } from '../../src/lib/docx-writer'
import {
  buildSampleBankClaimDocx,
  createSampleSupportingSources,
} from '../../src/lib/samples'

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false
  for (let i = 0; i < a.byteLength; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

describe('DOCX end-to-end engine pipeline', () => {
  it('TC-21..TC-28 & TC-35: parses, analyzes, matches, fills in place, re-reads, and keeps unedited ZIP parts byte-identical', () => {
    const originalBytes = buildSampleBankClaimDocx()
    const parsed = parseDocxBytes('Sample_Bank_Claim_Form.docx', originalBytes)
    expect(parsed.pageCount).toBeGreaterThanOrEqual(3)
    expect(parsed.blocks.length).toBeGreaterThan(20)

    const base = analyzeDocument(parsed)
    expect(base.stats.printedValues).toBeGreaterThanOrEqual(5)
    expect(base.stats.emptyTableCells).toBeGreaterThanOrEqual(10)
    expect(base.stats.checkboxes).toBeGreaterThanOrEqual(2)
    expect(base.stats.repeatedMerged).toBeGreaterThanOrEqual(1)

    const sources = createSampleSupportingSources()
    const attached = attachSources(base, sources)
    expect(attached.stats.autoMatched).toBeGreaterThanOrEqual(2)

    const effective = getEffectiveAnswers(attached, {})
    const filled = fillDocxBytes(originalBytes, attached.questions, effective)
    expect(filled.filledCount).toBeGreaterThanOrEqual(2)

    // Verify unedited ZIP entries are byte-identical (TC-35)
    const beforeZip = unzipSync(originalBytes)
    const afterZip = unzipSync(filled.bytes)
    for (const [name, data] of Object.entries(beforeZip)) {
      if (name === 'word/document.xml') continue
      expect(afterZip[name]).toBeDefined()
      expect(bytesEqual(data, afterZip[name])).toBe(true)
    }

    // Re-parse the filled output to confirm it is valid and contains the written answer (TC-20 & TC-28)
    const reopened = parseDocxBytes('completed.docx', filled.bytes)
    const allText = reopened.blocks.map((b) => b.text).join('\n')
    expect(allText).toContain('14/03/2026')
    expect(allText).toContain('SBIN0000142')
    // Printed value must still be intact
    expect(allText).toContain('00001122334455')
  })

  it('TC-36: rejects malformed/truncated DOCX cleanly without crashing', () => {
    const truncated = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00])
    expect(() => parseDocxBytes('broken.docx', truncated)).toThrow()
  })

  it('TC-38: handles empty one-paragraph DOCX gracefully', () => {
    const emptyBytes = buildDocxBytes([{ kind: 'paragraph', text: 'Simple notice with no blanks.' }])
    const parsed = parseDocxBytes('notice.docx', emptyBytes)
    const analysis = analyzeDocument(parsed)
    expect(analysis.stats.totalQuestions).toBe(0)
  })

  it('TC-29: builds a valid reconstructed DOCX from analysis & answers', () => {
    const originalBytes = buildSampleBankClaimDocx()
    const base = analyzeDocument(parseDocxBytes('form.pdf', originalBytes))
    const attached = attachSources(base, createSampleSupportingSources())
    const reconstructedBytes = buildReconstructedDocxFromAnalysis(
      attached,
      getEffectiveAnswers(attached, {})
    )
    const reopened = parseDocxBytes('reconstructed.docx', reconstructedBytes)
    expect(reopened.blocks.map((b) => b.text).join('\n')).toContain('14/03/2026')
  })
})
