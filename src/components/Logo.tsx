import { cn } from '../lib/utils'

interface LogoProps {
  compact?: boolean
  className?: string
  subtitle?: string
}

export function Logo({ compact = false, className, subtitle }: LogoProps) {
  if (compact) {
    return (
      <img
        src="/purti-mark.png"
        alt="Purti"
        className={cn('h-8 w-8 object-contain select-none shrink-0', className)}
      />
    )
  }

  return (
    <div className={cn('inline-flex items-center select-none', className)}>
      <img
        src="/purti-logo.png"
        alt={subtitle ? `Purti — ${subtitle}` : 'Purti — Legal Document Automation'}
        className="h-9 sm:h-10 w-auto object-contain shrink-0"
      />
    </div>
  )
}
