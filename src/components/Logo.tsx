import { cn } from '../lib/utils'

interface LogoProps {
  compact?: boolean
  className?: string
  subtitle?: string
}

export function Logo({ compact = false, className, subtitle }: LogoProps) {
  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="7" fill="#162032" />
        <path
          d="M9 8.5C9 7.67157 9.67157 7 10.5 7H17.5L23 12.5V23.5C23 24.3284 22.3284 25 21.5 25H10.5C9.67157 25 9 24.3284 9 23.5V8.5Z"
          stroke="#FAF9F6"
          strokeWidth="1.7"
        />
        <path
          d="M17 7V12.2C17 12.7523 17.4477 13.2 18 13.2H23"
          stroke="#94A3B8"
          strokeWidth="1.4"
        />
        <path
          d="M12.5 17.6L14.7 19.8L19.6 14.9"
          stroke="#7FB0E3"
          strokeWidth="1.95"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12.5 22H19.5"
          stroke="#94A3B8"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>
      {!compact && (
        <div className="flex flex-col leading-tight">
          <span className="text-[16px] font-semibold tracking-tight text-ink">Purti</span>
          {subtitle ? (
            <span className="text-[11px] text-ink-muted font-medium">{subtitle}</span>
          ) : null}
        </div>
      )}
    </div>
  )
}
