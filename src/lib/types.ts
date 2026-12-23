export type Language = 'en' | 'hi'

export type DocumentFormat = 'docx' | 'pdf' | 'image'

export type BlockType = 'heading' | 'paragraph' | 'tableCell' | 'header' | 'footer' | 'checkbox'

export type SectionId =
  | 'general'
  | 'deceased'
  | 'claimant'
  | 'bank'
  | 'death'
  | 'heirs'
  | 'address'
  | 'identity'
  | 'declaration'
  | 'other'

export type ControlKind =
  | 'text'
  | 'textarea'
  | 'date'
  | 'number'
  | 'phone'
  | 'email'
  | 'select'
  | 'checkbox'
  | 'ifsc'
  | 'aadhaar'
  | 'pan'
  | 'pincode'

export type BlankKind = 'rule' | 'cell' | 'checkbox' | 'colon' | 'no-value' | 'question'

export type ExtractionMethod = 'text' | 'ocr' | 'form-field'

export type MatchCategory = 'high' | 'suggested' | 'conflict' | 'unmatched'

export type SourceDocKind =
  | 'death_certificate'
  | 'aadhaar'
  | 'pan'
  | 'bank_passbook'
  | 'family_register'
  | 'address_proof'
  | 'other'

export interface Block {
  id: string
  page: number
  pageEstimated?: boolean
  sectionId: SectionId
  type: BlockType
  text: string
  /** Stable locator back into DOCX XML (e.g., p:3, t:0:r:2:c:1, h:0:p:0, f:0:p:0) */
  ref: string
  /** For table cells: label derived from header/left cell in same row */
  label?: string
  /** Table coordinates if this block sits inside a table */
  table?: {
    tableIndex: number
    rowIndex: number
    colIndex: number
    rowLabel?: string
    colHeader?: string
    rowCount: number
    colCount: number
  }
  checkbox?: {
    checked: boolean
    group?: string
    optionLabel?: string
    markerIndex?: number
  }
  /** Original XML text snippet before modifications */
  rawMarker?: string
}

export interface ParsedDoc {
  id: string
  fileName: string
  format: DocumentFormat
  mimeType: string
  sizeBytes: number
  pageCount: number
  pageCountEstimated: boolean
  hasTextLayer: boolean
  usedOcr: boolean
  ocrConfidence?: number
  blocks: Block[]
  /** Section headings detected in order */
  sections: Array<{
    id: SectionId
    title: string
    page: number
  }>
  /** Warnings emitted during parsing (e.g., estimated pages, low OCR confidence) */
  warnings: string[]
  /** Timestamp parsed */
  parsedAt: number
}

export interface FieldDef {
  key: string
  sectionId: SectionId
  labelEn: string
  labelHi: string
  control: ControlKind
  required?: boolean
  options?: Array<{ value: string; labelEn: string; labelHi: string }>
  placeholderEn?: string
  placeholderHi?: string
  helpEn?: string
  helpHi?: string
}

export interface Provenance {
  sourceId: string
  fileName: string
  sourceKind: SourceDocKind
  page: number
  snippet: string
  matchedLabel: string
  confidence: number
  via: ExtractionMethod
}

export interface CandidateMatch {
  value: string
  score: number
  category: MatchCategory
  provenance: Provenance
  reasons: string[]
  cappedReason?: 'generic-label' | 'ambiguous-label' | 'low-ocr-confidence'
}

export interface FieldLocation {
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
}

export interface PrintedValue {
  id: string
  fieldKey?: string
  label: string
  value: string
  page: number
  pageEstimated?: boolean
  sectionId: SectionId
  ref: string
  blockId: string
}

export interface ConflictRecord {
  questionId: string
  fieldLabelEn: string
  fieldLabelHi: string
  candidates: CandidateMatch[]
}

