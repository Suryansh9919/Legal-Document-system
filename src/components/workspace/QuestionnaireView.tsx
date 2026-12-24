import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  MapPin,
} from 'lucide-react'
import { buildSectionGroups } from '../../lib/analyze'
import { useI18n } from '../../lib/i18n'
import { toIsoDateInput, validateFieldValue } from '../../lib/normalize'
import type { AnswerEntry, CandidateMatch, DocumentAnalysis, Question } from '../../lib/types'
import { cn } from '../../lib/utils'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { ProgressBar } from '../ui/ProgressBar'
import { ProvenanceBadge } from './ProvenanceBadge'

interface QuestionnaireViewProps {
  analysis: DocumentAnalysis
  effectiveAnswers: Record<string, AnswerEntry>
  userAnswers: Record<string, AnswerEntry>
  onUpdateAnswer: (questionId: string, value: string, origin?: AnswerEntry['origin'], provenance?: AnswerEntry['provenance']) => void
  onRejectCandidate: (questionId: string, candidate: CandidateMatch) => void
  onGoToPreview: () => void
}

export function QuestionnaireView({
  analysis,
  effectiveAnswers,
  userAnswers,
  onUpdateAnswer,
  onRejectCandidate,
  onGoToPreview,
}: QuestionnaireViewProps) {
  const { lang, t } = useI18n()
  const groups = useMemo(
    () => buildSectionGroups(analysis.questions, effectiveAnswers),
    [analysis.questions, effectiveAnswers]
  )
  const [activeSectionIdx, setActiveSectionIdx] = useState(0)
  const [onlyMissing, setOnlyMissing] = useState(false)
  const [openLocations, setOpenLocations] = useState<Set<string>>(new Set())

  const inputRefs = useRef<Map<string, HTMLElement>>(new Map())
  const pendingFocusFirstRef = useRef(false)
  const finishButtonRef = useRef<HTMLButtonElement>(null)

  const registerInputRef = useCallback((questionId: string, el: HTMLElement | null) => {
    if (el) inputRefs.current.set(questionId, el)
    else inputRefs.current.delete(questionId)
  }, [])

  const focusElement = useCallback((el: HTMLElement | null | undefined) => {
    if (!el) return
    el.focus({ preventScroll: true })
    if (typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [])

  const totalQuestions = analysis.questions.length
  const totalAnswered = analysis.questions.filter((q) => Boolean(effectiveAnswers[q.id]?.value.trim())).length

  const safeIdx = Math.min(activeSectionIdx, Math.max(0, groups.length - 1))
  const currentGroup = groups[safeIdx]

  const sectionPrinted = useMemo(() => {
    if (!currentGroup) return []
    return analysis.printedValues.filter((pv) => pv.sectionId === currentGroup.sectionId)
  }, [analysis.printedValues, currentGroup])

  const visibleQuestions = useMemo(() => {
    if (!currentGroup) return []
    if (!onlyMissing) return currentGroup.questions
    return currentGroup.questions.filter((q) => !effectiveAnswers[q.id]?.value.trim())
  }, [currentGroup, onlyMissing, effectiveAnswers])

  // Focus the first visible question after advancing to the next section via Enter
  useEffect(() => {
    if (!pendingFocusFirstRef.current) return
    const first = visibleQuestions[0]
    if (!first) {
      pendingFocusFirstRef.current = false
      focusElement(finishButtonRef.current)
      return
    }
    const target = inputRefs.current.get(first.id)
    if (target) {
      pendingFocusFirstRef.current = false
      focusElement(target)
    }
  }, [safeIdx, visibleQuestions, focusElement])

  const handleAdvanceFrom = useCallback(
    (questionId: string) => {
      const idx = visibleQuestions.findIndex((q) => q.id === questionId)
      if (idx !== -1 && idx < visibleQuestions.length - 1) {
        const nextQuestion = visibleQuestions[idx + 1]
        focusElement(inputRefs.current.get(nextQuestion.id))
        return
      }

      // Move to the next section that has visible questions (skipping empty sections when onlyMissing is on)
      for (let s = safeIdx + 1; s < groups.length; s++) {
        const hasVisible = onlyMissing
          ? groups[s].questions.some((q) => !effectiveAnswers[q.id]?.value.trim())
          : groups[s].questions.length > 0
        if (hasVisible) {
          pendingFocusFirstRef.current = true
          setActiveSectionIdx(s)
          return
        }
      }

      // Last question of the last section: focus the Review & download button
      focusElement(finishButtonRef.current)
    },
    [visibleQuestions, safeIdx, groups, onlyMissing, effectiveAnswers, focusElement]
  )

  const toggleLocation = (id: string) => {
    setOpenLocations((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  if (groups.length === 0) {
    return (
      <Card className="p-10 text-center">
        <CheckCircle2 className="w-8 h-8 text-verified mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-ink mb-1">{t('review.banner.allClear')}</h2>
        <div className="mt-4">
          <Button onClick={onGoToPreview}>{t('q.finishReview')}</Button>
        </div>
      </Card>
    )
  }

  return (
    <div className="space-y-5">
      {/* Top Progress Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{t('q.title')}</h1>
          <p className="text-sm text-ink-secondary mt-1">{t('q.subtitle')}</p>
          <p className="text-xs text-ink-muted mt-1">{t('q.enterHint')}</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs font-medium text-ink-secondary tabular-nums">
            {totalAnswered} / {totalQuestions} {t('q.answeredOf')}
          </span>
          <Button size="sm" onClick={onGoToPreview}>
            {t('q.finishReview')}
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      <ProgressBar
        value={totalAnswered}
        max={Math.max(1, totalQuestions)}
        tone={totalAnswered === totalQuestions ? 'verified' : 'accent'}
        label="Questionnaire completion progress"
      />

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Section Rail */}
        <aside className="lg:col-span-4 xl:col-span-3">
          <Card className="p-3 space-y-1">
            <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted flex items-center justify-between">
              <span>{t('q.sections')}</span>
              <span>
                {totalAnswered}/{totalQuestions}
              </span>
            </div>
            {groups.map((grp, idx) => {
              const isComplete = grp.answeredCount === grp.questions.length && grp.questions.length > 0
              const isActive = idx === safeIdx
              return (
                <button
                  key={grp.sectionId}
                  type="button"
                  onClick={() => setActiveSectionIdx(idx)}
                  className={cn(
                    'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left text-sm transition-colors',
                    isActive
                      ? 'bg-accent-subtle text-accent font-medium'
                      : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                  )}
                >
                  <span className="truncate text-xs">
                    {lang === 'hi' ? grp.labelHi : grp.labelEn}
                  </span>
                  <span
                    className={cn(
                      'text-[11px] tabular-nums shrink-0 inline-flex items-center gap-1',
                      isComplete ? 'text-verified font-medium' : 'text-ink-muted'
                    )}
                  >
                    {isComplete && <CheckCircle2 className="w-3 h-3" />}
                    {grp.answeredCount}/{grp.questions.length}
                  </span>
                </button>
              )
            })}

            <div className="pt-2 mt-2 border-t border-border px-2">
              <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={onlyMissing}
                  onChange={(e) => setOnlyMissing(e.target.checked)}
                  className="rounded border-border-strong accent-accent"
                />
                <span>{t('q.onlyMissing')}</span>
              </label>
            </div>
          </Card>
        </aside>

        {/* Active Section Questions */}
        <section className="lg:col-span-8 xl:col-span-9 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-border">
            <h2 className="text-lg font-semibold text-ink">
              {lang === 'hi' ? currentGroup.labelHi : currentGroup.labelEn}
            </h2>
            <span className="text-xs text-ink-muted tabular-nums">
              {currentGroup.answeredCount} / {currentGroup.questions.length} {t('q.answeredOf')}
            </span>
          </div>

          {/* Printed Reference Values for Context */}
          {sectionPrinted.length > 0 && (
            <div className="rounded-lg border border-border bg-surface-subtle/60 p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted mb-2 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                {t('q.printedRef')}
              </div>
              <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                {sectionPrinted.map((pv) => (
                  <div key={pv.id} className="flex items-baseline gap-1.5 min-w-0">
                    <span className="text-ink-muted shrink-0">{pv.label}:</span>
                    <span className="text-ink font-medium truncate">{pv.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {visibleQuestions.length === 0 ? (
            <Card className="p-8 text-center">
              <CheckCircle2 className="w-6 h-6 text-verified mx-auto mb-2" />
              <p className="text-sm text-ink-secondary">{t('q.emptySection')}</p>
            </Card>
          ) : (
            <div className="space-y-3.5">
              {visibleQuestions.map((q) => (
                <QuestionCard
                  key={q.id}
                  question={q}
                  effective={effectiveAnswers[q.id]}
                  userSet={userAnswers[q.id]}
                  locationOpen={openLocations.has(q.id)}
                  onToggleLocation={() => toggleLocation(q.id)}
                  onRegisterInput={registerInputRef}
                  onAdvance={() => handleAdvanceFrom(q.id)}
                  onChange={(val, origin = 'user', prov) => onUpdateAnswer(q.id, val, origin, prov)}
                  onReject={(cand) => onRejectCandidate(q.id, cand)}
                />
              ))}
            </div>
          )}

          {/* Section Navigation */}
          <div className="flex items-center justify-between gap-3 pt-3 border-t border-border">
            <Button
              variant="outline"
              disabled={safeIdx === 0}
              onClick={() => {
                setActiveSectionIdx((i) => Math.max(0, i - 1))
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            >
              <ArrowLeft className="w-4 h-4" />
              {t('q.prevSection')}
            </Button>

            {safeIdx < groups.length - 1 ? (
              <Button
                onClick={() => {
                  setActiveSectionIdx((i) => Math.min(groups.length - 1, i + 1))
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              >
                {t('q.nextSection')}
                <ArrowRight className="w-4 h-4" />
              </Button>
            ) : (
              <Button ref={finishButtonRef} onClick={onGoToPreview}>
                {t('q.finishReview')}
                <ArrowRight className="w-4 h-4" />
              </Button>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

interface QuestionCardProps {
  question: Question
  effective?: AnswerEntry
  userSet?: AnswerEntry
  locationOpen: boolean
  onToggleLocation: () => void
  onRegisterInput: (questionId: string, el: HTMLElement | null) => void
  onAdvance: () => void
  onChange: (value: string, origin?: AnswerEntry['origin'], provenance?: AnswerEntry['provenance']) => void
  onReject: (candidate: CandidateMatch) => void
}

function QuestionCard({
  question,
  effective,
  userSet,
  locationOpen,
  onToggleLocation,
  onRegisterInput,
  onAdvance,
  onChange,
  onReject,
}: QuestionCardProps) {
  const { lang, t } = useI18n()
  const value = effective?.value ?? ''
  const validation = validateFieldValue(question.def.control, value, false)
  const label = lang === 'hi' ? question.def.labelHi : question.def.labelEn
  const secondaryLabel = lang === 'hi' ? question.def.labelEn : question.def.labelHi
  const pages = [...new Set(question.locations.map((l) => l.page))].sort((a, b) => a - b)

  const inputId = `q_${question.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`
  const inputBaseClass = cn(
    'w-full rounded-md border bg-surface px-3 text-sm text-ink placeholder:text-ink-muted transition-colors focus:border-accent focus:outline-none',
    !validation.valid ? 'border-danger bg-danger-bg/20' : 'border-border-strong'
  )

  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Enter') return
    // Respect IME composition (e.g., Hindi/Devanagari transliteration confirmation)
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    // Allow Shift+Enter to insert a newline in multi-line textareas
    if (e.shiftKey && question.def.control === 'textarea') return
    e.preventDefault()
    onAdvance()
  }

  return (
    <Card className="p-4 md:p-5 space-y-3 transition-shadow focus-within:border-accent/60 focus-within:ring-1 focus-within:ring-accent/20">
      {/* Label row */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        <div className="min-w-0">
          <label htmlFor={inputId} className="text-sm font-semibold text-ink flex flex-wrap items-center gap-2">
            <span>{label}</span>
            {question.subject?.startsWith('heir-') && (
              <Badge tone="neutral">{question.subject.replace('-', ' ')}</Badge>
            )}
            {question.def.required && (
              <span className="text-[11px] font-medium text-ink-muted">({t('common.required')})</span>
            )}
          </label>
          {secondaryLabel !== label && (
            <div className="text-xs text-ink-muted mt-0.5">{secondaryLabel}</div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {effective?.origin === 'auto' && !userSet && (
            <Badge tone="verified">
              <CheckCircle2 className="w-3 h-3" />
              {t('q.autoApplied')}
            </Badge>
          )}
          {question.locations.length > 1 && (
            <Badge tone="accent">
              {t('q.fillCount')} {question.locations.length} {t('common.locations')}
            </Badge>
          )}
          <span className="text-xs text-ink-muted">
            {t('common.page')} {pages.join(', ')}
          </span>
        </div>
      </div>

      {/* Control */}
      <div>
        {question.def.control === 'textarea' ? (
          <textarea
            ref={(el) => onRegisterInput(question.id, el)}
            id={inputId}
            rows={3}
            value={value}
            onChange={(e) => onChange(e.target.value, 'user')}
            onKeyDown={handleKeyDown}
            placeholder={t('q.placeholder.text')}
            className={cn(inputBaseClass, 'py-2 resize-y')}
          />
        ) : question.def.control === 'select' || question.def.control === 'checkbox' ? (
          <select
            ref={(el) => onRegisterInput(question.id, el)}
            id={inputId}
            value={value}
            onChange={(e) => onChange(e.target.value, 'user')}
            onKeyDown={handleKeyDown}
            className={cn(inputBaseClass, 'h-10')}
          >
            <option value="">{t('q.placeholder.select')}</option>
            {(question.def.options ?? [
              { value: 'Yes', labelEn: 'Yes', labelHi: 'हाँ' },
              { value: 'No', labelEn: 'No', labelHi: 'नहीं' },
            ]).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {lang === 'hi' ? opt.labelHi : opt.labelEn}
              </option>
            ))}
          </select>
        ) : question.def.control === 'date' ? (
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              ref={(el) => onRegisterInput(question.id, el)}
              id={inputId}
              type="text"
              value={value}
              onChange={(e) => onChange(e.target.value, 'user')}
              onKeyDown={handleKeyDown}
              placeholder="DD/MM/YYYY"
              className={cn(inputBaseClass, 'h-10 flex-1')}
            />
            <input
              type="date"
              aria-label={`${label} calendar picker`}
              value={toIsoDateInput(value)}
              onChange={(e) => {
                const iso = e.target.value
                if (!iso) return
                const [y, m, d] = iso.split('-')
                onChange(`${d}/${m}/${y}`, 'user')
              }}
              onKeyDown={handleKeyDown}
              className="h-10 rounded-md border border-border-strong bg-surface px-2.5 text-xs text-ink-secondary focus:border-accent focus:outline-none"
            />
          </div>
        ) : (
          <input
            ref={(el) => onRegisterInput(question.id, el)}
            id={inputId}
            type={question.def.control === 'email' ? 'email' : question.def.control === 'phone' ? 'tel' : 'text'}
            value={value}
            onChange={(e) => onChange(e.target.value, 'user')}
            onKeyDown={handleKeyDown}
            placeholder={
              (lang === 'hi' ? question.def.placeholderHi : question.def.placeholderEn) ||
              t('q.placeholder.text')
            }
            className={cn(inputBaseClass, 'h-10')}
          />
        )}

        {!validation.valid && validation.errorKey && (
          <p className="text-xs text-danger mt-1.5">
            {t(validation.errorKey as Parameters<typeof t>[0])}
          </p>
        )}

        {(question.def.helpEn || question.def.helpHi) && (
          <p className="text-xs text-ink-muted mt-1.5">
            {lang === 'hi' ? question.def.helpHi : question.def.helpEn}
          </p>
        )}
      </div>

      {/* Inline provenance if auto-filled */}
      {effective?.provenance && (
        <div className="pt-1">
          <ProvenanceBadge provenance={effective.provenance} />
        </div>
      )}

      {/* Inline Suggestions (never in a blocking dialog!) */}
      {!question.conflict && !userSet && !question.autoCandidate && question.suggestions.length > 0 && (
        <div className="rounded-md border border-review-border bg-review-bg/50 p-3 space-y-2">
          <div className="text-xs font-medium text-review">{t('q.suggestionHeader')}</div>
          {question.suggestions.map((cand) => (
            <div key={`${cand.provenance.sourceId}-${cand.value}`} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <div className="text-sm font-medium text-ink break-words">{cand.value}</div>
                <ProvenanceBadge provenance={cand.provenance} />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  onClick={() => onChange(cand.value, 'accepted-suggestion', cand.provenance)}
                >
                  {t('common.accept')}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => onReject(cand)}>
                  {t('common.reject')}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Inline Conflict Alternatives */}
      {question.conflict && !userSet && (
        <div className="rounded-md border border-review-border bg-review-bg/50 p-3 space-y-2">
          <div className="text-xs font-medium text-review flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            {t('q.conflictHeader')}
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            {question.conflict.candidates.map((cand) => (
              <div
                key={`${cand.provenance.sourceId}-${cand.value}`}
                className="bg-surface border border-review-border rounded p-2.5 space-y-1.5"
              >
                <div className="text-sm font-medium text-ink break-words">{cand.value}</div>
                <ProvenanceBadge provenance={cand.provenance} />
                <Button
                  size="sm"
                  className="mt-1"
                  onClick={() => onChange(cand.value, 'resolved-conflict', cand.provenance)}
                >
                  {t('common.accept')}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Document Location Disclosure */}
      <div className="pt-1 border-t border-border/70">
        <button
          type="button"
          onClick={onToggleLocation}
          className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink font-medium transition-colors"
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>{locationOpen ? t('q.hideLocation') : t('q.showLocation')}</span>
          {locationOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {locationOpen && (
          <div className="mt-2 space-y-1.5">
            {question.locations.map((loc, idx) => (
              <div
                key={`${loc.ref}-${idx}`}
                className="text-xs bg-canvas border border-border rounded px-3 py-2 space-y-0.5"
              >
                <div className="text-ink-muted font-medium">
                  {loc.pageEstimated ? t('common.pageEst') : t('common.page')} {loc.page} • {loc.blankKind} •{' '}
                  <span className="font-mono">{loc.ref}</span>
                </div>
                <div className="text-ink break-words">{loc.snippet}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  )
}
