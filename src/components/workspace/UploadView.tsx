import { useRef, useState, type DragEvent } from 'react'
import {
  AlertCircle,
  ArrowRight,
  FilePlus2,
  FileText,
  Lock,
  Paperclip,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { SAMPLE_FORMS, type SampleFormFixture } from '../../lib/samples'
import { validateFileMetadata } from '../../lib/security'
import type { SourceDoc } from '../../lib/types'
import { cn, formatBytes, formatPercent } from '../../lib/utils'
import { getSourceKindLabel } from '../../lib/vocabulary'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

interface UploadViewProps {
  currentFileName?: string
  currentFileSize?: number
  currentFileFormat?: string
  sources: SourceDoc[]
  errorMessage: string | null
  onClearError: () => void
  onSelectPrimaryFile: (file: File) => void
  onLoadSampleForm: (sample: SampleFormFixture) => void
  onAddSupportingFiles: (files: File[]) => void
  onLoadSampleSources: () => void
  onLoadConflictSource: () => void
  onRemoveSource: (sourceId: string) => void
  onGoToReview: () => void
  isAddingSupporting?: boolean
}

export function UploadView({
  currentFileName,
  currentFileSize,
  currentFileFormat,
  sources,
  errorMessage,
  onClearError,
  onSelectPrimaryFile,
  onLoadSampleForm,
  onAddSupportingFiles,
  onLoadSampleSources,
  onLoadConflictSource,
  onRemoveSource,
  onGoToReview,
  isAddingSupporting = false,
}: UploadViewProps) {
  const { lang, t } = useI18n()
  const primaryInputRef = useRef<HTMLInputElement>(null)
  const supportingInputRef = useRef<HTMLInputElement>(null)
  const [draggingPrimary, setDraggingPrimary] = useState(false)
  const [draggingSupport, setDraggingSupport] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  const displayError = errorMessage || localError

  const handlePrimaryFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return
    const file = files[0]
    const check = validateFileMetadata(file)
    if (!check.ok) {
      setLocalError(check.message || t('upload.validationError'))
      return
    }
    setLocalError(null)
    onClearError()
    onSelectPrimaryFile(file)
  }

  const handleSupportingFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return
    const valid: File[] = []
    const rejected: string[] = []
    for (const file of Array.from(files)) {
      const check = validateFileMetadata(file)
      if (check.ok) valid.push(file)
      else rejected.push(`${file.name}: ${check.message}`)
    }
    if (rejected.length > 0) {
      setLocalError(rejected.join(' '))
    } else {
      setLocalError(null)
      onClearError()
    }
    if (valid.length > 0) {
      onAddSupportingFiles(valid)
    }
  }

  const onDropPrimary = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDraggingPrimary(false)
    handlePrimaryFiles(e.dataTransfer.files)
  }

  const onDropSupport = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDraggingSupport(false)
    handleSupportingFiles(e.dataTransfer.files)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{t('upload.title')}</h1>
          <p className="text-sm text-ink-secondary mt-1 max-w-2xl">{t('upload.subtitle')}</p>
        </div>
        {currentFileName && (
          <Button onClick={onGoToReview}>
            {t('upload.analyzeBtn')}
            <ArrowRight className="w-4 h-4" />
          </Button>
        )}
      </div>

      {displayError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3.5 rounded-lg border border-danger-border bg-danger-bg text-danger text-sm"
        >
          <AlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <strong className="font-semibold block">{t('upload.validationError')}</strong>
            <span className="text-xs leading-relaxed block mt-0.5">{displayError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setLocalError(null)
              onClearError()
            }}
            className="text-xs font-medium underline shrink-0"
          >
            {t('common.close')}
          </button>
        </div>
      )}

      {/* Primary Form Upload */}
      <Card className="p-5 md:p-6">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-ink">{t('upload.primaryLabel')}</h2>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-verified">
            <Lock className="w-3 h-3" />
            {t('upload.privacyNote')}
          </span>
        </div>

        <input
          ref={primaryInputRef}
          type="file"
          accept=".docx,.pdf,.png,.jpg,.jpeg,.webp"
          className="hidden"
          onChange={(e) => {
            handlePrimaryFiles(e.target.files)
            e.target.value = ''
          }}
        />

        {currentFileName ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-border rounded-lg p-4 bg-canvas/70">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-md bg-accent-subtle border border-accent-border text-accent flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-ink truncate">{currentFileName}</div>
                <div className="text-xs text-ink-muted mt-0.5 flex items-center gap-2">
                  <span className="uppercase">{currentFileFormat}</span>
                  {currentFileSize !== undefined && <span>• {formatBytes(currentFileSize)}</span>}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => primaryInputRef.current?.click()}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {t('common.replace')}
              </Button>
              <Button size="sm" onClick={onGoToReview}>
                {t('upload.analyzeBtn')}
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        ) : (
          <div
            role="button"
            tabIndex={0}
            onClick={() => primaryInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                primaryInputRef.current?.click()
              }
            }}
            onDragOver={(e) => {
              e.preventDefault()
              setDraggingPrimary(true)
            }}
            onDragLeave={() => setDraggingPrimary(false)}
            onDrop={onDropPrimary}
            className={cn(
              'border-2 border-dashed rounded-lg p-8 md:p-10 text-center transition-colors',
              draggingPrimary
                ? 'border-accent bg-accent-subtle/60'
                : 'border-border-strong bg-canvas/60 hover:bg-surface-subtle hover:border-accent/60'
            )}
          >
            <div className="w-11 h-11 rounded-md bg-surface border border-border text-accent flex items-center justify-center mx-auto mb-3 shadow-xs">
              <Upload className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-ink">{t('upload.dropTitle')}</p>
            <p className="text-xs text-ink-muted mt-1">{t('upload.dropHint')}</p>
            <div className="flex items-center justify-center gap-2 mt-4">
              <Badge tone="neutral">DOCX</Badge>
              <Badge tone="neutral">PDF</Badge>
              <Badge tone="neutral">PNG / JPG / WebP</Badge>
            </div>
          </div>
        )}

        {/* Built-in Synthetic Sample Forms */}
        <div className="mt-6 pt-5 border-t border-border">
          <div className="mb-3">
            <h3 className="text-xs font-semibold text-ink uppercase tracking-wide">
              {t('upload.samplesTitle')}
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">{t('upload.samplesSubtitle')}</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {SAMPLE_FORMS.map((sample) => (
              <div
                key={sample.id}
                className="border border-border rounded-lg p-4 bg-canvas/50 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-sm font-semibold text-ink">
                      {lang === 'hi' ? sample.titleHi : sample.titleEn}
                    </span>
                    <Badge tone="neutral">
                      {sample.pageCountHint}{' '}
                      {lang === 'hi'
                        ? t('common.page')
                        : sample.pageCountHint === 1
                          ? 'page'
                          : 'pages'}
                    </Badge>
                  </div>
                  <p className="text-xs text-ink-secondary leading-relaxed">
                    {lang === 'hi' ? sample.descriptionHi : sample.descriptionEn}
                  </p>
                </div>
                <div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onLoadSampleForm(sample)}
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    {t('upload.loadSample')}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* Supporting Documents Panel */}
      <Card className="p-5 md:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Paperclip className="w-4 h-4 text-ink-muted" />
              {t('upload.supportingTitle')}
              {sources.length > 0 && (
                <Badge tone="accent">
                  {sources.length} {t('upload.attachedCount')}
                </Badge>
              )}
            </h2>
            <p className="text-xs text-ink-secondary mt-1 max-w-2xl">
              {t('upload.supportingSubtitle')}
            </p>
          </div>

          <input
            ref={supportingInputRef}
            type="file"
            multiple
            accept=".docx,.pdf,.png,.jpg,.jpeg,.webp"
            className="hidden"
            onChange={(e) => {
              handleSupportingFiles(e.target.files)
              e.target.value = ''
            }}
          />

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant="outline"
              disabled={isAddingSupporting}
              onClick={() => supportingInputRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5" />
              {t('upload.supportingDrop')}
            </Button>
          </div>
        </div>

        {/* Supporting drag target when empty */}
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDraggingSupport(true)
          }}
          onDragLeave={() => setDraggingSupport(false)}
          onDrop={onDropSupport}
          className={cn(
            'rounded-lg border border-dashed p-4 transition-colors',
            draggingSupport ? 'border-accent bg-accent-subtle/50' : 'border-border bg-canvas/40'
          )}
        >
          {sources.length === 0 ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-ink-muted">
                {lang === 'hi'
                  ? 'सहायक प्रमाण पत्र यहाँ छोड़ें (PDF, DOCX, PNG, JPG) या नमूना रिकॉर्ड आज़माएँ।'
                  : 'Drop supporting certificates here (PDF, DOCX, PNG, JPG) or attach synthetic sample records to see matching in action.'}
              </p>
              <Button size="sm" variant="secondary" onClick={onLoadSampleSources}>
                {t('upload.loadSampleSources')}
              </Button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {sources.map((src) => (
                <div
                  key={src.id}
                  className="bg-surface border border-border rounded-md px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-ink truncate">{src.fileName}</span>
                      <Badge tone="neutral">{getSourceKindLabel(src.kind, lang)}</Badge>
                      {src.usedOcr && <Badge tone="review">OCR</Badge>}
                    </div>
                    <div className="text-xs text-ink-muted mt-0.5 flex flex-wrap items-center gap-2">
                      <span>
                        {src.fields.length} {t('upload.valuesExtracted')}
                      </span>
                      <span>•</span>
                      <span>
                        {formatPercent(src.avgConfidence)} {t('upload.avgConf')}
                      </span>
                      <span>•</span>
                      <span>
                        {src.pageCount} {t('common.page')}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveSource(src.id)}
                    aria-label={`${t('common.remove')} ${src.fileName}`}
                    className="p-1.5 rounded text-ink-muted hover:text-danger hover:bg-danger-bg transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/80">
                <Button size="sm" variant="secondary" onClick={onLoadSampleSources}>
                  {t('upload.loadSampleSources')}
                </Button>
                <Button size="sm" variant="ghost" onClick={onLoadConflictSource}>
                  {t('upload.loadConflictSource')}
                </Button>
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  )
}
