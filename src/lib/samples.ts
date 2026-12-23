import { buildDocxBytes, type DocxSpecElement } from './docx-builder'
import { scrapeSourceFromText } from './doc-scraper'
import type { SourceDoc } from './types'

/**
 * ALL sample records use strictly SYNTHETIC fictional data.
 * No real Aadhaar numbers, PAN numbers, bank accounts, or real persons are used anywhere.
 */
export interface SampleFormFixture {
  id: string
  titleEn: string
  titleHi: string
  fileName: string
  descriptionEn: string
  descriptionHi: string
  pageCountHint: number
  buildBytes: () => Uint8Array
}

export function buildSampleBankClaimDocx(): Uint8Array {
  const elements: DocxSpecElement[] = [
    {
      kind: 'heading',
      text: 'DECEASED DEPOSITOR CLAIM FORM / मृतक जमाकर्ता दावा प्रपत्र',
      level: 1,
    },
    {
      kind: 'paragraph',
      text: 'Sample form for demonstration purposes — all pre-printed values are synthetic.',
      italic: true,
    },

    // Section 1: Bank & Account
    { kind: 'heading', text: 'Section 1: Bank & Account Details / बैंक एवं खाता विवरण', level: 2 },
    {
      kind: 'table',
      rows: [
        ['Bank Name / बैंक का नाम', 'State Model Bank (Sample)'],
        ['Branch Name / शाखा का नाम', 'Civil Lines'],
        ['Branch Code / शाखा कोड', ''],
        ['IFSC Code / आईएफएससी कोड', ''],
        ['Account Number / खाता संख्या', '00001122334455'],
        ['Account Type / खाते का प्रकार', 'Savings'],
        ['Claim Reference Number / दावा संदर्भ संख्या', 'CLM-2026-0041'],
        ['Claim Amount / दावा राशि', ''],
      ],
    },
    { kind: 'paragraph', text: 'District: Prayagraj' },
    { kind: 'paragraph', text: 'State: Uttar Pradesh' },

    // Section 2: Deceased Holder
    {
      kind: 'heading',
      text: 'Section 2: Deceased Account Holder Details / मृतक खाताधारक विवरण',
      level: 2,
      pageBreakBefore: true,
    },
    {
      kind: 'table',
      rows: [
        ['Deceased Account Holder Name / मृतक खाताधारक का नाम', ''],
        ["Father's Name / पिता का नाम", ''],
        ['Date of Birth of Deceased / मृतक की जन्म तिथि', ''],
        ['Gender / लिंग', 'Male'],
        ['Deceased Aadhaar Number / मृतक का आधार नंबर', ''],
        ['Deceased PAN Number / मृतक का पैन नंबर', ''],
        ['Permanent Address of Deceased / मृतक का स्थायी पता', ''],
      ],
    },
    { kind: 'paragraph', text: 'Deceased Name: ________________________' },

    // Section 3: Death Certificate
    { kind: 'heading', text: 'Section 3: Death Certificate Details / मृत्यु प्रमाण पत्र विवरण', level: 2 },
    {
      kind: 'table',
      rows: [
        ['Date of Death / मृत्यु की तिथि', ''],
        ['Place of Death / मृत्यु का स्थान', ''],
        ['Death Certificate Number / मृत्यु प्रमाण पत्र संख्या', ''],
        ['Death Registration Number / मृत्यु पंजीकरण संख्या', ''],
        ['Certificate Issue Date / प्रमाण पत्र जारी होने की तिथि', ''],
        ['Issuing Authority / जारीकर्ता प्राधिकारी', ''],
      ],
    },

    // Section 4: Claimant Details
    {
      kind: 'heading',
      text: 'Section 4: Claimant / Applicant Details / दावेदार / आवेदक विवरण',
      level: 2,
      pageBreakBefore: true,
    },
    {
      kind: 'table',
      rows: [
        ['Claimant Name / दावेदार का नाम', ''],
        ["Claimant's Father Name / दावेदार के पिता का नाम", ''],
        ['Relationship with Deceased / मृतक से संबंध', ''],
        ['Date of Birth / जन्म तिथि', ''],
        ['Age / आयु', ''],
        ['Mobile Number / मोबाइल नंबर', ''],
        ['Email Address / ईमेल पता', ''],
      ],
    },
    { kind: 'paragraph', text: 'Applicant Name: ________________________' },

    // Section 5: Identity & Address
    { kind: 'heading', text: 'Section 5: Identity Documents / पहचान दस्तावेज़', level: 2 },
    {
      kind: 'table',
      rows: [
        ['Aadhaar Number / आधार नंबर', ''],
        ['PAN Number / पैन नंबर', ''],
      ],
    },
    { kind: 'heading', text: 'Section 6: Address & Contact / पता एवं संपर्क', level: 2 },
    {
      kind: 'table',
      rows: [
        ['Residential Address / आवासीय पता', ''],
        ['Village / Town / City / ग्राम / शहर', ''],
        ['Tehsil / तहसील', ''],
        ['District / जिला', 'Prayagraj'],
        ['State / राज्य', 'Uttar Pradesh'],
        ['PIN Code / पिन कोड', ''],
      ],
    },

    // Section 7: Legal Heirs Table (repeatable rows!)
    {
      kind: 'heading',
      text: 'Section 7: Legal Heirs & Family / विधिक उत्तराधिकारी एवं परिवार',
      level: 2,
      pageBreakBefore: true,
    },
    { kind: 'paragraph', text: 'Family Register Number: ________________________' },
    {
      kind: 'table',
      headerRow: true,
      rows: [
        ['Heir Name', "Father's Name", 'Relationship', 'Age', 'Address'],
        ['', '', '', '', ''],
        ['', '', '', '', ''],
      ],
    },

    // Section 8: Declaration & Checkboxes
    { kind: 'heading', text: 'Section 8: Declaration & Verification / घोषणा एवं सत्यापन', level: 2 },
    { kind: 'paragraph', text: 'Whether nomination is registered? ☐ Yes  ☐ No' },
    { kind: 'paragraph', text: 'Whether a Will was executed? ☐ Yes  ☐ No' },
    { kind: 'paragraph', text: '☐ I confirm that the facts stated above are accurate to the best of my knowledge.' },
    { kind: 'paragraph', text: '☐ All photocopies of supporting certificates are self-attested.' },
    { kind: 'paragraph', text: 'Claimant Name: ________________________' },
    { kind: 'paragraph', text: 'Account Number: ________________________' },
    { kind: 'paragraph', text: 'Declaration Date: ________________________' },
    { kind: 'paragraph', text: 'Place: ________________________' },
  ]

  return buildDocxBytes(elements, {
    headerText: 'State Model Bank — Deceased Depositor Claim Form (Synthetic Sample)',
    footerText: 'Purti Sample Document • Do not submit for actual legal use',
  })
}

