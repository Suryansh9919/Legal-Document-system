import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/utils'

export type BadgeTone = 'neutral' | 'accent' | 'verified' | 'review' | 'danger'

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone
}

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'bg-surface-subtle text-ink-secondary border-border',
  accent: 'bg-accent-subtle text-accent border-accent-border',
  verified: 'bg-verified-bg text-verified border-verified-border',
  review: 'bg-review-bg text-review border-review-border',
  danger: 'bg-danger-bg text-danger border-danger-border',
}

export function Badge({ className, tone = 'neutral', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border leading-4',
        toneClasses[tone],
        className
      )}
      {...props}
    />
  )
}
