import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ErrorBoundary } from './components/ErrorBoundary'
import { LandingPage } from './components/landing/LandingPage'
import { AnalysisProgress } from './components/workspace/AnalysisProgress'
import { HelpModal } from './components/workspace/HelpModal'
import { InstallBanner } from './components/workspace/InstallBanner'
import { PreviewView } from './components/workspace/PreviewView'
import { QuestionnaireView } from './components/workspace/QuestionnaireView'
import { ReviewView } from './components/workspace/ReviewView'
import { SettingsView } from './components/workspace/SettingsView'
import { UploadView } from './components/workspace/UploadView'
import { WorkspaceLayout } from './components/workspace/WorkspaceLayout'
import { attachSources, getEffectiveAnswers } from './lib/analyze'
import { I18nContext, translate, type TranslationKey } from './lib/i18n'
import {
  processPrimaryFormFile,
  processSupportingDocumentFile,
} from './lib/pipeline'
import {
  SAMPLE_FORMS,
  createSampleConflictSource,
  createSampleSupportingSources,
  type SampleFormFixture,
} from './lib/samples'
import {
  DEFAULT_SETTINGS,
  clearAllLocalData,
  deleteSessionRecord,
  enforceRetentionPolicy,
  getSessionFileBytes,
  listSessionRecords,
  loadAppSettings,
  saveAppSettings,
  saveSessionFileBytes,
  saveSessionRecord,
} from './lib/storage'
import type {
  AnswerEntry,
  AppSettings,
  AppView,
  CandidateMatch,
  DocumentAnalysis,
  Language,
  ProcessingProgress,
  Question,
  SessionRecord,
  SourceDoc,
  WorkspaceTab,
} from './lib/types'
import { makeId } from './lib/utils'

