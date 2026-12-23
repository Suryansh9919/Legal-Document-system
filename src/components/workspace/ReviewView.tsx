import { useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  FileWarning,
  Lock,
  Paperclip,
  Search,
  Trash2,
} from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { validateFileMetadata } from '../../lib/security'
import type { AnswerEntry, CandidateMatch, DocumentAnalysis, Question } from '../../lib/types'
import { cn, formatPercent } from '../../lib/utils'
import { SECTION_META, getSourceKindLabel } from '../../lib/vocabulary'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { ProvenanceBadge } from './ProvenanceBadge'

type ReviewFilter = 'all' | 'auto' | 'suggested' | 'conflicts' | 'printed' | 'unmatched'

interface ReviewViewProps {
  analysis: DocumentAnalysis
  effectiveAnswers: Record<string, AnswerEntry>
  userAnswers: Record<string, AnswerEntry>
  onAcceptCandidate: (question: Question, candidate: CandidateMatch, isConflict?: boolean) => void
  onRejectCandidate: (questionId: string, candidate: CandidateMatch) => void
  onAddSupportingFiles: (files: File[]) => void
  onRemoveSource: (sourceId: string) => void
  onGoToQuestionnaire: () => void
  onGoToPreview: () => void
  onLoadSampleSources: () => void
}

