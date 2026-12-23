import { cn } from '../../lib/utils'

interface ProgressBarProps {
  value: number
  max?: number
  className?: string
  tone?: 'accent' | 'verified'
  label?: string
}

export function ProgressBar({
  value,
  max = 100,
  className,
  tone = 'accent',
  label,
}: ProgressBarProps) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn('w-full h-1.5 bg-surface-hover rounded-full overflow-hidden', className)}
    >
      <div
        className={cn(
          'h-full rounded-full transition-all duration-300',
          tone === 'verified' ? 'bg-verified' : 'bg-accent'
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}
