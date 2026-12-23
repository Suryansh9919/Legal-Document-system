import { describe, expect, it } from 'vitest'
import { detectBlanksAndPrinted } from '../../src/lib/blanks'
import type { Block } from '../../src/lib/types'

function makeBlock(partial: Partial<Block> & { text: string }): Block {
  return {
    id: partial.id ?? `b_${Math.random().toString(36).slice(2, 8)}`,
    page: partial.page ?? 1,
    sectionId: partial.sectionId ?? 'general',
    type: partial.type ?? 'paragraph',
    ref: partial.ref ?? 'p:0',
    ...partial,
  }
}

describe('detectBlanksAndPrinted', () => {
  it('TC-01: detects underscore run as a blank', () => {
    const { blanks } = detectBlanksAndPrinted([makeBlock({ text: 'Applicant Name: ______' })])
    expect(blanks).toHaveLength(1)
    expect(blanks[0].blankKind).toBe('rule')
    expect(blanks[0].rawLabel).toBe('Applicant Name')
  })

  it('TC-02: detects dotted leader as a blank', () => {
    const { blanks } = detectBlanksAndPrinted([makeBlock({ text: 'Residential Address: ...........' })])
    expect(blanks).toHaveLength(1)
    expect(blanks[0].blankKind).toBe('rule')
    expect(blanks[0].rawLabel).toBe('Residential Address')
  })

  it('TC-03: detects empty table cell with row label as a blank', () => {
    const { blanks } = detectBlanksAndPrinted([
      makeBlock({
        type: 'tableCell',
        label: 'Branch Code',
        text: '',
        table: {
          tableIndex: 0,
          rowIndex: 0,
          colIndex: 1,
          rowLabel: 'Branch Code',
          rowCount: 2,
          colCount: 2,
        },
      }),
    ])
    expect(blanks).toHaveLength(1)
    expect(blanks[0].blankKind).toBe('cell')
    expect(blanks[0].rawLabel).toBe('Branch Code')
  })

  it('TC-04: ignores ticked checkbox as a non-blank', () => {
    const { blanks } = detectBlanksAndPrinted([
      makeBlock({ type: 'checkbox', text: '[x] Verified copy attached' }),
    ])
    expect(blanks).toHaveLength(0)
  })

  it('TC-05: groups unticked Yes/No boxes into one choice blank', () => {
    const { blanks } = detectBlanksAndPrinted([
      makeBlock({ type: 'checkbox', text: 'Nomination registered? [ ] Yes  [ ] No' }),
    ])
    expect(blanks).toHaveLength(1)
    expect(blanks[0].blankKind).toBe('checkbox')
    expect(blanks[0].optionLabel).toContain('Yes')
    expect(blanks[0].optionLabel).toContain('No')
  })

  it('TC-06: detects colon label with empty value on next line as no-value blank', () => {
    const { blanks } = detectBlanksAndPrinted([
      makeBlock({ text: 'Account Number:' }),
      makeBlock({ text: '' }),
    ])
    expect(blanks).toHaveLength(1)
    expect(blanks[0].blankKind).toBe('no-value')
    expect(blanks[0].rawLabel).toBe('Account Number')
  })

  it('TC-07: ignores section heading ending in colon', () => {
    const { blanks } = detectBlanksAndPrinted([
      makeBlock({ text: 'Bank & Account Details:' }),
      makeBlock({ text: 'Section 2: Deceased Details:' }),
    ])
    expect(blanks).toHaveLength(0)
  })

  it('TC-08: handles two blanks in one sentence without merging their labels', () => {
    const { blanks } = detectBlanksAndPrinted([
      makeBlock({ text: 'Name ____ Address ____' }),
    ])
    expect(blanks).toHaveLength(2)
    expect(blanks[0].rawLabel).toBe('Name')
    expect(blanks[1].rawLabel).toBe('Address')
  })

  it('TC-10: classifies printed label:value as printed (not a blank)', () => {
    const { blanks, printed } = detectBlanksAndPrinted([
      makeBlock({ text: 'Bank Name: State Model Bank' }),
    ])
    expect(blanks).toHaveLength(0)
    expect(printed).toHaveLength(1)
    expect(printed[0].label).toBe('Bank Name')
    expect(printed[0].value).toBe('State Model Bank')
  })
})