function PurtiApp() {
  const [view, setView] = useState<AppView>('landing')
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('upload')
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [sessions, setSessions] = useState<SessionRecord[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)

  // Current active document state
  const [baseAnalysis, setBaseAnalysis] = useState<DocumentAnalysis | null>(null)
  const [originalFileBytes, setOriginalFileBytes] = useState<Uint8Array | null>(null)
  const [sources, setSources] = useState<SourceDoc[]>([])
  const [userAnswers, setUserAnswers] = useState<Record<string, AnswerEntry>>({})
  const [rejectedCandidates, setRejectedCandidates] = useState<string[]>([])

  // Transient UI state
  const [processing, setProcessing] = useState<{ fileName: string; progress: ProcessingProgress } | null>(null)
  const [isAddingSupporting, setIsAddingSupporting] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const saveTimerRef = useRef<number | null>(null)

  // Load settings & sessions from IndexedDB on startup
  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const loadedSettings = await loadAppSettings()
        if (!active) return
        setSettings(loadedSettings)
        await enforceRetentionPolicy(loadedSettings.retentionDays)
        const list = await listSessionRecords()
        if (!active) return
        setSessions(list)
      } catch {
        // IndexedDB may be disabled in strict privacy modes; app still runs in memory.
      }
    })()
    return () => {
      active = false
    }
  }, [])

  // Keep <html lang="..."> synced with UI language
  useEffect(() => {
    document.documentElement.lang = settings.language
  }, [settings.language])

  const lang = settings.language
  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang]
  )

  const setLang = useCallback((nextLang: Language) => {
    setSettings((prev) => {
      const updated = { ...prev, language: nextLang }
      saveAppSettings(updated).catch(() => {})
      return updated
    })
  }, [])

  // Recompute full analysis deterministically from immutable baseAnalysis + sources + rejections
  const activeAnalysis = useMemo(() => {
    if (!baseAnalysis) return null
    return attachSources(baseAnalysis, sources, new Set(rejectedCandidates))
  }, [baseAnalysis, sources, rejectedCandidates])

  const effectiveAnswers = useMemo(() => {
    if (!activeAnalysis) return {}
    return getEffectiveAnswers(activeAnalysis, userAnswers)
  }, [activeAnalysis, userAnswers])

  const pendingReviewCount = useMemo(() => {
    if (!activeAnalysis) return 0
    return activeAnalysis.questions.filter(
      (q) =>
        !userAnswers[q.id]?.value &&
        (Boolean(q.conflict) || (!q.autoCandidate && q.suggestions.length > 0))
    ).length
  }, [activeAnalysis, userAnswers])

  const unansweredCount = useMemo(() => {
    if (!activeAnalysis) return 0
    return activeAnalysis.questions.filter((q) => !effectiveAnswers[q.id]?.value.trim()).length
  }, [activeAnalysis, effectiveAnswers])

  // Persist current session to IndexedDB (debounced)
  const persistSession = useCallback(
    (
      sessionId: string,
      nextBase: DocumentAnalysis,
      nextSources: SourceDoc[],
      nextAnswers: Record<string, AnswerEntry>,
      nextRejected: string[],
      nextTab: WorkspaceTab,
      hasBytes: boolean
    ) => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current)
      saveTimerRef.current = window.setTimeout(async () => {
        setSaveStatus('saving')
        const record: SessionRecord = {
          id: sessionId,
          title: nextBase.doc.fileName.replace(/\.[^.]+$/, ''),
          fileName: nextBase.doc.fileName,
          format: nextBase.doc.format,
          createdAt: nextBase.doc.parsedAt,
          updatedAt: Date.now(),
          activeTab: nextTab,
          language: lang,
          baseAnalysis: nextBase,
          sources: nextSources,
          answers: nextAnswers,
          rejectedCandidates: nextRejected,
          hasStoredBytes: hasBytes,
        }
        try {
          await saveSessionRecord(record)
          const list = await listSessionRecords()
          setSessions(list)
          setSaveStatus('saved')
        } catch {
          setSaveStatus('idle')
        }
      }, 220)
    },
    [lang]
  )

  useEffect(() => {
    if (!activeSessionId || !baseAnalysis) return
    persistSession(
      activeSessionId,
      baseAnalysis,
      sources,
      userAnswers,
      rejectedCandidates,
      activeTab,
      Boolean(originalFileBytes)
    )
  }, [
    activeSessionId,
    baseAnalysis,
    sources,
    userAnswers,
    rejectedCandidates,
    activeTab,
    originalFileBytes,
    persistSession,
  ])

  const ocrLanguages = settings.preferOcrHindiEnglish ? 'eng+hin' : 'eng'

  const startNewDocument = () => {
    setActiveSessionId(null)
    setBaseAnalysis(null)
    setOriginalFileBytes(null)
    setSources([])
    setUserAnswers({})
    setRejectedCandidates([])
    setUploadError(null)
    setActiveTab('upload')
    setView('workspace')
  }

  const ingestPrimaryFile = async (file: File) => {
    setView('workspace')
    setUploadError(null)
    setProcessing({
      fileName: file.name,
      progress: { stage: 'reading', percent: 5, detail: 'Validating file locally' },
    })

    try {
      const { bytes, analysis } = await processPrimaryFormFile(file, {
        ocrLanguages,
        onProgress: (progress) => setProcessing({ fileName: file.name, progress }),
      })
      const newSessionId = makeId('sess')
      try {
        await saveSessionFileBytes(newSessionId, bytes)
      } catch {
        // Continue in memory even if IndexedDB quota is constrained
      }

      setActiveSessionId(newSessionId)
      setOriginalFileBytes(bytes)
      setBaseAnalysis(analysis)
      setUserAnswers({})
      setRejectedCandidates([])
      // Keep any supporting documents already attached before uploading the form!
      setProcessing(null)
      setActiveTab('review')
    } catch (err) {
      setProcessing(null)
      setUploadError(err instanceof Error ? err.message : 'Could not read the selected file.')
      setActiveTab('upload')
    }
  }

  const loadSampleForm = async (sample: SampleFormFixture) => {
    const bytes = sample.buildBytes()
    const file = new File([bytes as BlobPart], sample.fileName, {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    })
    await ingestPrimaryFile(file)
  }

  const addSupportingFiles = async (files: File[]) => {
    setIsAddingSupporting(true)
    setUploadError(null)
    try {
      const parsed: SourceDoc[] = []
      const errors: string[] = []
      for (const file of files) {
        try {
          const src = await processSupportingDocumentFile(file, { ocrLanguages })
          parsed.push(src)
        } catch (err) {
          errors.push(`${file.name}: ${err instanceof Error ? err.message : 'Failed to parse.'}`)
        }
      }
      if (parsed.length > 0) {
        setSources((prev) => {
          const existingNames = new Set(prev.map((s) => `${s.fileName}:${s.sizeBytes}`))
          const fresh = parsed.filter((s) => !existingNames.has(`${s.fileName}:${s.sizeBytes}`))
          return [...prev, ...fresh]
        })
      }
      if (errors.length > 0) {
        setUploadError(errors.join(' '))
      }
    } finally {
      setIsAddingSupporting(false)
    }
  }

  const loadSampleSupportingSources = () => {
    const sampleDocs = createSampleSupportingSources()
    setSources((prev) => {
      const existingNames = new Set(prev.map((s) => s.fileName))
      return [...prev, ...sampleDocs.filter((s) => !existingNames.has(s.fileName))]
    })
  }

  const loadConflictSampleSource = () => {
    const conflictDoc = createSampleConflictSource()
    setSources((prev) => {
      if (prev.some((s) => s.fileName === conflictDoc.fileName)) return prev
      return [...prev, conflictDoc]
    })
  }

  const removeSource = (sourceId: string) => {
    setSources((prev) => prev.filter((s) => s.id !== sourceId))
  }

  const handleUpdateAnswer = (
    questionId: string,
    value: string,
    origin: AnswerEntry['origin'] = 'user',
    provenance?: AnswerEntry['provenance']
  ) => {
    setUserAnswers((prev) => ({
      ...prev,
      [questionId]: {
        value,
        origin,
        updatedAt: Date.now(),
        provenance,
      },
    }))
  }

  const handleAcceptCandidate = (
    question: Question,
    candidate: CandidateMatch,
    isConflict = false
  ) => {
    handleUpdateAnswer(
      question.id,
      candidate.value,
      isConflict ? 'resolved-conflict' : 'accepted-suggestion',
      candidate.provenance
    )
  }

  const handleRejectCandidate = (questionId: string, candidate: CandidateMatch) => {
    const key = `${questionId}::${candidate.provenance.sourceId}::${candidate.value}`
    setRejectedCandidates((prev) => (prev.includes(key) ? prev : [...prev, key]))
  }

  const handleSelectSession = async (sessionId: string) => {
    const found = sessions.find((s) => s.id === sessionId)
    if (!found) return
    setActiveSessionId(found.id)
    setBaseAnalysis(found.baseAnalysis)
    setSources(found.sources)
    setUserAnswers(found.answers)
    setRejectedCandidates(found.rejectedCandidates)
    setActiveTab(found.activeTab === 'settings' ? 'review' : found.activeTab)
    setUploadError(null)
    setView('workspace')
    try {
      const bytes = await getSessionFileBytes(found.id)
      setOriginalFileBytes(bytes ?? null)
    } catch {
      setOriginalFileBytes(null)
    }
  }

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await deleteSessionRecord(sessionId)
      const list = await listSessionRecords()
      setSessions(list)
    } catch {
      setSessions((prev) => prev.filter((s) => s.id !== sessionId))
    }
    if (activeSessionId === sessionId) {
      setActiveSessionId(null)
      setBaseAnalysis(null)
      setOriginalFileBytes(null)
      setSources([])
      setUserAnswers({})
      setRejectedCandidates([])
      setActiveTab('upload')
    }
  }

  const handleUpdateSettings = (next: AppSettings) => {
    setSettings(next)
    saveAppSettings(next).catch(() => {})
  }

  const handleClearAllData = async () => {
    try {
      await clearAllLocalData()
    } catch {
      // ignore if unavailable
    }
    setSessions([])
    setActiveSessionId(null)
    setBaseAnalysis(null)
    setOriginalFileBytes(null)
    setSources([])
    setUserAnswers({})
    setRejectedCandidates([])
    setSaveStatus('idle')
  }

  const i18nValue = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])

  return (
    <I18nContext.Provider value={i18nValue}>
      {view === 'landing' ? (
        <LandingPage
          onStartWorkspace={() => setView('workspace')}
          onTrySample={() => {
            loadSampleForm(SAMPLE_FORMS[0])
          }}
          onOpenPrivacy={() => {
            setActiveTab('settings')
            setView('workspace')
          }}
        />
      ) : (
        <WorkspaceLayout
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onGoHome={() => setView('landing')}
          onNewDocument={startNewDocument}
          onOpenHelp={() => setHelpOpen(true)}
          hasSession={Boolean(activeAnalysis)}
          pendingReviewCount={pendingReviewCount}
          unansweredCount={unansweredCount}
          sessions={sessions}
          activeSessionId={activeSessionId}
          onSelectSession={handleSelectSession}
          onDeleteSession={handleDeleteSession}
          saveStatus={saveStatus}
        >
          {processing ? (
            <AnalysisProgress fileName={processing.fileName} progress={processing.progress} />
          ) : activeTab === 'upload' ? (
            <UploadView
              currentFileName={activeAnalysis?.doc.fileName}
              currentFileSize={activeAnalysis?.doc.sizeBytes}
              currentFileFormat={activeAnalysis?.doc.format}
              sources={sources}
              errorMessage={uploadError}
              onClearError={() => setUploadError(null)}
              onSelectPrimaryFile={ingestPrimaryFile}
              onLoadSampleForm={loadSampleForm}
              onAddSupportingFiles={addSupportingFiles}
              onLoadSampleSources={loadSampleSupportingSources}
              onLoadConflictSource={loadConflictSampleSource}
              onRemoveSource={removeSource}
              onGoToReview={() => setActiveTab('review')}
              isAddingSupporting={isAddingSupporting}
            />
          ) : activeTab === 'review' && activeAnalysis ? (
            <ReviewView
              analysis={activeAnalysis}
              effectiveAnswers={effectiveAnswers}
              userAnswers={userAnswers}
              onAcceptCandidate={handleAcceptCandidate}
              onRejectCandidate={handleRejectCandidate}
              onAddSupportingFiles={addSupportingFiles}
              onRemoveSource={removeSource}
              onGoToQuestionnaire={() => setActiveTab('questionnaire')}
              onGoToPreview={() => setActiveTab('preview')}
              onLoadSampleSources={loadSampleSupportingSources}
            />
          ) : activeTab === 'questionnaire' && activeAnalysis ? (
            <QuestionnaireView
              analysis={activeAnalysis}
              effectiveAnswers={effectiveAnswers}
              userAnswers={userAnswers}
              onUpdateAnswer={handleUpdateAnswer}
              onRejectCandidate={handleRejectCandidate}
              onGoToPreview={() => setActiveTab('preview')}
            />
          ) : activeTab === 'preview' && activeAnalysis ? (
            <PreviewView
              analysis={activeAnalysis}
              effectiveAnswers={effectiveAnswers}
              originalFileBytes={originalFileBytes}
            />
          ) : (
            <SettingsView
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onClearAllData={handleClearAllData}
            />
          )}
        </WorkspaceLayout>
      )}

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      <InstallBanner />
    </I18nContext.Provider>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <PurtiApp />
    </ErrorBoundary>
  )
}
