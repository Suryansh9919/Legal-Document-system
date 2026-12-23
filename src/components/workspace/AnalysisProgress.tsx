import { CheckCircle2, Loader2, Lock } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import type { ProcessingProgress, ProcessingStage } from '../../lib/types'
import { ProgressBar } from '../ui/ProgressBar'

const STAGES: ProcessingStage[] = [
  'reading',
  'extracting',
  'detecting',
  'identifying',
  'preparing',
]

interface AnalysisProgressProps {
  fileName: string
  progress: ProcessingProgress
}

export function AnalysisProgress({ fileName, progress }: AnalysisProgressProps) {
  const { t } = useI18n()
  const activeIdx = STAGES.indexOf(progress.stage)

  return (
    <div className="max-w-xl mx-auto py-10">
      <div className="bg-surface border border-border rounded-lg p-7 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-medium text-verified mb-3">
          <Lock className="w-3.5 h-3.5" />
          <span>{t('brand.privacyPill')}</span>
        </div>

        <h1 className="text-xl font-semibold text-ink mb-1">{t('progress.title')}</h1>
        <p className="text-sm text-ink-secondary mb-5 truncate">{fileName}</p>

        <ProgressBar value={progress.percent} label={t('progress.title')} className="mb-2" />
        <div className="flex items-center justify-between text-xs text-ink-muted mb-6">
          <span className="truncate pr-2">{progress.detail}</span>
          <span className="font-medium tabular-nums text-ink">{Math.round(progress.percent)}%</span>
        </div>

        <ol className="space-y-3 border-t border-border pt-5">
          {STAGES.map((stage, idx) => {
            const done = idx < activeIdx || progress.percent >= 100
            const current = idx === activeIdx && progress.percent < 100
            return (
              <li key={stage} className="flex items-center gap-3 text-sm">
                {done ? (
                  <CheckCircle2 className="w-4 h-4 text-verified shrink-0" />
                ) : current ? (
                  <Loader2 className="w-4 h-4 text-accent animate-spin shrink-0" />
                ) : (
                  <span className="w-4 h-4 rounded-full border border-border-strong shrink-0" />
                )}
                <span
                  className={
                    done
                      ? 'text-ink'
                      : current
                        ? 'text-accent font-medium'
                        : 'text-ink-muted'
                  }
                >
                  {t(`progress.stage.${stage}`)}
                </span>
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}
