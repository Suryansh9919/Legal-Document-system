import { useState } from 'react'
import { ChevronDown, ChevronUp, FileText, ScanText } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import type { Provenance } from '../../lib/types'
import { formatPercent } from '../../lib/utils'
import { getSourceKindLabel } from '../../lib/vocabulary'

interface ProvenanceBadgeProps {
  provenance: Provenance
  defaultExpanded?: boolean
}

export function ProvenanceBadge({ provenance, defaultExpanded = false }: ProvenanceBadgeProps) {
  const { lang, t } = useI18n()
  const [expanded, setExpanded] = useState(defaultExpanded)

  const methodLabel =
    provenance.via === 'ocr'
      ? t('review.method.ocr')
      : provenance.via === 'form-field'
        ? t('review.method.form-field')
        : t('review.method.text')

  return (
    <div className="text-xs">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="inline-flex items-center gap-1.5 text-ink-secondary hover:text-ink font-medium transition-colors"
      >
        {provenance.via === 'ocr' ? (
          <ScanText className="w-3.5 h-3.5 text-ink-muted" />
        ) : (
          <FileText className="w-3.5 h-3.5 text-ink-muted" />
        )}
        <span className="truncate max-w-[220px]">{provenance.fileName}</span>
        <span className="text-ink-muted">•</span>
        <span>
          {t('common.page')} {provenance.page}
        </span>
        <span className="text-ink-muted">•</span>
        <span>{formatPercent(provenance.confidence)}</span>
        {expanded ? (
          <ChevronUp className="w-3.5 h-3.5 text-ink-muted" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-ink-muted" />
        )}
      </button>

      {expanded && (
        <div className="mt-2 p-2.5 rounded border border-border bg-canvas text-[11px] space-y-1 text-ink-secondary">
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <span>
              <strong className="text-ink">{lang === 'hi' ? 'प्रकार:' : 'Document type:'}</strong>{' '}
              {getSourceKindLabel(provenance.sourceKind, lang)}
            </span>
            <span>
              <strong className="text-ink">{lang === 'hi' ? 'लेबल:' : 'Matched label:'}</strong>{' '}
              {provenance.matchedLabel}
            </span>
            <span>
              <strong className="text-ink">{lang === 'hi' ? 'विधि:' : 'Method:'}</strong>{' '}
              {methodLabel}
            </span>
          </div>
          <div className="pt-1 border-t border-border/80">
            <span className="font-medium text-ink">
              {lang === 'hi' ? 'मूल पंक्ति:' : 'Original snippet:'}
            </span>{' '}
            <span className="font-mono text-ink-muted break-words">{provenance.snippet}</span>
          </div>
        </div>
      )}
    </div>
  )
}
