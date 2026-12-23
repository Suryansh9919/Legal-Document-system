import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  FileImage,
  FileSpreadsheet,
  FileText,
  GitCompareArrows,
  Globe,
  Layers,
  Lock,
  ScanText,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { Logo } from '../Logo'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'

interface LandingPageProps {
  onStartWorkspace: () => void
  onTrySample: () => void
  onOpenPrivacy: () => void
}

export function LandingPage({ onStartWorkspace, onTrySample, onOpenPrivacy }: LandingPageProps) {
  const { lang, setLang, t } = useI18n()

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-canvas/95 backdrop-blur-sm border-b border-border">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <a href="#top" className="focus:outline-none">
            <Logo subtitle={t('brand.tagline')} />
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm text-ink-secondary font-medium">
            <a href="#how-it-works" className="hover:text-ink transition-colors">
              {t('landing.nav.howItWorks')}
            </a>
            <a href="#capabilities" className="hover:text-ink transition-colors">
              {t('landing.nav.features')}
            </a>
            <a href="#privacy" className="hover:text-ink transition-colors">
              {t('landing.nav.privacy')}
            </a>
            <a href="#formats" className="hover:text-ink transition-colors">
              {t('landing.nav.formats')}
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <div
              className="inline-flex items-center border border-border rounded-md bg-surface p-0.5 text-xs font-medium"
              role="group"
              aria-label="Language switcher"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2 py-1 rounded transition-colors ${
                  lang === 'en' ? 'bg-accent text-white' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('hi')}
                className={`px-2 py-1 rounded transition-colors ${
                  lang === 'hi' ? 'bg-accent text-white' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                हिंदी
              </button>
            </div>
            <Button size="sm" onClick={onStartWorkspace}>
              {t('landing.nav.openWorkspace')}
            </Button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-5 pt-14 pb-16 md:pt-20 md:pb-20">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-accent bg-accent-subtle border border-accent-border rounded-md px-2.5 py-1 mb-5">
                <Lock className="w-3.5 h-3.5" />
                {t('brand.privacyPill')}
              </div>

              <h1 className="text-4xl md:text-[46px] font-semibold tracking-tight text-ink leading-[1.12] mb-5">
                {t('landing.hero.headline')}
              </h1>

              <p className="text-[16px] md:text-[17px] text-ink-secondary leading-[1.65] max-w-xl mb-7">
                {t('landing.hero.subheadline')}
              </p>

              <div className="flex flex-wrap items-center gap-3 mb-5">
                <Button size="lg" onClick={onStartWorkspace}>
                  {t('landing.hero.ctaPrimary')}
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center justify-center h-11 px-5 text-sm font-medium rounded-md border border-border-strong bg-surface text-ink hover:bg-surface-subtle transition-colors"
                >
                  {t('landing.hero.ctaSecondary')}
                </a>
              </div>

              <p className="text-xs text-ink-muted flex items-center gap-1.5 leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-verified shrink-0" />
                <span>{t('landing.hero.trustNote')}</span>
              </p>
            </div>

            {/* Product Workspace Preview */}
            <div className="lg:col-span-6">
              <div className="bg-surface border border-border-strong rounded-lg shadow-md overflow-hidden">
                {/* Preview Window Chrome */}
                <div className="flex items-center justify-between px-4 py-2.5 bg-surface-subtle border-b border-border">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                    <span className="text-xs font-medium text-ink truncate">
                      Sample_Bank_Claim_Form.docx
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge tone="verified">
                      <Lock className="w-3 h-3" />
                      Local
                    </Badge>
                  </div>
                </div>

                {/* Preview Body — realistic extraction rows */}
                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs pb-2.5 border-b border-border">
                    <span className="text-ink-secondary font-medium">
                      {lang === 'hi' ? 'पहचाने गए विवरण एवं मिलान' : 'Detected fields & source matches'}
                    </span>
                    <button
                      type="button"
                      onClick={onTrySample}
                      className="text-accent hover:underline font-medium inline-flex items-center gap-1"
                    >
                      {t('upload.loadSample')}
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Row 1: Protected printed value */}
                  <div className="border border-border rounded-md p-3 bg-canvas/70">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-medium text-ink">
                        {lang === 'hi' ? 'खाता संख्या (Account Number)' : 'Account Number'}
                      </span>
                      <Badge tone="neutral">{lang === 'hi' ? 'पहले से मुद्रित' : 'Printed on form'}</Badge>
                    </div>
                    <p className="text-sm text-ink font-mono">00001122334455</p>
                    <p className="text-[11px] text-ink-muted mt-1">
                      {lang === 'hi'
                        ? 'पृष्ठ 1 • सुरक्षित (स्वतः नहीं बदला जाएगा)'
                        : 'Page 1 • Protected — never overwritten automatically'}
                    </p>
                  </div>

                  {/* Row 2: High-confidence auto-match */}
                  <div className="border border-verified-border rounded-md p-3 bg-verified-bg/60">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-medium text-ink">
                        {lang === 'hi' ? 'मृत्यु की तिथि (Date of Death)' : 'Date of Death'}
                      </span>
                      <Badge tone="verified">
                        <CheckCircle2 className="w-3 h-3" />
                        96%
                      </Badge>
                    </div>
                    <p className="text-sm text-ink font-medium">14/03/2026</p>
                    <p className="text-[11px] text-verified mt-1">
                      Synthetic_Death_Certificate.pdf • {lang === 'hi' ? 'पृष्ठ 1' : 'Page 1'} • {lang === 'hi' ? 'टेक्स्ट लेयर' : 'Text layer'}
                    </p>
                  </div>

                  {/* Row 3: Capped ambiguous label requiring review */}
                  <div className="border border-review-border rounded-md p-3 bg-review-bg/65">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-medium text-ink">
                        {lang === 'hi' ? 'पिता का नाम (उत्तराधिकारी 1)' : "Father's Name (Heir 1)"}
                      </span>
                      <Badge tone="review">
                        <AlertCircle className="w-3 h-3" />
                        {lang === 'hi' ? 'समीक्षा (60%)' : 'Review (60%)'}
                      </Badge>
                    </div>
                    <p className="text-sm text-ink">Late Harishchandra Verma</p>
                    <p className="text-[11px] text-review mt-1">
                      {lang === 'hi'
                        ? 'साझा लेबल — पुष्टि आवश्यक (स्वतः लागू नहीं किया गया)'
                        : 'Shared label across fields — capped below auto-fill'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Three-Step Process */}
        <section id="how-it-works" className="border-t border-border bg-surface py-16">
          <div className="max-w-6xl mx-auto px-5">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-ink mb-2.5">
                {t('landing.steps.title')}
              </h2>
              <p className="text-sm md:text-base text-ink-secondary leading-relaxed">
                {t('landing.steps.subtitle')}
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {[
                {
                  icon: FileText,
                  title: t('landing.step1.title'),
                  desc: t('landing.step1.desc'),
                },
                {
                  icon: GitCompareArrows,
                  title: t('landing.step2.title'),
                  desc: t('landing.step2.desc'),
                },
                {
                  icon: FileCheck2,
                  title: t('landing.step3.title'),
                  desc: t('landing.step3.desc'),
                },
              ].map((step) => {
                const Icon = step.icon
                return (
                  <div
                    key={step.title}
                    className="border border-border rounded-lg p-6 bg-canvas/60"
                  >
                    <div className="w-9 h-9 rounded-md bg-accent-subtle border border-accent-border text-accent flex items-center justify-center mb-4">
                      <Icon className="w-4.5 h-4.5" />
                    </div>
                    <h3 className="text-base font-semibold text-ink mb-2">{step.title}</h3>
                    <p className="text-sm text-ink-secondary leading-relaxed">{step.desc}</p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="capabilities" className="border-t border-border py-16">
          <div className="max-w-6xl mx-auto px-5">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-ink mb-2.5">
                {t('landing.features.title')}
              </h2>
              <p className="text-sm md:text-base text-ink-secondary leading-relaxed">
                {t('landing.features.subtitle')}
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[
                { icon: ScanText, title: t('landing.feat.blank.title'), desc: t('landing.feat.blank.desc') },
                { icon: Layers, title: t('landing.feat.dedupe.title'), desc: t('landing.feat.dedupe.desc') },
                { icon: Sparkles, title: t('landing.feat.provenance.title'), desc: t('landing.feat.provenance.desc') },
                { icon: ShieldCheck, title: t('landing.feat.ambiguity.title'), desc: t('landing.feat.ambiguity.desc') },
                { icon: GitCompareArrows, title: t('landing.feat.conflict.title'), desc: t('landing.feat.conflict.desc') },
                { icon: FileCheck2, title: t('landing.feat.docx.title'), desc: t('landing.feat.docx.desc') },
              ].map((feat) => {
                const Icon = feat.icon
                return (
                  <div
                    key={feat.title}
                    className="bg-surface border border-border rounded-lg p-5 shadow-xs"
                  >
                    <Icon className="w-4.5 h-4.5 text-accent mb-3" />
                    <h3 className="text-[15px] font-semibold text-ink mb-1.5">{feat.title}</h3>
                    <p className="text-sm text-ink-secondary leading-relaxed">{feat.desc}</p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* Privacy-first Section */}
        <section id="privacy" className="border-t border-border bg-surface py-16">
          <div className="max-w-6xl mx-auto px-5">
            <div className="grid lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-verified bg-verified-bg border border-verified-border rounded-md px-2.5 py-1 mb-4">
                  <Lock className="w-3.5 h-3.5" />
                  {t('landing.nav.privacy')}
                </div>
                <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-ink mb-3">
                  {t('landing.privacy.title')}
                </h2>
                <p className="text-sm md:text-base text-ink-secondary leading-relaxed">
                  {t('landing.privacy.desc')}
                </p>
              </div>
              <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4">
                {[
                  t('landing.privacy.point1'),
                  t('landing.privacy.point2'),
                  t('landing.privacy.point3'),
                  t('landing.privacy.point4'),
                ].map((pt) => (
                  <div
                    key={pt}
                    className="flex items-start gap-2.5 border border-border rounded-lg p-4 bg-canvas/70"
                  >
                    <CheckCircle2 className="w-4 h-4 text-verified shrink-0 mt-0.5" />
                    <p className="text-sm text-ink-secondary leading-relaxed">{pt}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Supported Formats */}
        <section id="formats" className="border-t border-border py-16">
          <div className="max-w-6xl mx-auto px-5">
            <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-ink mb-8">
              {t('landing.formats.title')}
            </h2>

            <div className="grid md:grid-cols-3 gap-5">
              {[
                {
                  icon: FileSpreadsheet,
                  title: t('landing.formats.docx'),
                  desc: t('landing.formats.docxDesc'),
                  tag: 'In-place XML',
                },
                {
                  icon: FileText,
                  title: t('landing.formats.pdf'),
                  desc: t('landing.formats.pdfDesc'),
                  tag: 'PDF.js + OCR',
                },
                {
                  icon: FileImage,
                  title: t('landing.formats.image'),
                  desc: t('landing.formats.imageDesc'),
                  tag: 'EN + HI OCR',
                },
              ].map((fmt) => {
                const Icon = fmt.icon
                return (
                  <div
                    key={fmt.title}
                    className="bg-surface border border-border rounded-lg p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <Icon className="w-5 h-5 text-accent" />
                        <Badge tone="neutral">{fmt.tag}</Badge>
                      </div>
                      <h3 className="text-[15px] font-semibold text-ink mb-1.5">{fmt.title}</h3>
                      <p className="text-sm text-ink-secondary leading-relaxed">{fmt.desc}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* Honest Limitations & Legal Disclaimer */}
        <section className="border-t border-border bg-surface-subtle/60 py-12">
          <div className="max-w-6xl mx-auto px-5">
            <div className="bg-surface border border-border rounded-lg p-6 flex flex-col md:flex-row gap-4 md:items-start">
              <div className="w-9 h-9 rounded-md bg-review-bg border border-review-border text-review flex items-center justify-center shrink-0">
                <AlertCircle className="w-4.5 h-4.5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-ink mb-1.5">
                  {t('landing.disclaimer.title')}
                </h2>
                <p className="text-sm text-ink-secondary leading-relaxed max-w-4xl">
                  {t('landing.disclaimer.body')}
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-surface py-8">
        <div className="max-w-6xl mx-auto px-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <Logo subtitle={t('brand.tagline')} />
            <p className="text-xs text-ink-muted">{t('landing.footer.note')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-ink-secondary">
            <a href="#how-it-works" className="hover:text-ink transition-colors">
              {t('landing.footer.guideLink')}
            </a>
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="hover:text-ink transition-colors"
            >
              {t('landing.footer.privacyLink')}
            </button>
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="inline-flex items-center gap-1 hover:text-ink transition-colors"
            >
              <Globe className="w-3.5 h-3.5" />
              {lang === 'en' ? 'हिंदी' : 'English'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
