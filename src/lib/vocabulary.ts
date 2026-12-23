import { normalizeLabel, tokenizeLabel } from './normalize'
import type { FieldDef, SectionId, SourceDocKind } from './types'

export const SECTION_META: Record<
  SectionId,
  { labelEn: string; labelHi: string; order: number; headingHints: string[] }
> = {
  general: {
    labelEn: 'General Details',
    labelHi: 'सामान्य विवरण',
    order: 0,
    headingHints: ['general', 'form', 'application', 'claim form', 'दावा प्रपत्र', 'सामान्य', 'आवेदन'],
  },
  bank: {
    labelEn: 'Bank & Account Details',
    labelHi: 'बैंक एवं खाता विवरण',
    order: 1,
    headingHints: ['bank', 'account', 'branch', 'deposit', 'बैंक', 'खाता', 'शाखा', 'जमा'],
  },
  deceased: {
    labelEn: 'Deceased Holder Details',
    labelHi: 'मृतक खाताधारक विवरण',
    order: 2,
    headingHints: ['deceased', 'late depositor', 'account holder', 'मृतक', 'दिवंगत', 'स्व.'],
  },
  death: {
    labelEn: 'Death Certificate Details',
    labelHi: 'मृत्यु प्रमाण पत्र विवरण',
    order: 3,
    headingHints: ['death', 'certificate', 'registration', 'मृत्यु', 'प्रमाण पत्र', 'पंजीकरण'],
  },
  claimant: {
    labelEn: 'Claimant / Applicant Details',
    labelHi: 'दावेदार / आवेदक विवरण',
    order: 4,
    headingHints: ['claimant', 'applicant', 'nominee', 'दावेदार', 'आवेदक', 'नामित'],
  },
  identity: {
    labelEn: 'Identity Documents',
    labelHi: 'पहचान दस्तावेज़',
    order: 5,
    headingHints: ['identity', 'aadhaar', 'pan', 'kyc', 'पहचान', 'आधार', 'पैन'],
  },
  address: {
    labelEn: 'Address & Contact',
    labelHi: 'पता एवं संपर्क',
    order: 6,
    headingHints: ['address', 'contact', 'residence', 'पता', 'निवास', 'संपर्क', 'डाक'],
  },
  heirs: {
    labelEn: 'Legal Heirs & Family',
    labelHi: 'विधिक उत्तराधिकारी एवं परिवार',
    order: 7,
    headingHints: ['heir', 'family', 'relative', 'legal heir', 'उत्तराधिकारी', 'वारिस', 'परिवार', 'परिजन'],
  },
  declaration: {
    labelEn: 'Declaration & Verification',
    labelHi: 'घोषणा एवं सत्यापन',
    order: 8,
    headingHints: ['declaration', 'verification', 'affidavit', 'surety', 'signature', 'घोषणा', 'सत्यापन', 'हस्ताक्षर', 'जमानत'],
  },
  other: {
    labelEn: 'Additional Fields',
    labelHi: 'अतिरिक्त विवरण',
    order: 9,
    headingHints: [],
  },
}

/**
 * Configurable field catalogue for Indian legal, banking, and UP administrative forms.
 * Replacing this table and FIELD_ALIASES adapts Purti to any other form domain.
 */
