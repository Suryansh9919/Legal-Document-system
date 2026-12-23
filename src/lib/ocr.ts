export interface OcrProgressEvent {
  status: string
  progress: number
}

export interface OcrLineResult {
  text: string
  confidence: number
}

export interface OcrPageResult {
  text: string
  lines: OcrLineResult[]
  confidence: number
}

/**
 * Preprocess an image canvas (grayscale + subtle contrast stretching)
 * to improve Tesseract OCR accuracy on photographed or scanned paperwork.
 */
export function preprocessCanvasForOcr(source: HTMLCanvasElement): HTMLCanvasElement {
  const width = source.width
  const height = source.height
  const out = document.createElement('canvas')
  out.width = width
  out.height = height
  const ctx = out.getContext('2d')
  if (!ctx) return source

  ctx.drawImage(source, 0, 0)
  const imgData = ctx.getImageData(0, 0, width, height)
  const data = imgData.data

  let min = 255
  let max = 0
  const gray = new Uint8Array(width * height)
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])
    gray[p] = lum
    if (lum < min) min = lum
    if (lum > max) max = lum
  }

  const range = Math.max(1, max - min)
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    // Linear stretch + mild sharpening push toward crisp paper contrast
    const stretched = ((gray[p] - min) / range) * 255
    const contrasted = stretched > 195 ? 255 : stretched < 65 ? 0 : stretched
    data[i] = contrasted
    data[i + 1] = contrasted
    data[i + 2] = contrasted
  }

  ctx.putImageData(imgData, 0, 0)
  return out
}

/** Load an image file/bytes into a canvas scaled sensibly for OCR memory safety */
export async function imageBytesToCanvas(bytes: Uint8Array, mimeType: string, maxDim = 2200): Promise<HTMLCanvasElement> {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  const blob = new Blob([buffer], { type: mimeType })
  const url = URL.createObjectURL(blob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Could not decode the uploaded image file.'))
      el.src = url
    })

    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context is unavailable in this browser.')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Lazy-load Tesseract.js only when OCR is actually needed (scanned PDFs or images).
 * Never runs on initial page load.
 */
export async function runOcrOnCanvas(
  canvas: HTMLCanvasElement,
  options?: {
    languages?: string
    onProgress?: (event: OcrProgressEvent) => void
  }
): Promise<OcrPageResult> {
  const { createWorker } = await import('tesseract.js')
  const lang = options?.languages || 'eng+hin'
  const prepared = preprocessCanvasForOcr(canvas)

  const worker = await createWorker(lang, 1, {
    logger: (msg) => {
      if (options?.onProgress && typeof msg.progress === 'number') {
        options.onProgress({
          status: msg.status || 'Recognizing text',
          progress: msg.progress,
        })
      }
    },
  })

  try {
    const result = await worker.recognize(prepared)
    const rawText = result.data.text || ''
    const pageConfidence = Math.max(0, Math.min(1, (result.data.confidence || 0) / 100))

    const lines: OcrLineResult[] = rawText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => ({
        text: line,
        confidence: pageConfidence,
      }))

    return {
      text: rawText,
      lines,
      confidence: pageConfidence,
    }
  } finally {
    await worker.terminate()
  }
}