export function ReviewView({
  analysis,
  effectiveAnswers,
  userAnswers,
  onAcceptCandidate,
  onRejectCandidate,
  onAddSupportingFiles,
  onRemoveSource,
  onGoToQuestionnaire,
  onGoToPreview,
  onLoadSampleSources,
}: ReviewViewProps) {
  const { lang, t } = useI18n()
  const fileRef = useRef<HTMLInputElement>(null)
  const [filter, setFilter] = useState<ReviewFilter>('all')
  const [query, setQuery] = useState('')

  const qText = query.trim().toLowerCase()

  const unansweredCount = useMemo(
    () => analysis.questions.filter((q) => !effectiveAnswers[q.id]?.value.trim()).length,
    [analysis.questions, effectiveAnswers]
  )

  const filteredQuestions = useMemo(() => {
    return analysis.questions.filter((q) => {
      if (filter === 'auto' && !q.autoCandidate) return false
      if (filter === 'suggested' && !(q.suggestions.length > 0 && !q.conflict)) return false
      if (filter === 'conflicts' && !q.conflict) return false
      if (qText) {
        const hay = `${q.def.labelEn} ${q.def.labelHi} ${q.rawLabel} ${effectiveAnswers[q.id]?.value ?? ''} ${q.suggestions.map((s) => s.value).join(' ')}`.toLowerCase()
        if (!hay.includes(qText)) return false
      }
      return true
    })
  }, [analysis.questions, filter, qText, effectiveAnswers])

  const filteredPrinted = useMemo(() => {
    return analysis.printedValues.filter((pv) => {
      if (!qText) return true
      return `${pv.label} ${pv.value}`.toLowerCase().includes(qText)
    })
  }, [analysis.printedValues, qText])

  const filteredUnmatched = useMemo(() => {
    return analysis.unmatchedSourceFields.filter((u) => {
      if (!qText) return true
      return `${u.fileName} ${u.field.label} ${u.field.value}`.toLowerCase().includes(qText)
    })
  }, [analysis.unmatchedSourceFields, qText])

  const tabs: Array<{ id: ReviewFilter; label: string; count: number }> = [
    { id: 'all', label: t('review.tab.all'), count: analysis.questions.length },
    { id: 'auto', label: t('review.tab.auto'), count: analysis.stats.autoMatched },
    { id: 'suggested', label: t('review.tab.suggested'), count: analysis.stats.suggestedMatches },
    { id: 'conflicts', label: t('review.tab.conflicts'), count: analysis.stats.conflicts },
    { id: 'printed', label: t('review.tab.printed'), count: analysis.stats.printedValues },
    { id: 'unmatched', label: t('review.tab.unmatched'), count: analysis.unmatchedSourceFields.length },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">{t('review.title')}</h1>
            <Badge tone="neutral">{analysis.doc.fileName}</Badge>
          </div>
          <p className="text-sm text-ink-secondary">{t('review.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".docx,.pdf,.png,.jpg,.jpeg,.webp"
            className="hidden"
            onChange={(e) => {
              const valid = Array.from(e.target.files ?? []).filter((f) => validateFileMetadata(f).ok)
              if (valid.length > 0) onAddSupportingFiles(valid)
              e.target.value = ''
            }}
          />
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
            <Paperclip className="w-3.5 h-3.5" />
            {t('review.attachMore')}
          </Button>
          <Button variant="outline" size="sm" onClick={onGoToPreview}>
            <Eye className="w-3.5 h-3.5" />
            {t('review.previewDoc')}
          </Button>
          <Button size="sm" onClick={onGoToQuestionnaire}>
            {t('review.startQuestionnaire')}
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Document Warnings (honest OCR / page estimate notices) */}
      {analysis.doc.warnings.length > 0 && (
        <div className="rounded-lg border border-review-border bg-review-bg p-3.5 text-xs text-review space-y-1">
          {analysis.doc.warnings.map((w) => (
            <div key={w} className="flex items-start gap-2">
              <FileWarning className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Calm Action Banner */}
      <div
        className={cn(
          'rounded-lg border px-4 py-3 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2',
          unansweredCount > 0
            ? 'bg-surface border-border text-ink'
            : 'bg-verified-bg border-verified-border text-verified'
        )}
      >
        <span className="font-medium">
          {unansweredCount > 0
            ? t('review.banner.needsAttention', { count: unansweredCount })
            : t('review.banner.allClear')}
        </span>
        <span className="text-xs text-ink-muted">
          {analysis.stats.pages} {t('review.meta.pages')}
          {analysis.stats.pageCountEstimated ? ` (${t('review.meta.estimated')})` : ''} •{' '}
          {analysis.stats.emptyTableCells} {t('review.meta.cells')} •{' '}
          {analysis.stats.checkboxes} {t('review.meta.checkboxes')} •{' '}
          {analysis.stats.repeatedMerged} {t('review.meta.merged')} •{' '}
          {t('review.meta.time')} {analysis.durationMs} ms
        </span>
      </div>

      {/* Stats Grid (real extracted counts only) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: t('review.stat.total'), value: analysis.stats.fieldInstances, tone: 'text-ink' },
          { label: t('review.stat.printed'), value: analysis.stats.printedValues, tone: 'text-ink-secondary' },
          { label: t('review.stat.missing'), value: unansweredCount, tone: 'text-accent' },
          { label: t('review.stat.auto'), value: analysis.stats.autoMatched, tone: 'text-verified' },
          { label: t('review.stat.suggested'), value: analysis.stats.suggestedMatches, tone: 'text-review' },
          { label: t('review.stat.conflicts'), value: analysis.stats.conflicts, tone: analysis.stats.conflicts > 0 ? 'text-review' : 'text-ink-muted' },
        ].map((stat) => (
          <Card key={stat.label} className="p-3.5">
            <div className="text-xs text-ink-muted font-medium truncate">{stat.label}</div>
            <div className={cn('text-2xl font-semibold tabular-nums mt-1', stat.tone)}>
              {stat.value}
            </div>
          </Card>
        ))}
      </div>

      {/* Attached Supporting Sources Strip */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            {t('upload.supportingTitle')} ({analysis.sources.length})
          </h2>
          {analysis.sources.length === 0 && (
            <button
              type="button"
              onClick={onLoadSampleSources}
              className="text-xs font-medium text-accent hover:underline"
            >
              {t('upload.loadSampleSources')}
            </button>
          )}
        </div>
        {analysis.sources.length === 0 ? (
          <p className="text-xs text-ink-muted">
            {lang === 'hi'
              ? 'अभी कोई सहायक दस्तावेज़ संलग्न नहीं है। आप कभी भी प्रमाण पत्र जोड़कर मिलान पुनः चला सकते हैं।'
              : 'No supporting documents attached yet. Attach a death certificate, passbook, or family register anytime to auto-match known values.'}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {analysis.sources.map((src) => (
              <div
                key={src.id}
                className="inline-flex items-center gap-2 border border-border rounded-md bg-canvas px-2.5 py-1.5 text-xs"
              >
                <span className="font-medium text-ink">{src.fileName}</span>
                <span className="text-ink-muted">
                  ({getSourceKindLabel(src.kind, lang)} • {src.fields.length})
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveSource(src.id)}
                  aria-label={`${t('common.remove')} ${src.fileName}`}
                  className="text-ink-muted hover:text-danger"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Filter Bar + Search */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors border',
                  filter === tab.id
                    ? 'bg-accent text-white border-accent'
                    : 'bg-surface text-ink-secondary border-border hover:bg-surface-subtle hover:text-ink'
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    'px-1.5 py-0.5 rounded text-[10px] tabular-nums leading-none',
                    filter === tab.id ? 'bg-white/20 text-white' : 'bg-surface-subtle text-ink-muted'
                  )}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-4 h-4 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('common.search')}
              className="w-full h-9 pl-8 pr-3 text-xs rounded-md border border-border-strong bg-surface text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Results List */}
      {filter === 'printed' ? (
        <Card className="divide-y divide-border overflow-hidden">
          <div className="px-4 py-2.5 bg-surface-subtle text-xs text-ink-secondary flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-ink-muted" />
            {t('review.neverOverwrite')}
          </div>
          {filteredPrinted.length === 0 ? (
            <div className="p-8 text-center text-sm text-ink-muted">{t('review.emptyFilter')}</div>
          ) : (
            filteredPrinted.map((pv) => (
              <div key={pv.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-ink-secondary">{pv.label}</div>
                  <div className="text-sm font-medium text-ink mt-0.5 break-words">{pv.value}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge tone="neutral">{t('review.status.printed')}</Badge>
                  <span className="text-xs text-ink-muted">
                    {pv.pageEstimated ? t('common.pageEst') : t('common.page')} {pv.page}
                  </span>
                </div>
              </div>
            ))
          )}
        </Card>
      ) : filter === 'unmatched' ? (
        <Card className="divide-y divide-border overflow-hidden">
          {filteredUnmatched.length === 0 ? (
            <div className="p-8 text-center text-sm text-ink-muted">{t('review.emptyFilter')}</div>
          ) : (
            filteredUnmatched.map((item) => (
              <div key={`${item.sourceId}-${item.field.id}`} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-ink-secondary">{item.field.label}</div>
                  <div className="text-sm text-ink mt-0.5 break-words">{item.field.value}</div>
                  <div className="text-[11px] text-ink-muted mt-0.5">
                    {item.fileName} • {t('common.page')} {item.field.page} • {formatPercent(item.field.confidence)}
                  </div>
                </div>
                <Badge tone="neutral">{item.field.via === 'ocr' ? 'OCR' : t('review.method.text')}</Badge>
              </div>
            ))
          )}
        </Card>
      ) : (
        <div className="space-y-2.5">
          {filteredQuestions.length === 0 ? (
            <Card className="p-8 text-center text-sm text-ink-muted">{t('review.emptyFilter')}</Card>
          ) : (
            filteredQuestions.map((q) => {
              const eff = effectiveAnswers[q.id]
              const userSet = userAnswers[q.id]
              const sectionMeta = SECTION_META[q.sectionId] || SECTION_META.other
              const label = lang === 'hi' ? q.def.labelHi : q.def.labelEn
              const pages = [...new Set(q.locations.map((l) => l.page))].sort((a, b) => a - b)

              return (
                <Card
                  key={q.id}
                  className={cn(
                    'p-4',
                    q.conflict && !userSet && 'border-review-border bg-review-bg/30',
                    q.autoCandidate && !q.conflict && 'border-verified-border/80'
                  )}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{label}</span>
                        {q.subject?.startsWith('heir-') && (
                          <Badge tone="neutral">{q.subject.replace('-', ' ')}</Badge>
                        )}
                      </div>
                      <div className="text-xs text-ink-muted mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{lang === 'hi' ? sectionMeta.labelHi : sectionMeta.labelEn}</span>
                        <span>•</span>
                        <span>
                          {t('common.page')} {pages.join(', ')}
                        </span>
                        {q.locations.length > 1 && (
                          <>
                            <span>•</span>
                            <span className="text-accent font-medium">
                              {q.locations.length} {t('common.locations')}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {q.conflict && !userSet ? (
                        <Badge tone="review">
                          <AlertTriangle className="w-3 h-3" />
                          {t('review.status.conflict')}
                        </Badge>
                      ) : eff?.value ? (
                        <Badge tone="verified">
                          <CheckCircle2 className="w-3 h-3" />
                          {eff.origin === 'auto' ? t('review.status.auto') : t('review.status.answered')}
                        </Badge>
                      ) : q.suggestions.length > 0 ? (
                        <Badge tone="review">{t('review.status.suggested')}</Badge>
                      ) : (
                        <Badge tone="neutral">{t('review.status.blank')}</Badge>
                      )}
                    </div>
                  </div>

                  {/* Active effective value */}
                  {eff?.value && (
                    <div className="mt-3 p-2.5 rounded-md bg-verified-bg/60 border border-verified-border space-y-1.5">
                      <div className="text-sm font-medium text-ink break-words">{eff.value}</div>
                      {eff.provenance && (
                        <div className="flex flex-col gap-1">
                          <span className="text-[11px] text-verified">{t('review.sourceLine')}</span>
                          <ProvenanceBadge provenance={eff.provenance} />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Conflict resolution alternatives */}
                  {q.conflict && !userSet && (
                    <div className="mt-3 space-y-2">
                      <p className="text-xs text-review">{t('review.conflictNotice')}</p>
                      <div className="grid sm:grid-cols-2 gap-2">
                        {q.conflict.candidates.map((cand) => (
                          <div
                            key={`${cand.provenance.sourceId}-${cand.value}`}
                            className="p-3 rounded-md border border-review-border bg-surface space-y-2"
                          >
                            <div className="text-sm font-medium text-ink break-words">
                              {cand.value}
                            </div>
                            <ProvenanceBadge provenance={cand.provenance} />
                            <div className="flex items-center gap-2 pt-1">
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => onAcceptCandidate(q, cand, true)}
                              >
                                {t('common.accept')}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => onRejectCandidate(q.id, cand)}
                              >
                                {t('common.reject')}
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Suggestions requiring review */}
                  {!q.conflict && !userSet && !q.autoCandidate && q.suggestions.length > 0 && (
                    <div className="mt-3 space-y-2">
                      <p className="text-xs text-review">{t('review.reviewNotice')}</p>
                      {q.suggestions.map((cand) => (
                        <div
                          key={`${cand.provenance.sourceId}-${cand.value}`}
                          className="p-3 rounded-md border border-review-border bg-review-bg/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="text-sm font-medium text-ink break-words">
                              {cand.value}
                            </div>
                            {cand.cappedReason && (
                              <div className="text-[11px] text-review">
                                {cand.cappedReason === 'generic-label'
                                  ? t('review.cap.generic')
                                  : cand.cappedReason === 'ambiguous-label'
                                    ? t('review.cap.ambiguous')
                                    : t('review.cap.ocr')}
                              </div>
                            )}
                            <ProvenanceBadge provenance={cand.provenance} />
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              size="sm"
                              onClick={() => onAcceptCandidate(q, cand, false)}
                            >
                              {t('common.accept')}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => onRejectCandidate(q.id, cand)}
                            >
                              {t('common.reject')}
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