export const FIELD_CATALOGUE: FieldDef[] = [
  // Bank & Account
  {
    key: 'bank.name',
    sectionId: 'bank',
    labelEn: 'Bank Name',
    labelHi: 'बैंक का नाम',
    control: 'text',
    required: true,
  },
  {
    key: 'bank.branchName',
    sectionId: 'bank',
    labelEn: 'Branch Name',
    labelHi: 'शाखा का नाम',
    control: 'text',
    required: true,
  },
  {
    key: 'bank.branchCode',
    sectionId: 'bank',
    labelEn: 'Branch Code',
    labelHi: 'शाखा कोड',
    control: 'text',
  },
  {
    key: 'bank.ifsc',
    sectionId: 'bank',
    labelEn: 'IFSC Code',
    labelHi: 'आईएफएससी कोड',
    control: 'ifsc',
    placeholderEn: 'e.g. SBIN0001234',
    placeholderHi: 'जैसे SBIN0001234',
  },
  {
    key: 'bank.accountNumber',
    sectionId: 'bank',
    labelEn: 'Account Number',
    labelHi: 'खाता संख्या',
    control: 'text',
    required: true,
  },
  {
    key: 'bank.accountType',
    sectionId: 'bank',
    labelEn: 'Account Type',
    labelHi: 'खाते का प्रकार',
    control: 'select',
    options: [
      { value: 'Savings', labelEn: 'Savings Account', labelHi: 'बचत खाता' },
      { value: 'Current', labelEn: 'Current Account', labelHi: 'चालू खाता' },
      { value: 'Fixed Deposit', labelEn: 'Fixed Deposit (FD)', labelHi: 'सावधि जमा (FD)' },
      { value: 'Recurring Deposit', labelEn: 'Recurring Deposit (RD)', labelHi: 'आवर्ती जमा (RD)' },
      { value: 'Joint', labelEn: 'Joint Account', labelHi: 'संयुक्त खाता' },
    ],
  },
  {
    key: 'bank.claimAmount',
    sectionId: 'bank',
    labelEn: 'Claim Amount (INR)',
    labelHi: 'दावा राशि (रुपये)',
    control: 'number',
  },
  {
    key: 'bank.claimReference',
    sectionId: 'bank',
    labelEn: 'Claim Reference Number',
    labelHi: 'दावा संदर्भ संख्या',
    control: 'text',
  },

  // Deceased details
  {
    key: 'deceased.name',
    sectionId: 'deceased',
    labelEn: 'Deceased Account Holder Name',
    labelHi: 'मृतक खाताधारक का नाम',
    control: 'text',
    required: true,
  },
  {
    key: 'deceased.fatherName',
    sectionId: 'deceased',
    labelEn: "Deceased's Father / Husband Name",
    labelHi: 'मृतक के पिता / पति का नाम',
    control: 'text',
  },
  {
    key: 'deceased.dob',
    sectionId: 'deceased',
    labelEn: 'Deceased Date of Birth',
    labelHi: 'मृतक की जन्म तिथि',
    control: 'date',
  },
  {
    key: 'deceased.gender',
    sectionId: 'deceased',
    labelEn: 'Gender of Deceased',
    labelHi: 'मृतक का लिंग',
    control: 'select',
    options: [
      { value: 'Male', labelEn: 'Male', labelHi: 'पुरुष' },
      { value: 'Female', labelEn: 'Female', labelHi: 'महिला' },
      { value: 'Other', labelEn: 'Other', labelHi: 'अन्य' },
    ],
  },
  {
    key: 'deceased.aadhaar',
    sectionId: 'deceased',
    labelEn: 'Deceased Aadhaar Number',
    labelHi: 'मृतक का आधार नंबर',
    control: 'aadhaar',
    helpEn: 'Use masked format (XXXX XXXX 1234) if preferred for privacy.',
    helpHi: 'गोपनीयता के लिए आंशिक रूप (XXXX XXXX 1234) का उपयोग कर सकते हैं।',
  },
  {
    key: 'deceased.pan',
    sectionId: 'deceased',
    labelEn: 'Deceased PAN Number',
    labelHi: 'मृतक का पैन नंबर',
    control: 'pan',
  },
  {
    key: 'deceased.address',
    sectionId: 'deceased',
    labelEn: 'Permanent Address of Deceased',
    labelHi: 'मृतक का स्थायी पता',
    control: 'textarea',
  },

  // Death certificate details
  {
    key: 'death.date',
    sectionId: 'death',
    labelEn: 'Date of Death',
    labelHi: 'मृत्यु की तिथि',
    control: 'date',
    required: true,
  },
  {
    key: 'death.place',
    sectionId: 'death',
    labelEn: 'Place of Death',
    labelHi: 'मृत्यु का स्थान',
    control: 'text',
  },
  {
    key: 'death.certNumber',
    sectionId: 'death',
    labelEn: 'Death Certificate Number',
    labelHi: 'मृत्यु प्रमाण पत्र संख्या',
    control: 'text',
  },
  {
    key: 'death.regNumber',
    sectionId: 'death',
    labelEn: 'Death Registration Number',
    labelHi: 'मृत्यु पंजीकरण संख्या',
    control: 'text',
  },
  {
    key: 'death.issueDate',
    sectionId: 'death',
    labelEn: 'Certificate Issue Date',
    labelHi: 'प्रमाण पत्र जारी होने की तिथि',
    control: 'date',
  },
  {
    key: 'death.issuingAuthority',
    sectionId: 'death',
    labelEn: 'Issuing Authority / Registrar',
    labelHi: 'जारीकर्ता प्राधिकारी / रजिस्ट्रार',
    control: 'text',
  },

  // Claimant / Applicant
  {
    key: 'claimant.name',
    sectionId: 'claimant',
    labelEn: 'Claimant / Applicant Full Name',
    labelHi: 'दावेदार / आवेदक का पूरा नाम',
    control: 'text',
    required: true,
  },
  {
    key: 'claimant.fatherName',
    sectionId: 'claimant',
    labelEn: "Claimant's Father / Husband Name",
    labelHi: 'दावेदार के पिता / पति का नाम',
    control: 'text',
  },
  {
    key: 'claimant.relationship',
    sectionId: 'claimant',
    labelEn: 'Relationship with Deceased',
    labelHi: 'मृतक से संबंध',
    control: 'text',
    required: true,
  },
  {
    key: 'claimant.dob',
    sectionId: 'claimant',
    labelEn: 'Claimant Date of Birth',
    labelHi: 'दावेदार की जन्म तिथि',
    control: 'date',
  },
  {
    key: 'claimant.age',
    sectionId: 'claimant',
    labelEn: 'Age',
    labelHi: 'आयु',
    control: 'number',
  },
  {
    key: 'claimant.phone',
    sectionId: 'claimant',
    labelEn: 'Mobile / Phone Number',
    labelHi: 'मोबाइल / दूरभाष संख्या',
    control: 'phone',
    required: true,
  },
  {
    key: 'claimant.email',
    sectionId: 'claimant',
    labelEn: 'Email Address',
    labelHi: 'ईमेल पता',
    control: 'email',
  },
  {
    key: 'claimant.aadhaar',
    sectionId: 'identity',
    labelEn: 'Claimant Aadhaar Number',
    labelHi: 'दावेदार का आधार नंबर',
    control: 'aadhaar',
  },
  {
    key: 'claimant.pan',
    sectionId: 'identity',
    labelEn: 'Claimant PAN Number',
    labelHi: 'दावेदार का पैन नंबर',
    control: 'pan',
  },
  {
    key: 'claimant.address',
    sectionId: 'address',
    labelEn: 'Claimant Residential Address',
    labelHi: 'दावेदार का आवासीय पता',
    control: 'textarea',
    required: true,
  },

  // Common address fields
  {
    key: 'address.villageOrCity',
    sectionId: 'address',
    labelEn: 'Village / Town / City',
    labelHi: 'ग्राम / कस्बा / शहर',
    control: 'text',
  },
  {
    key: 'address.tehsil',
    sectionId: 'address',
    labelEn: 'Tehsil / Block',
    labelHi: 'तहसील / विकास खंड',
    control: 'text',
  },
  {
    key: 'address.district',
    sectionId: 'address',
    labelEn: 'District',
    labelHi: 'ज़िला',
    control: 'text',
  },
  {
    key: 'address.state',
    sectionId: 'address',
    labelEn: 'State',
    labelHi: 'राज्य',
    control: 'text',
  },
  {
    key: 'address.pincode',
    sectionId: 'address',
    labelEn: 'PIN Code',
    labelHi: 'पिन कोड',
    control: 'pincode',
  },

  // Legal Heirs
  {
    key: 'heir.name',
    sectionId: 'heirs',
    labelEn: 'Heir Full Name',
    labelHi: 'उत्तराधिकारी का पूरा नाम',
    control: 'text',
  },
  {
    key: 'heir.fatherName',
    sectionId: 'heirs',
    labelEn: "Heir's Father / Husband Name",
    labelHi: 'उत्तराधिकारी के पिता / पति का नाम',
    control: 'text',
  },
  {
    key: 'heir.relationship',
    sectionId: 'heirs',
    labelEn: 'Relationship to Deceased',
    labelHi: 'मृतक से संबंध',
    control: 'text',
  },
  {
    key: 'heir.age',
    sectionId: 'heirs',
    labelEn: 'Heir Age',
    labelHi: 'उत्तराधिकारी की आयु',
    control: 'number',
  },
  {
    key: 'heir.address',
    sectionId: 'heirs',
    labelEn: 'Heir Address',
    labelHi: 'उत्तराधिकारी का पता',
    control: 'textarea',
  },
  {
    key: 'family.registerNumber',
    sectionId: 'heirs',
    labelEn: 'Family Register Number',
    labelHi: 'परिवार रजिस्टर संख्या',
    control: 'text',
  },

  // Declaration
  {
    key: 'declaration.date',
    sectionId: 'declaration',
    labelEn: 'Declaration Date',
    labelHi: 'घोषणा की तिथि',
    control: 'date',
  },
  {
    key: 'declaration.place',
    sectionId: 'declaration',
    labelEn: 'Place',
    labelHi: 'स्थान',
    control: 'text',
  },
  {
    key: 'declaration.nominationExists',
    sectionId: 'declaration',
    labelEn: 'Whether nomination is registered',
    labelHi: 'क्या नामांकन पंजीकृत है',
    control: 'checkbox',
  },
  {
    key: 'declaration.willExists',
    sectionId: 'declaration',
    labelEn: 'Whether a Will was executed',
    labelHi: 'क्या वसीयत की गई थी',
    control: 'checkbox',
  },
]

