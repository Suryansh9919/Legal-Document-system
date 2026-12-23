import { describe, expect, it } from 'vitest'
import { scrapeSourceFromText } from '../../src/lib/doc-scraper'

describe('supporting document scraper', () => {
  it('extracts fields using colon, leader, wide gap, and next-line layouts', () => {
    const src = scrapeSourceFromText('sample_source.pdf', [
      'Date of Death: 14/03/2026',
      'Branch Name ...... Civil Lines',
      'District     Prayagraj',
      'Place of Death:',
      'District Hospital',
    ])
    const map = new Map(src.fields.map((f) => [f.normalizedLabel, f.value]))
    expect(map.get('date of death')).toBe('14/03/2026')
    expect(map.get('branch name')).toBe('Civil Lines')
    expect(map.get('district')).toBe('Prayagraj')
    expect(map.get('place of death')).toBe('District Hospital')
  })

  it('detects self-identifying synthetic PAN, IFSC, and Aadhaar patterns', () => {
    const src = scrapeSourceFromText('identity_sample.pdf', [
      'Permanent Account Number Card',
      'ABCDE1234F',
      'SBIN0000142',
      'XXXX 1234 5678',
    ])
    const values = src.fields.map((f) => f.value)
    expect(values).toContain('ABCDE1234F')
    expect(values).toContain('SBIN0000142')
    expect(values).toContain('XXXX 1234 5678')
  })

  it('classifies supporting document types accurately', () => {
    const deathCert = scrapeSourceFromText('dc.pdf', [
      'Death Certificate',
      'Date of Death: 14/03/2026',
      'Registrar of Births and Deaths',
    ])
    expect(deathCert.kind).toBe('death_certificate')

    const passbook = scrapeSourceFromText('pb.pdf', [
      'Bank Passbook',
      'IFSC Code: SBIN0000142',
      'Account Statement',
    ])
    expect(passbook.kind).toBe('bank_passbook')
  })
})