export function buildSampleSimpleApplicationDocx(): Uint8Array {
  const elements: DocxSpecElement[] = [
    { kind: 'heading', text: 'DOMICILE / ADDRESS CORRECTION APPLICATION', level: 1 },
    { kind: 'heading', text: 'Section 1: Applicant Details / आवेदक विवरण', level: 2 },
    {
      kind: 'table',
      rows: [
        ['Applicant Name / आवेदक का नाम', ''],
        ["Father's Name / पिता का नाम", ''],
        ['Date of Birth / जन्म तिथि', ''],
        ['Mobile Number / मोबाइल नंबर', ''],
        ['Email Address / ईमेल पता', ''],
      ],
    },
    { kind: 'heading', text: 'Section 2: Address & Contact / पता एवं संपर्क', level: 2 },
    {
      kind: 'table',
      rows: [
        ['Residential Address / आवासीय पता', ''],
        ['Tehsil / तहसील', 'Sadar'],
        ['District / जिला', 'Lucknow'],
        ['State / राज्य', 'Uttar Pradesh'],
        ['PIN Code / पिन कोड', ''],
      ],
    },
    { kind: 'heading', text: 'Section 3: Declaration / घोषणा', level: 2 },
    { kind: 'paragraph', text: '☐ I verify that the requested address details match my attached proof.' },
    { kind: 'paragraph', text: 'Declaration Date: ___________________' },
    { kind: 'paragraph', text: 'Place: ___________________' },
  ]

  return buildDocxBytes(elements, {
    headerText: 'Address Correction Request (Synthetic Sample)',
    footerText: 'Purti Local Sample Fixture',
  })
}

