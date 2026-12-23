import { useState, type ReactNode } from 'react'
import {
  FileCheck2,
  FileText,
  HelpCircle,
  Home,
  ListChecks,
  Lock,
  Menu,
  Plus,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import type { SessionRecord, WorkspaceTab } from '../../lib/types'
import { cn, formatRelativeDate } from '../../lib/utils'
import { Logo } from '../Logo'

interface WorkspaceLayoutProps {
  activeTab: WorkspaceTab
  onSelectTab: (tab: WorkspaceTab) => void
  onGoHome: () => void
  onNewDocument: () => void
  onOpenHelp: () => void
  hasSession: boolean
  pendingReviewCount: number
  unansweredCount: number
  sessions: SessionRecord[]
  activeSessionId: string | null
  onSelectSession: (id: string) => void
  onDeleteSession: (id: string) => void
  saveStatus?: 'idle' | 'saving' | 'saved'
  children: ReactNode
}

export function WorkspaceLayout({
  activeTab,
  onSelectTab,
  onGoHome,
  onNewDocument,
  onOpenHelp,
  hasSession,
  pendingReviewCount,
  unansweredCount,
  sessions,
  activeSessionId,
  onSelectSession,
  onDeleteSession,
  saveStatus = 'idle',
  children,
}: WorkspaceLayoutProps) {
  const { lang, setLang, t } = useI18n()
  const [drawerOpen, setDrawerOpen] = useState(false)

  const navItems: Array<{
    id: WorkspaceTab
    label: string
    icon: typeof Upload
    disabled?: boolean
    badge?: number
    badgeTone?: 'neutral' | 'review'
  }> = [
    { id: 'upload', label: t('nav.upload'), icon: Upload },
    {
      id: 'review',
      label: t('nav.review'),
      icon: FileText,
      disabled: !hasSession,
      badge: hasSession && pendingReviewCount > 0 ? pendingReviewCount : undefined,
      badgeTone: 'review',
    },
    {
      id: 'questionnaire',
      label: t('nav.questionnaire'),
      icon: ListChecks,
      disabled: !hasSession,
      badge: hasSession && unansweredCount > 0 ? unansweredCount : undefined,
      badgeTone: 'neutral',
    },
    {
      id: 'preview',
      label: t('nav.preview'),
      icon: FileCheck2,
      disabled: !hasSession,
    },
  ]

  const sidebarContent = (
    <div className="flex flex-col h-full bg-surface border-r border-border">
      {/* Brand header */}
      <div className="px-4 h-14 border-b border-border flex items-center justify-between shrink-0">
        <button type="button" onClick={onGoHome} className="focus:outline-none">
          <Logo subtitle={t('brand.tagline')} />
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-surface-subtle"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Action */}
      <div className="p-3 border-b border-border">
        <button
          type="button"
          onClick={() => {
            onNewDocument()
            setDrawerOpen(false)
          }}
          className="w-full inline-flex items-center justify-center gap-2 h-9 px-3 rounded-md bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" />
          {t('nav.newDocument')}
        </button>
      </div>

      {/* Main Nav + Recent Sessions */}
      <div className="flex-1 overflow-y-auto thin-scroll p-3 space-y-5">
        <nav aria-label="Workspace navigation" className="space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                onClick={() => {
                  onSelectTab(item.id)
                  setDrawerOpen(false)
                }}
                className={cn(
                  'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors text-left',
                  active
                    ? 'bg-accent-subtle text-accent'
                    : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink',
                  item.disabled && 'opacity-45 cursor-not-allowed hover:bg-transparent'
                )}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined ? (
                  <span
                    className={cn(
                      'text-[11px] px-1.5 py-0.5 rounded font-medium leading-none',
                      item.badgeTone === 'review'
                        ? 'bg-review-bg text-review border border-review-border'
                        : 'bg-surface-subtle text-ink-secondary border border-border'
                    )}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            )
          })}
        </nav>

        {/* Recent Local Sessions */}
        <div className="pt-2 border-t border-border">
          <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            {t('nav.recentSessions')}
          </div>
          {sessions.length === 0 ? (
            <p className="px-3 text-xs text-ink-muted">{t('nav.noSessions')}</p>
          ) : (
            <div className="space-y-1">
              {sessions.slice(0, 8).map((sess) => {
                const isSelected = sess.id === activeSessionId
                return (
                  <div
                    key={sess.id}
                    className={cn(
                      'group flex items-center justify-between gap-1 rounded-md px-2.5 py-1.5 transition-colors',
                      isSelected ? 'bg-surface-subtle border border-border' : 'hover:bg-surface-subtle'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSession(sess.id)
                        setDrawerOpen(false)
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="text-xs font-medium text-ink truncate">{sess.title}</div>
                      <div className="text-[11px] text-ink-muted">
                        {formatRelativeDate(sess.updatedAt, lang)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onDeleteSession(sess.id)
                      }}
                      title={t('common.delete')}
                      aria-label={`${t('common.delete')} ${sess.title}`}
                      className="opacity-60 hover:opacity-100 p-1 rounded text-ink-muted hover:text-danger hover:bg-danger-bg transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-border space-y-2 shrink-0 bg-canvas/50">
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => {
              onSelectTab('settings')
              setDrawerOpen(false)
            }}
            className={cn(
              'w-full flex items-center gap-2.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
              activeTab === 'settings'
                ? 'bg-accent-subtle text-accent'
                : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
            )}
          >
            <Settings className="w-3.5 h-3.5" />
            {t('nav.settings')}
          </button>
          <button
            type="button"
            onClick={onOpenHelp}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-md text-xs font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            {t('nav.help')}
          </button>
          <button
            type="button"
            onClick={onGoHome}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-md text-xs font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink transition-colors"
          >
            <Home className="w-3.5 h-3.5" />
            {t('nav.backToHome')}
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-md bg-verified-bg border border-verified-border text-[11px] font-medium text-verified">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t('nav.deviceOnly')}</span>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen flex bg-canvas text-ink">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-ink/30" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-72 max-w-[85vw] h-full z-50">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-20 h-14 bg-surface/95 backdrop-blur-sm border-b border-border px-4 md:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 rounded-md text-ink-secondary hover:text-ink hover:bg-surface-subtle"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden">
              <Logo />
            </div>
            <div className="hidden sm:flex items-center gap-2 text-xs text-ink-muted">
              <span className="w-2 h-2 rounded-full bg-verified" aria-hidden="true" />
              <span>{t('brand.privacyPill')}</span>
              {saveStatus === 'saving' && (
                <span className="text-ink-muted pl-2 border-l border-border">
                  {t('common.saving')}
                </span>
              )}
              {saveStatus === 'saved' && (
                <span className="text-verified pl-2 border-l border-border">
                  {t('common.saved')}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              className="inline-flex items-center border border-border rounded-md bg-canvas p-0.5 text-xs font-medium"
              role="group"
              aria-label="Language switcher"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                className={cn(
                  'px-2 py-1 rounded transition-colors',
                  lang === 'en' ? 'bg-accent text-white' : 'text-ink-secondary hover:text-ink'
                )}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('hi')}
                className={cn(
                  'px-2 py-1 rounded transition-colors',
                  lang === 'hi' ? 'bg-accent text-white' : 'text-ink-secondary hover:text-ink'
                )}
              >
                हिंदी
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  )
}
