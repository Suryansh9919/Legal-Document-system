import { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, HardDrive, ShieldAlert, Trash2 } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { getStorageUsageInfo, type StorageUsageInfo } from '../../lib/storage'
import type { AppSettings, Language } from '../../lib/types'
import { formatBytes } from '../../lib/utils'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

interface SettingsViewProps {
  settings: AppSettings
  onUpdateSettings: (next: AppSettings) => void
  onClearAllData: () => Promise<void>
}

export function SettingsView({
  settings,
  onUpdateSettings,
  onClearAllData,
}: SettingsViewProps) {
  const { t, setLang } = useI18n()
  const [usage, setUsage] = useState<StorageUsageInfo | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [clearedBanner, setClearedBanner] = useState(false)

  useEffect(() => {
    let active = true
    getStorageUsageInfo().then((info) => {
      if (active) setUsage(info)
    })
    return () => {
      active = false
    }
  }, [clearedBanner])

  const handleLang = (language: Language) => {
    setLang(language)
    onUpdateSettings({ ...settings, language })
  }

  const handleClear = async () => {
    await onClearAllData()
    setConfirmClear(false)
    setClearedBanner(true)
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{t('settings.title')}</h1>
        <p className="text-sm text-ink-secondary mt-1">{t('settings.subtitle')}</p>
      </div>

      {clearedBanner && (
        <div className="rounded-md border border-verified-border bg-verified-bg px-4 py-3 text-xs text-verified flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{t('settings.cleared')}</span>
        </div>
      )}

      {/* Language */}
      <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-ink">{t('settings.languageTitle')}</h2>
          <p className="text-xs text-ink-secondary mt-0.5">{t('settings.languageDesc')}</p>
        </div>
        <div className="inline-flex border border-border rounded-md bg-canvas p-0.5 text-xs font-medium shrink-0">
          <button
            type="button"
            onClick={() => handleLang('en')}
            className={`px-3 py-1.5 rounded transition-colors ${
              settings.language === 'en' ? 'bg-accent text-white' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => handleLang('hi')}
            className={`px-3 py-1.5 rounded transition-colors ${
              settings.language === 'hi' ? 'bg-accent text-white' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            हिंदी (Hindi)
          </button>
        </div>
      </Card>

      {/* Retention */}
      <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-ink">{t('settings.retentionTitle')}</h2>
          <p className="text-xs text-ink-secondary mt-0.5">{t('settings.retentionDesc')}</p>
        </div>
        <select
          value={settings.retentionDays}
          onChange={(e) =>
            onUpdateSettings({
              ...settings,
              retentionDays: Number(e.target.value) as AppSettings['retentionDays'],
            })
          }
          className="h-9 rounded-md border border-border-strong bg-surface px-3 text-xs text-ink focus:border-accent focus:outline-none shrink-0"
        >
          <option value={0}>{t('settings.retention.0')}</option>
          <option value={7}>{t('settings.retention.7')}</option>
          <option value={30}>{t('settings.retention.30')}</option>
          <option value={90}>{t('settings.retention.90')}</option>
        </select>
      </Card>

      {/* OCR Preference */}
      <Card className="p-5 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-ink">{t('settings.ocrTitle')}</h2>
          <p className="text-xs text-ink-secondary mt-0.5">{t('settings.ocrDesc')}</p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-ink shrink-0 cursor-pointer pt-0.5">
          <input
            type="checkbox"
            checked={settings.preferOcrHindiEnglish}
            onChange={(e) =>
              onUpdateSettings({ ...settings, preferOcrHindiEnglish: e.target.checked })
            }
            className="rounded border-border-strong accent-accent"
          />
          <span>eng + hin</span>
        </label>
      </Card>

      {/* Storage Usage & Deletion */}
      <Card className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-md bg-surface-subtle border border-border flex items-center justify-center text-ink-secondary shrink-0">
              <HardDrive className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-ink">{t('settings.storageTitle')}</h2>
              <p className="text-xs text-ink-secondary mt-0.5 leading-relaxed">
                {t('settings.storageDesc')}
              </p>
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <div className="border border-border rounded-md p-3 bg-canvas/70">
            <div className="text-ink-muted">{t('settings.sessionsCount')}</div>
            <div className="text-lg font-semibold text-ink tabular-nums mt-0.5">
              {usage?.sessionCount ?? 0}
            </div>
          </div>
          <div className="border border-border rounded-md p-3 bg-canvas/70">
            <div className="text-ink-muted">IndexedDB Estimate</div>
            <div className="text-lg font-semibold text-ink tabular-nums mt-0.5">
              {usage?.supported
                ? `${formatBytes(usage.usageBytes)}${usage.quotaBytes > 0 ? ` / ${formatBytes(usage.quotaBytes)}` : ''}`
                : 'Available locally'}
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-border">
          {!confirmClear ? (
            <Button variant="danger" size="sm" onClick={() => setConfirmClear(true)}>
              <Trash2 className="w-3.5 h-3.5" />
              {t('settings.clearAll')}
            </Button>
          ) : (
            <div className="p-3.5 rounded-md border border-danger-border bg-danger-bg space-y-3">
              <p className="text-xs text-danger font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{t('settings.clearConfirm')}</span>
              </p>
              <div className="flex items-center gap-2">
                <Button variant="danger" size="sm" onClick={handleClear}>
                  {t('common.delete')}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setConfirmClear(false)}>
                  {t('common.cancel')}
                </Button>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Honest Security & Residual Risks */}
      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-review" />
          {t('settings.risksTitle')}
        </h2>
        <ul className="space-y-2 text-xs text-ink-secondary leading-relaxed list-disc pl-5">
          <li>{t('settings.risk1')}</li>
          <li>{t('settings.risk2')}</li>
          <li>{t('settings.risk3')}</li>
          <li>{t('settings.risk4')}</li>
        </ul>
      </Card>
    </div>
  )
}