export const SAMPLE_FORMS: SampleFormFixture[] = [
  {
    id: 'bank-claim',
    titleEn: 'Bank Deceased Claim Form',
    titleHi: 'बैंक मृतक खाता दावा प्रपत्र',
    fileName: 'Sample_Bank_Claim_Form.docx',
    descriptionEn: '4-page bilingual DOCX with pre-printed bank info, tables, repeated fields, heir rows, and checkboxes.',
    descriptionHi: '4-पृष्ठीय द्विभाषी DOCX प्रपत्र: पहले से छपे बैंक विवरण, तालिकाएँ, दोहराए गए फ़ील्ड, उत्तराधिकारी पंक्तियाँ और चेकबॉक्स।',
    pageCountHint: 4,
    buildBytes: buildSampleBankClaimDocx,
  },
  {
    id: 'address-correction',
    titleEn: 'Address Correction Application',
    titleHi: 'पता सुधार आवेदन पत्र',
    fileName: 'Sample_Address_Correction.docx',
    descriptionEn: 'Compact 1-page administrative form ideal for testing quick completion and DOCX export.',
    descriptionHi: 'त्वरित परीक्षण और DOCX निर्यात के लिए संक्षिप्त 1-पृष्ठीय प्रशासनिक आवेदन प्रपत्र।',
    pageCountHint: 1,
    buildBytes: buildSampleSimpleApplicationDocx,
  },
]

export function createSampleSupportingSources(): SourceDoc[] {
  const deathCert = scrapeSourceFromText(
    'Synthetic_Death_Certificate.pdf',
    [
      'GOVERNMENT OF UTTAR PRADESH — DEATH CERTIFICATE (SYNTHETIC SAMPLE)',
      'Name of Deceased: Late Rajeshwari Prasad Verma',
      "Father's Name: Late Harishchandra Verma",
      'Date of Death: 14/03/2026',
      'Place of Death: District Hospital, Prayagraj',
      'Certificate Number: UP-SAMPLE-2026-0098',
      'Registration Number: REG-SAMPLE-4412',
      'Date of Issue: 22/03/2026',
      'Issuing Authority: Sub-Registrar (Births & Deaths), Prayagraj',
    ],
    'pdf',
    false
  )

  const passbook = scrapeSourceFromText(
    'Synthetic_Bank_Passbook.pdf',
    [
      'STATE MODEL BANK — PASSBOOK SUMMARY (SYNTHETIC SAMPLE)',
      'Bank Name: State Model Bank (Sample)',
      'Branch Name: Civil Lines',
      'Branch Code: 00142',
      'IFSC Code: SBIN0000142',
      'Claim Amount: 145000',
      'Applicant Name: Meera Verma',
      'Mobile Number: 9876501234',
    ],
    'pdf',
    false
  )

  const familyRegister = scrapeSourceFromText(
    'Synthetic_Family_Register.pdf',
    [
      'PARIVAR REGISTER EXTRACT — FAMILY REGISTER (SYNTHETIC SAMPLE)',
      'Family Register Number: PR-UP-2026-118',
      "Claimant's Name: Meera Verma",
      'Relationship with Deceased: Daughter',
      'Residential Address: 24, Ashok Nagar, Civil Lines, Prayagraj',
      'Village / Town / City: Prayagraj',
      'Tehsil: Sadar',
      'PIN Code: 211001',
    ],
    'pdf',
    false
  )

  return [deathCert, passbook, familyRegister]
}

export function createSampleConflictSource(): SourceDoc {
  return scrapeSourceFromText(
    'Synthetic_Old_Address_Proof.pdf',
    [
      'ELECTRICITY BILL — ADDRESS PROOF (SYNTHETIC SAMPLE)',
      'Applicant Name: Meera K. Verma',
      'Date of Death: 15/03/2026',
      'PIN Code: 211002',
    ],
    'pdf',
    false
  )
}
