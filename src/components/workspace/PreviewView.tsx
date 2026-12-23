import { useMemo, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCode2,
  FileText,
  Lock,
  ShieldCheck,
} from 'lucide-react'
import { buildReconstructedDocxFromAnalysis } from '../../lib/docx-builder'
import { fillDocxBytes } from '../../lib/docx-writer'
import { useI18n } from '../../lib/i18n'
import {
  generateFieldExtractionJson,
  generateProcessingSummaryText,
} from '../../lib/reports'
import type { AnswerEntry, DocumentAnalysis } from '../../lib/types'
import { cn, sanitizeDownloadName, triggerBlobDownload } from '../../lib/utils'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

type PreviewMode = 'completed' | 'original' | 'sideBySide'

interface PreviewViewProps {
  analysis: DocumentAnalysis
  effectiveAnswers: Record<string, AnswerEntry>
  originalFileBytes: Uint8Array | null
}

export function PreviewView({
  analysis,
  effectiveAnswers,
  originalFileBytes,
}: PreviewViewProps) {
  const { lang, t } = useI18n()
  const [mode, setMode] = useState<PreviewMode>('completed')
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const answerByRef = useMemo(() => {
    const map = new Map<string, { value: string; entry: AnswerEntry; label: string }>()
    for (const q of analysis.questions) {
      const entry = effectiveAnswers[q.id]
      if (!entry?.value.trim()) continue
      for (const loc of q.locations) {
        map.set(loc.ref, {
          value: entry.value,
          entry,
          label: lang === 'hi' ? q.def.labelHi : q.def.labelEn,
        })
      }
    }
    return map
  }, [analysis.questions, effectiveAnswers, lang])

  const blankRefs = useMemo(() => {
    const set = new Set<string>()
    for (const q of analysis.questions) {
      for (const loc of q.locations) {
        set.add(loc.ref)
      }
    }
    return set
  }, [analysis.questions])

  const filledQuestionCount = useMemo(
    () => analysis.questions.filter((q) => Boolean(effectiveAnswers[q.id]?.value.trim())).length,
    [analysis.questions, effectiveAnswers]
  )

  const isDocx = analysis.doc.format === 'docx'
  const canFillInPlace = isDocx && Boolean(originalFileBytes)

  const handleDownloadCompletedDocx = () => {
    setErrorMessage(null)
    setStatusMessage(null)
    try {
      if (canFillInPlace && originalFileBytes) {
        const result = fillDocxBytes(originalFileBytes, analysis.questions, effectiveAnswers)
        const blob = new Blob([result.bytes as BlobPart], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        })
        triggerBlobDownload(
          blob,
          sanitizeDownloadName(analysis.doc.fileName, 'completed', 'docx')
        )
        setStatusMessage(
          `${t('preview.downloadSuccess')} (${result.filledCount} ${t('common.locations')})`
        )
      } else {
        const bytes = buildReconstructedDocxFromAnalysis(analysis, effectiveAnswers)
        const blob = new Blob([bytes as BlobPart], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        })
        triggerBlobDownload(
          blob,
          sanitizeDownloadName(analysis.doc.fileName, 'reconstructed', 'docx')
        )
        setStatusMessage(t('preview.downloadSuccess'))
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to generate DOCX file.')
    }
  }

  const handleDownloadSummary = () => {
    const txt = generateProcessingSummaryText(analysis, effectiveAnswers, lang)
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' })
    triggerBlobDownload(blob, sanitizeDownloadName(analysis.doc.fileName, 'summary', 'txt'))
  }

  const handleDownloadJson = () => {
    const json = generateFieldExtractionJson(analysis, effectiveAnswers)
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
    triggerBlobDownload(
      blob,
      sanitizeDownloadName(analysis.doc.fileName, 'extraction_report', 'json')
    )
  }

  const renderPaperSheet = (showCompleted: boolean) => (
    <div className="paper-sheet rounded-lg p-5 md:p-7 space-y-2.5 max-h-[68vh] overflow-y-auto thin-scroll">
      <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-border">
        <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
          {showCompleted ? t('preview.mode.completed') : t('preview.mode.original')}
        </div>
        <span className="text-[11px] text-ink-muted truncate">{analysis.doc.fileName}</span>
      </div>

      {analysis.doc.blocks
        .filter((b) => b.type !== 'header' && b.type !== 'footer')
        .map((block) => {
          const fill = answerByRef.get(block.ref)
          const isBlank = blankRefs.has(block.ref)

          if (block.type === 'heading') {
            return (
              <h3
                key={block.id}
                className="text-sm font-semibold text-accent pt-3 pb-1 border-b border-border/60"
              >
                {block.text}
              </h3>
            )
          }

          if (block.type === 'tableCell') {
            const label = block.label?.trim()
            if (!label && !block.text.trim()) return null
            if (block.table && block.table.colIndex === 0 && !isBlank) {
              return null
            }

            if (isBlank) {
              return (
                <div
                  key={block.id}
                  className={cn(
                    'flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 px-3 py-2 rounded border text-xs',
                    showCompleted && fill
                      ? 'bg-verified-bg/60 border-verified-border'
                      : 'bg-review-bg/40 border-review-border'
                  )}
                >
                  <span className="font-medium text-ink-secondary">{label || 'Field'}</span>
                  {showCompleted && fill ? (
                    <span className="font-semibold text-ink text-right break-words">
                      {fill.value}
                      {fill.entry.provenance && (
                        <span className="block text-[10px] font-normal text-verified">
                          {fill.entry.provenance.fileName} • p.{fill.entry.provenance.page}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="text-review italic">[{t('preview.blankTag')}]</span>
                  )}
                </div>
              )
            }

            return (
              <div
                key={block.id}
                className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 px-3 py-1.5 text-xs text-ink-secondary border-b border-border/40"
              >
                <span>{label || 'Field'}</span>
                <span className="text-ink font-medium text-right break-words">{block.text}</span>
              </div>
            )
          }

          // Paragraph or checkbox block
          return (
            <div
              key={block.id}
              className={cn(
                'text-xs leading-relaxed px-2.5 py-1.5 rounded',
                isBlank && showCompleted && fill && 'bg-verified-bg/55 border border-verified-border',
                isBlank && (!showCompleted || !fill) && 'bg-review-bg/40 border border-review-border'
              )}
            >
              {showCompleted && fill ? (
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                  <span className="text-ink-secondary">{fill.label}</span>
                  <span className="font-semibold text-ink break-words">
                    {fill.value}
                    {fill.entry.provenance && (
                      <span className="ml-1.5 text-[10px] font-normal text-verified">
                        ({fill.entry.provenance.fileName})
                      </span>
                    )}
                  </span>
                </div>
              ) : (
                <span className="text-ink-secondary break-words">{block.text}</span>
              )}
            </div>
          )
        })}
    </div>
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{t('preview.title')}</h1>
          <p className="text-sm text-ink-secondary mt-1">{t('preview.subtitle')}</p>
        </div>
        <Badge tone="verified">
          <Lock className="w-3 h-3" />
          {filledQuestionCount} / {analysis.questions.length} {t('preview.readyCount')}
        </Badge>
      </div>

      {/* Format Honesty Banner */}
      {isDocx ? (
        canFillInPlace ? (
          <div className="rounded-lg border border-verified-border bg-verified-bg p-3.5 text-xs text-verified flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{t('preview.docxGuarantee')}</p>
          </div>
        ) : (
          <div className="rounded-lg border border-review-border bg-review-bg p-3.5 text-xs text-review flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{t('preview.missingBytes')}</p>
          </div>
        )
      ) : (
        <div className="rounded-lg border border-review-border bg-review-bg p-3.5 text-xs text-review flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong className="font-semibold block">{t('preview.pdfNoticeTitle')}</strong>
            <p className="leading-relaxed mt-0.5">{t('preview.pdfNoticeBody')}</p>
          </div>
        </div>
      )}

      {/* Download Actions Card */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={handleDownloadCompletedDocx}>
            <Download className="w-4 h-4" />
            {canFillInPlace ? t('preview.downloadDocx') : t('preview.downloadReconstructed')}
          </Button>
          <Button variant="outline" size="sm" onClick={handleDownloadSummary}>
            <FileText className="w-3.5 h-3.5" />
            {t('preview.downloadSummary')}
          </Button>
          <Button variant="outline" size="sm" onClick={handleDownloadJson}>
            <FileCode2 className="w-3.5 h-3.5" />
            {t('preview.downloadJson')}
          </Button>
        </div>

        <div className="inline-flex items-center border border-border rounded-md bg-canvas p-0.5 text-xs font-medium">
          {(
            [
              { id: 'completed', label: t('preview.mode.completed') },
              { id: 'original', label: t('preview.mode.original') },
              { id: 'sideBySide', label: t('preview.mode.sideBySide') },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={cn(
                'px-2.5 py-1 rounded transition-colors',
                mode === item.id ? 'bg-accent text-white' : 'text-ink-secondary hover:text-ink'
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </Card>

      {statusMessage && (
        <div className="rounded-md border border-verified-border bg-verified-bg px-3.5 py-2.5 text-xs text-verified flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-md border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Preview Panes */}
      {mode === 'sideBySide' ? (
        <div className="grid lg:grid-cols-2 gap-4">
          {renderPaperSheet(false)}
          {renderPaperSheet(true)}
        </div>
      ) : (
        renderPaperSheet(mode === 'completed')
      )}
    </div>
  )
}
