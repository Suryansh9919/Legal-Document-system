import type { AnswerEntry, DocumentAnalysis, FillReportEntry, Language } from './types'

export function buildFillReportEntries(
  analysis: DocumentAnalysis,
  effectiveAnswers: Record<string, AnswerEntry>,
  lang: Language = 'en'
): FillReportEntry[] {
  const entries: FillReportEntry[] = []
  for (const q of analysis.questions) {
    const ans = effectiveAnswers[q.id]
    if (!ans || !ans.value.trim()) continue
    entries.push({
      questionId: q.id,
      label: lang === 'hi' ? q.def.labelHi : q.def.labelEn,
      value: ans.value,
      origin: ans.origin,
      locationsCount: q.locations.length,
      pages: [...new Set(q.locations.map((l) => l.page))].sort((a, b) => a - b),
      sourceFileName: ans.provenance?.fileName,
      confidence: ans.provenance?.confidence,
    })
  }
  return entries
}

export function generateProcessingSummaryText(
  analysis: DocumentAnalysis,
  effectiveAnswers: Record<string, AnswerEntry>,
  lang: Language = 'en'
): string {
  const entries = buildFillReportEntries(analysis, effectiveAnswers, lang)
  const remaining = Math.max(0, analysis.questions.length - entries.length)

  const lines: string[] = [
    'PURTI — DOCUMENT PROCESSING SUMMARY',
    '===================================',
    `Generated: ${new Date().toISOString()}`,
    `Document: ${analysis.doc.fileName}`,
    `Format: ${analysis.doc.format.toUpperCase()}${analysis.doc.usedOcr ? ' (OCR applied)' : ' (Text layer)'}`,
    `Pages: ${analysis.stats.pages}${analysis.stats.pageCountEstimated ? ' (estimated)' : ''}`,
    `Analysis duration: ${analysis.durationMs} ms`,
    '',
    'OVERVIEW',
    '--------',
    `Total field instances detected: ${analysis.stats.fieldInstances}`,
    `Already printed values (preserved untouched): ${analysis.stats.printedValues}`,
    `Blank positions detected: ${analysis.stats.blankPositions}`,
    `  - Empty table cells: ${analysis.stats.emptyTableCells}`,
    `  - Unticked checkboxes: ${analysis.stats.checkboxes}`,
    `Repeated field occurrences merged: ${analysis.stats.repeatedMerged}`,
    `Unique questions created: ${analysis.stats.totalQuestions}`,
    `Answered / filled questions: ${entries.length}`,
    `Remaining unanswered questions: ${remaining}`,
    `Supporting documents attached: ${analysis.sources.length}`,
    `Open conflicts requiring review: ${analysis.conflicts.length}`,
    '',
    'SUPPORTING DOCUMENTS',
    '--------------------',
  ]

  if (analysis.sources.length === 0) {
    lines.push('None attached.')
  } else {
    for (const s of analysis.sources) {
      lines.push(
        `- ${s.fileName} (${s.kind}, ${s.fields.length} values extracted, avg confidence ${Math.round(
          s.avgConfidence * 100
        )}%)`
      )
    }
  }

  lines.push('', 'FILLED VALUES & PROVENANCE', '--------------------------')
  if (entries.length === 0) {
    lines.push('No answers entered yet.')
  } else {
    for (const entry of entries) {
      const originLabel =
        entry.origin === 'user'
          ? 'Entered by user'
          : entry.origin === 'auto'
            ? `Auto-matched from ${entry.sourceFileName} (${Math.round((entry.confidence ?? 0) * 100)}%)`
            : entry.origin === 'accepted-suggestion'
              ? `Accepted suggestion from ${entry.sourceFileName}`
              : `Resolved conflict from ${entry.sourceFileName}`
      lines.push(
        `- ${entry.label}: ${entry.value} [${originLabel}; pages ${entry.pages.join(', ')}; ${entry.locationsCount} location(s)]`
      )
    }
  }

  lines.push(
    '',
    'LIMITATIONS & NOTICE',
    '--------------------',
    'Purti is a client-side document assistance tool. It does not provide legal advice or establish legal eligibility.',
    'Please review all completed entries against original records before signing or submitting.'
  )

  return lines.join('\n')
}

export function generateFieldExtractionJson(
  analysis: DocumentAnalysis,
  effectiveAnswers: Record<string, AnswerEntry>
): string {
  return JSON.stringify(
    {
      schema: 'purti-extraction-report/v1',
      generatedAt: new Date().toISOString(),
      document: {
        fileName: analysis.doc.fileName,
        format: analysis.doc.format,
        pages: analysis.stats.pages,
        pageCountEstimated: analysis.stats.pageCountEstimated,
        usedOcr: analysis.doc.usedOcr,
        ocrConfidence: analysis.doc.ocrConfidence ?? null,
      },
      stats: analysis.stats,
      printedValues: analysis.printedValues.map((pv) => ({
        label: pv.label,
        value: pv.value,
        page: pv.page,
        sectionId: pv.sectionId,
      })),
      sources: analysis.sources.map((s) => ({
        fileName: s.fileName,
        kind: s.kind,
        avgConfidence: s.avgConfidence,
        usedOcr: s.usedOcr,
        extractedFields: s.fields.map((f) => ({
          label: f.label,
          value: f.value,
          page: f.page,
          confidence: f.confidence,
          via: f.via,
          snippet: f.snippet,
        })),
      })),
      answers: buildFillReportEntries(analysis, effectiveAnswers, 'en'),
      conflicts: analysis.conflicts.map((c) => ({
        field: c.fieldLabelEn,
        candidates: c.candidates.map((cand) => ({
          value: cand.value,
          source: cand.provenance.fileName,
          page: cand.provenance.page,
          score: cand.score,
        })),
      })),
    },
    null,
    2
  )
}
