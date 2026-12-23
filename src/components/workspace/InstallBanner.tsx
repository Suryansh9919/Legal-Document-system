import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { Button } from '../ui/Button'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function InstallBanner() {
  const { t } = useI18n()
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  if (!deferredPrompt || dismissed) return null

  const handleInstall = async () => {
    await deferredPrompt.prompt()
    const choice = await deferredPrompt.userChoice
    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null)
    } else {
      setDismissed(true)
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 max-w-sm bg-surface border border-border-strong rounded-lg shadow-md p-4 flex items-start gap-3">
      <div className="w-8 h-8 rounded-md bg-accent-subtle text-accent flex items-center justify-center shrink-0">
        <Download className="w-4 h-4" />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold text-ink">{t('pwa.installTitle')}</h3>
        <p className="text-xs text-ink-secondary mt-0.5 leading-relaxed">{t('pwa.installDesc')}</p>
        <div className="flex items-center gap-2 mt-3">
          <Button size="sm" onClick={handleInstall}>
            {t('pwa.installBtn')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setDismissed(true)}>
            {t('pwa.dismiss')}
          </Button>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label={t('common.close')}
        className="text-ink-muted hover:text-ink p-1"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}