export const FIELD_BY_KEY = new Map<string, FieldDef>(
  FIELD_CATALOGUE.map((def) => [def.key, def])
)

export interface AliasEntry {
  field: string
  names: string[]
}

/**
 * Alias table mapping Hindi, English, and bilingual legal labels to catalogue keys.
 * Deliberately includes shared labels (e.g., "Father's Name") across multiple fields
 * so the ambiguity detector automatically caps them below auto-fill confidence.
 */
export const FIELD_ALIASES: AliasEntry[] = [
  { field: 'bank.name', names: ['bank name', 'name of bank', 'name of the bank', 'बैंक का नाम', 'बैंक नाम'] },
  { field: 'bank.branchName', names: ['branch name', 'name of branch', 'branch', 'शाखा का नाम', 'शाखा'] },
  { field: 'bank.branchCode', names: ['branch code', 'sol id', 'शाखा कोड'] },
  { field: 'bank.ifsc', names: ['ifsc', 'ifsc code', 'ifs code', 'आईएफएससी', 'आईएफएससी कोड'] },
  {
    field: 'bank.accountNumber',
    names: ['account number', 'account no', 'a/c no', 'a/c number', 'ac no', 'खाता संख्या', 'खाता क्रमांक', 'खाता नं'],
  },
  { field: 'bank.accountType', names: ['account type', 'type of account', 'खाते का प्रकार', 'खाता प्रकार'] },
  { field: 'bank.claimAmount', names: ['claim amount', 'amount claimed', 'balance amount', 'दावा राशि', 'रकम', 'देय राशि'] },
  { field: 'bank.claimReference', names: ['claim number', 'claim no', 'claim reference', 'claim ref no', 'दावा संख्या', 'दावा संदर्भ संख्या'] },

  {
    field: 'deceased.name',
    names: [
      'deceased name',
      'name of deceased',
      'name of the deceased',
      'deceased account holder name',
      'name of deceased account holder',
      'name of deceased depositor',
      'name of late depositor',
      'मृतक का नाम',
      'मृतक खाताधारक का नाम',
      'दिवंगत का नाम',
    ],
  },
  {
    field: 'deceased.fatherName',
    names: [
      "deceased's father name",
      'father name of deceased',
      "father's name of deceased",
      'husband name of deceased',
      "father's name",
      'father name',
      'fathers name',
      'husband name',
      'पिता का नाम',
      'पति का नाम',
      'मृतक के पिता का नाम',
    ],
  },
  { field: 'deceased.dob', names: ['date of birth of deceased', 'deceased dob', 'मृतक की जन्म तिथि'] },
  { field: 'deceased.gender', names: ['gender', 'sex', 'लिंग', 'मृतक का लिंग'] },
  {
    field: 'deceased.aadhaar',
    names: ['deceased aadhaar', 'deceased aadhaar number', 'deceased aadhar', 'मृतक का आधार', 'मृतक का आधार नंबर'],
  },
  {
    field: 'deceased.pan',
    names: ['deceased pan', 'deceased pan number', 'मृतक का पैन', 'मृतक का पैन नंबर'],
  },
  {
    field: 'deceased.address',
    names: ['address of deceased', 'permanent address of deceased', 'मृतक का पता', 'मृतक का स्थायी पता'],
  },

  {
    field: 'death.date',
    names: ['date of death', 'death date', 'expired on', 'date of demise', 'मृत्यु की तिथि', 'मृत्यु तिथि', 'देहांत की तिथि'],
  },
  { field: 'death.place', names: ['place of death', 'death place', 'मृत्यु का स्थान', 'मृत्यु स्थान'] },
  {
    field: 'death.certNumber',
    names: [
      'death certificate number',
      'death certificate no',
      'certificate number',
      'certificate no',
      'cert no',
      'मृत्यु प्रमाण पत्र संख्या',
      'प्रमाण पत्र संख्या',
    ],
  },
  {
    field: 'death.regNumber',
    names: [
      'death registration number',
      'registration number',
      'registration no',
      'reg no',
      'मृत्यु पंजीकरण संख्या',
      'पंजीकरण संख्या',
    ],
  },
  {
    field: 'death.issueDate',
    names: ['date of issue', 'issue date', 'certificate issue date', 'जारी करने की तिथि', 'जारी होने की तिथि'],
  },
  {
    field: 'death.issuingAuthority',
    names: ['issuing authority', 'registrar', 'issued by', 'जारीकर्ता प्राधिकारी', 'रजिस्ट्रार'],
  },

  {
    field: 'claimant.name',
    names: [
      'claimant name',
      "claimant's name",
      'name of claimant',
      'applicant name',
      "applicant's name",
      'name of applicant',
      'full name of applicant',
      'full name of claimant',
      'दावेदार का नाम',
      'आवेदक का नाम',
      'आवेदक का पूरा नाम',
    ],
  },
  {
    field: 'claimant.fatherName',
    names: [
      "claimant's father name",
      "applicant's father name",
      "father's name",
      'father name',
      'fathers name',
      'पिता का नाम',
      'पति का नाम',
      'दावेदार के पिता का नाम',
      'आवेदक के पिता का नाम',
    ],
  },
  {
    field: 'claimant.relationship',
    names: ['relationship with deceased', 'relation with deceased', 'relationship', 'relation', 'मृतक से संबंध', 'संबंध'],
  },
  {
    field: 'claimant.dob',
    names: ['date of birth', 'dob', 'claimant dob', 'जन्म तिथि'],
  },
  { field: 'claimant.age', names: ['age', 'applicant age', 'claimant age', 'आयु', 'उम्र'] },
  {
    field: 'claimant.phone',
    names: ['mobile number', 'mobile no', 'phone number', 'phone no', 'contact number', 'mobile', 'मोबाइल नंबर', 'मोबाइल संख्या', 'दूरभाष'],
  },
  { field: 'claimant.email', names: ['email', 'email id', 'email address', 'ईमेल', 'ईमेल पता'] },
  {
    field: 'claimant.aadhaar',
    names: ['aadhaar number', 'aadhaar no', 'aadhar number', 'aadhar no', 'uid', 'आधार नंबर', 'आधार संख्या'],
  },
  {
    field: 'claimant.pan',
    names: ['pan number', 'pan no', 'permanent account number', 'pan', 'पैन नंबर', 'पैन संख्या', 'पैन'],
  },
  {
    field: 'claimant.address',
    names: [
      'claimant address',
      'residential address',
      'present address',
      'permanent address',
      'address',
      'full address',
      'आवासीय पता',
      'स्थायी पता',
      'वर्तमान पता',
      'पता',
    ],
  },

  { field: 'address.villageOrCity', names: ['village', 'town', 'city', 'village/city', 'ग्राम', 'शहर', 'कस्बा'] },
  { field: 'address.tehsil', names: ['tehsil', 'block', 'taluka', 'तहसील', 'ब्लॉक', 'विकास खंड'] },
  { field: 'address.district', names: ['district', 'dist', 'जिला', 'ज़िला'] },
  { field: 'address.state', names: ['state', 'राज्य', 'प्रदेश'] },
  { field: 'address.pincode', names: ['pin code', 'pincode', 'pin', 'postal code', 'पिन कोड', 'पिन'] },

  { field: 'heir.name', names: ['heir name', 'name of heir', 'legal heir name', 'उत्तराधिकारी का नाम', 'वारिस का नाम'] },
  {
    field: 'heir.fatherName',
    names: ["heir's father name", "father's name", 'father name', 'husband name', 'पिता का नाम', 'पति का नाम'],
  },
  { field: 'heir.relationship', names: ['relationship', 'relation', 'संबंध', 'रिश्ता'] },
  { field: 'heir.age', names: ['age', 'आयु', 'उम्र'] },
  { field: 'heir.address', names: ['heir address', 'address', 'उत्तराधिकारी का पता', 'पता'] },
  {
    field: 'family.registerNumber',
    names: ['family register number', 'parivar register no', 'family register no', 'परिवार रजिस्टर संख्या', 'परिवार संख्या'],
  },

  { field: 'declaration.date', names: ['declaration date', 'date', 'दिनांक', 'तिथि'] },
  { field: 'declaration.place', names: ['place', 'स्थान'] },
]