export interface Question {
  id: string
  fieldKey: string
  subject?: string
  def: FieldDef
  rawLabel: string
  sectionId: SectionId
  locations: FieldLocation[]
  status: 'blank' | 'confirm'
  /** Automatically applied candidate (only when category === 'high' and no conflict) */
  autoCandidate?: CandidateMatch
  /** Pending suggestions awaiting user review */
  suggestions: CandidateMatch[]
  /** Present when two or more supporting docs disagree on value */
  conflict?: ConflictRecord
  /** Order in the document */
  order: number
}

export interface ExtractedSourceField {
  id: string
  label: string
  normalizedLabel: string
  value: string
  fieldKey?: string
  page: number
  snippet: string
  confidence: number
  via: ExtractionMethod
  /** True if label alone matched a self-identifying value (Aadhaar, PAN, IFSC, etc.) */
  inferredByPattern?: boolean
}

export interface SourceDoc {
  id: string
  fileName: string
  format: DocumentFormat
  sizeBytes: number
  pageCount: number
  kind: SourceDocKind
  kindConfidence: number
  fields: ExtractedSourceField[]
  avgConfidence: number
  usedOcr: boolean
  addedAt: number
  warnings: string[]
}

export interface AnalysisStats {
  pages: number
  pageCountEstimated: boolean
  blocks: number
  sections: number
  fieldInstances: number
  printedValues: number
  blankPositions: number
  emptyTableCells: number
  checkboxes: number
  repeatedMerged: number
  totalQuestions: number
  autoMatched: number
  suggestedMatches: number
  conflicts: number
  remainingBlanks: number
}

export interface DocumentAnalysis {
  doc: ParsedDoc
  printedValues: PrintedValue[]
  questions: Question[]
  sources: SourceDoc[]
  unmatchedSourceFields: Array<{
    sourceId: string
    fileName: string
    field: ExtractedSourceField
  }>
  conflicts: ConflictRecord[]
  stats: AnalysisStats
  /** Keeps track of processing duration in ms */
  durationMs: number
}

export type AnswerOrigin = 'user' | 'auto' | 'accepted-suggestion' | 'resolved-conflict'

export interface AnswerEntry {
  value: string
  origin: AnswerOrigin
  updatedAt: number
  provenance?: Provenance
}

export type ProcessingStage =
  | 'reading'
  | 'extracting'
  | 'detecting'
  | 'identifying'
  | 'preparing'

export interface ProcessingProgress {
  stage: ProcessingStage
  percent: number
  detail: string
  pageCurrent?: number
  pageTotal?: number
}

export type AppView = 'landing' | 'workspace'
export type WorkspaceTab = 'upload' | 'review' | 'questionnaire' | 'preview' | 'settings'

export interface SessionRecord {
  id: string
  title: string
  fileName: string
  format: DocumentFormat
  createdAt: number
  updatedAt: number
  activeTab: WorkspaceTab
  language: Language
  /** Base analysis without any supporting docs applied (enables clean add/remove recompute) */
  baseAnalysis: DocumentAnalysis
  /** Attached supporting documents metadata & extracted fields */
  sources: SourceDoc[]
  /** User answers and accepted matches keyed by question.id */
  answers: Record<string, AnswerEntry>
  /** Rejected candidate keys `${questionId}::${sourceId}::${value}` */
  rejectedCandidates: string[]
  /** Marks whether primary file bytes are stored in IndexedDB */
  hasStoredBytes: boolean
}

export interface AppSettings {
  language: Language
  retentionDays: 0 | 7 | 30 | 90
  autoSave: boolean
  preferOcrHindiEnglish: boolean
}

export interface FileValidationResult {
  ok: boolean
  format?: DocumentFormat
  mimeType?: string
  errorCode?:
    | 'UNSUPPORTED_TYPE'
    | 'EMPTY_FILE'
    | 'FILE_TOO_LARGE'
    | 'MAGIC_BYTE_MISMATCH'
    | 'INVALID_FILENAME'
  message?: string
}

export interface FillReportEntry {
  questionId: string
  label: string
  value: string
  origin: AnswerOrigin
  locationsCount: number
  pages: number[]
  sourceFileName?: string
  confidence?: number
}
