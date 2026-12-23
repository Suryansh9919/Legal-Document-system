import { AlertCircle, ShieldCheck } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { Modal } from '../ui/Modal'

interface HelpModalProps {
  open: boolean
  onClose: () => void
}

export function HelpModal({ open, onClose }: HelpModalProps) {
  const { t } = useI18n()
  return (
    <Modal open={open} onClose={onClose} title={t('help.title')}>
      <div className="space-y-4 text-sm text-ink-secondary leading-relaxed">
        <p>{t('help.body1')}</p>
        <div className="flex items-start gap-2.5 p-3 rounded-md bg-verified-bg border border-verified-border text-verified">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed">{t('help.body2')}</p>
        </div>
        <div className="flex items-start gap-2.5 p-3 rounded-md bg-review-bg border border-review-border text-review">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed">{t('help.body3')}</p>
        </div>
      </div>
    </Modal>
  )
}