/** Labels that are too generic on their own to auto-fill safely */
const GENERIC_LABELS = new Set(
  [
    'name',
    'full name',
    'नाम',
    'पूरा नाम',
    'date',
    'तिथि',
    'दिनांक',
    'number',
    'no',
    'संख्या',
    'क्रमांक',
    'certificate number',
    'certificate no',
    'registration number',
    'registration no',
    'प्रमाण पत्र संख्या',
    'पंजीकरण संख्या',
    'code',
    'कोड',
    'address',
    'पता',
    'age',
    'आयु',
    'place',
    'स्थान',
  ].map(normalizeLabel)
)

/** Build inverted map: normalized alias -> set of field keys */
const ALIAS_OWNERS = new Map<string, Set<string>>()
for (const entry of FIELD_ALIASES) {
  for (const rawName of entry.names) {
    const norm = normalizeLabel(rawName)
    if (!norm) continue
    const set = ALIAS_OWNERS.get(norm) ?? new Set<string>()
    set.add(entry.field)
    ALIAS_OWNERS.set(norm, set)
  }
}

function getLabelCandidates(rawLabel: string): string[] {
  const full = normalizeLabel(rawLabel)
  const out = new Set<string>()
  if (full) out.add(full)
  if (rawLabel.includes('/')) {
    for (const part of rawLabel.split('/')) {
      const p = normalizeLabel(part)
      if (p.length >= 2) out.add(p)
    }
  }
  return [...out]
}

export function isGenericLabel(rawLabel: string): boolean {
  const candidates = getLabelCandidates(rawLabel)
  if (candidates.length === 0) return true
  return candidates.every((norm) => GENERIC_LABELS.has(norm) || norm.length < 3)
}

/** True when a printed label maps to more than one field key in the catalogue */
export function isAmbiguousLabel(rawLabel: string): boolean {
  for (const norm of getLabelCandidates(rawLabel)) {
    const owners = ALIAS_OWNERS.get(norm)
    if ((owners?.size ?? 0) > 1) return true
  }
  return false
}

/** Return all catalogue keys matching a label exactly by alias (including bilingual slash parts) */
export function lookupAliasOwners(rawLabel: string): string[] {
  const result = new Set<string>()
  for (const norm of getLabelCandidates(rawLabel)) {
    const owners = ALIAS_OWNERS.get(norm)
    if (owners) {
      for (const k of owners) result.add(k)
    }
  }
  return [...result]
}

/** Resolve the single best catalogue FieldDef for a label, preferring section context */
export function resolveFieldDef(
  rawLabel: string,
  sectionId: SectionId
): { def: FieldDef | undefined; ambiguous: boolean; exact: boolean } {
  const candidates = getLabelCandidates(rawLabel)
  if (candidates.length === 0) return { def: undefined, ambiguous: false, exact: false }

  const owners = new Set<string>()
  for (const norm of candidates) {
    const found = ALIAS_OWNERS.get(norm)
    if (found) {
      for (const k of found) owners.add(k)
    }
  }

  if (owners.size > 0) {
    if (owners.size === 1) {
      const onlyKey = [...owners][0]
      return { def: FIELD_BY_KEY.get(onlyKey), ambiguous: false, exact: true }
    }
    // Disambiguate using active section if possible
    for (const key of owners) {
      const candidate = FIELD_BY_KEY.get(key)
      if (candidate?.sectionId === sectionId) {
        return { def: candidate, ambiguous: true, exact: true }
      }
    }
    const firstKey = [...owners][0]
    return { def: FIELD_BY_KEY.get(firstKey), ambiguous: true, exact: true }
  }

  // Fallback substring/token lookup ONLY for strongly qualified aliases (>= 2 tokens)
  for (const cand of candidates) {
    const labelTokens = new Set(tokenizeLabel(cand))
    if (labelTokens.size >= 2) {
      let bestKey: string | undefined
      let bestScore = 0
      for (const entry of FIELD_ALIASES) {
        for (const aliasName of entry.names) {
          const aliasTokens = tokenizeLabel(aliasName)
          if (aliasTokens.length < 2) continue
          const overlap = aliasTokens.filter((t) => labelTokens.has(t)).length / aliasTokens.length
          if (overlap >= 0.85 && overlap > bestScore) {
            bestScore = overlap
            bestKey = entry.field
          }
        }
      }
      if (bestKey) {
        return { def: FIELD_BY_KEY.get(bestKey), ambiguous: false, exact: false }
      }
    }
  }

  return { def: undefined, ambiguous: false, exact: false }
}

/** Detect the section a heading belongs to */
export function detectSectionFromHeading(text: string): SectionId | undefined {
  const norm = normalizeLabel(text)
  if (!norm || norm.length > 100) return undefined
  for (const [sectionId, meta] of Object.entries(SECTION_META) as Array<
    [SectionId, (typeof SECTION_META)[SectionId]]
  >) {
    if (sectionId === 'other') continue
    for (const hint of meta.headingHints) {
      if (norm.includes(normalizeLabel(hint))) {
        return sectionId
      }
    }
  }
  return undefined
}

/** Guess supporting document type from text cues */
export function classifySourceDocument(text: string, fileName = ''): {
  kind: SourceDocKind
  confidence: number
} {
  const hay = `${fileName} ${text}`.normalize('NFC').toLowerCase()
  const rules: Array<{ kind: SourceDocKind; keywords: string[]; weight: number }> = [
    {
      kind: 'death_certificate',
      keywords: ['death certificate', 'date of death', 'place of death', 'मृत्यु प्रमाण पत्र', 'मृत्यु की तिथि', 'registrar'],
      weight: 0.34,
    },
    {
      kind: 'aadhaar',
      keywords: ['aadhaar', 'uidai', 'unique identification', 'आधार', 'मेरा आधार'],
      weight: 0.36,
    },
    {
      kind: 'pan',
      keywords: ['income tax department', 'permanent account number', 'pan card', 'आयकर विभाग', 'स्थायी खाता संख्या'],
      weight: 0.36,
    },
    {
      kind: 'bank_passbook',
      keywords: ['passbook', 'ifsc', 'account statement', 'bank branch', 'पासबुक', 'खाता संख्या', 'शाखा'],
      weight: 0.3,
    },
    {
      kind: 'family_register',
      keywords: ['family register', 'parivar register', 'kutumb', 'परिवार रजिस्टर', 'कुटुम्ब', 'sdm'],
      weight: 0.35,
    },
    {
      kind: 'address_proof',
      keywords: ['domicile', 'utility bill', 'electricity bill', 'voter', 'niwas', 'निवास प्रमाण', 'बिजली बिल'],
      weight: 0.3,
    },
  ]

  let bestKind: SourceDocKind = 'other'
  let bestScore = 0
  for (const rule of rules) {
    let score = 0
    for (const kw of rule.keywords) {
      if (hay.includes(kw)) score += rule.weight
    }
    if (score > bestScore) {
      bestScore = score
      bestKind = rule.kind
    }
  }

  return {
    kind: bestScore >= 0.3 ? bestKind : 'other',
    confidence: Math.min(0.98, Math.max(0.35, bestScore)),
  }
}

export function getSourceKindLabel(kind: SourceDocKind, lang: 'en' | 'hi'): string {
  const labels: Record<SourceDocKind, { en: string; hi: string }> = {
    death_certificate: { en: 'Death Certificate', hi: 'मृत्यु प्रमाण पत्र' },
    aadhaar: { en: 'Aadhaar Record', hi: 'आधार रिकॉर्ड' },
    pan: { en: 'PAN Record', hi: 'पैन रिकॉर्ड' },
    bank_passbook: { en: 'Bank Passbook', hi: 'बैंक पासबुक' },
    family_register: { en: 'Family Register', hi: 'परिवार रजिस्टर' },
    address_proof: { en: 'Address Proof', hi: 'पता प्रमाण' },
    other: { en: 'Supporting Document', hi: 'सहायक दस्तावेज़' },
  }
  return labels[kind][lang]
}
