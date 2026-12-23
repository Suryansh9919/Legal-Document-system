# Purti — Legal Document Automation & Intelligent Form Completion

**Purti** ("completion") is a local-first, browser-based legal document automation platform built to help individuals, families, and clerical desks complete lengthy legal, banking, government, and administrative forms using information extracted from supporting records.

> **Disclaimer:** Purti is a document completion assistance tool, not a legal authority. It does not interpret law, verify document authenticity, or determine legal eligibility. Always review every completed value against original records before signing or submitting.

---

## 1. Key Features

- **Local-First Architecture:** Parsing, OCR, field matching, IndexedDB session persistence, and DOCX generation execute entirely inside the browser. No backend server, database, or cloud upload endpoint is required.
- **Six-Rule Blank Detection:** Identifies underscore runs (`______`), dotted leaders (`......`), empty table cells, unticked checkboxes (`☐`, `[ ]`), colon labels without values, and printed interrogatives — while preserving already printed values untouched.
- **Repeated Field Grouping:** Merges repeated occurrences of the same field so one answer fills every verified location, without blindly merging fields belonging to different people.
- **Supporting Document Extraction:** Extracts labeled values and self-identifying patterns (Aadhaar, PAN, IFSC, email, phone) from death certificates, bank passbooks, family registers, Aadhaar/PAN records, and address proofs.
- **Conservative Intelligent Matching:**
  - Weighted scoring across catalogue alias match (`0.55`), normalized token overlap (`0.25`), value-shape compatibility (`0.12`), and section/document-type alignment (`0.08`).
  - Shape mismatches are refused outright (`score = 0`).
  - Generic labels (`Name`, `Certificate Number`) and shared labels (`Father's Name`) are capped at `0.60` (below `AUTO_FILL_THRESHOLD = 0.74`) so they are surfaced for human review instead of auto-filled silently.
  - Conflicting values between supporting documents are surfaced side-by-side without choosing a winner silently.
  - Full provenance attached to every extracted match (filename, page, original snippet, reading method, confidence score).
- **Bilingual English & Hindi Interface:** Complete EN/HI translation dictionaries (`src/lib/i18n.ts`), Devanagari-safe normalization preserving vowel marks (so `पैन` and `पिन` never collide), and bundled local `Inter` + `Noto Sans Devanagari` fonts for crisp offline rendering.
- **In-Place DOCX Preservation:** Edits only targeted XML elements in the original DOCX ZIP archive via `fflate` + DOMParser, inheriting label run formatting and keeping every unedited ZIP entry byte-identical.
- **Honest PDF Handling:** Reads embedded PDF text layers via lazy-loaded PDF.js and falls back to lazy-loaded Tesseract.js OCR (`eng+hin`) for scanned pages. Outputs a clearly labeled DOCX reconstruction since exact in-place PDF layout preservation is not supported in browser-only mode.
- **Reports & Exports:** Download completed/reconstructed `.docx`, processing summary (`.txt`), and structured field extraction report (`.json`).
- **Privacy & Storage Controls:** IndexedDB storage for sessions, preferences, and file bytes (never storing sensitive document data in `localStorage`), configurable retention policy, storage usage estimate, individual session deletion, and one-click clear-all.
- **Progressive Web App (PWA):** Web app manifest, offline fallback page, install prompt banner, and version-aware service worker caching application shell assets only (never user-uploaded documents).

---

## 2. Technology Stack

| Layer | Technology |
| --- | --- |
| UI Framework | React 19, TypeScript |
| Build & Bundling | Vite 8, Tailwind CSS v4 |
| Icons & Typography | Lucide React, local `@fontsource/inter`, `@fontsource/noto-sans-devanagari` |
| DOCX Read / Write | `fflate` + browser XML DOM (in-place XML editing) |
| PDF Processing | `pdfjs-dist` (lazy-loaded with bundled local worker) |
| OCR Engine | `tesseract.js` (lazy-loaded with canvas preprocessing) |
| Validation | `zod` + custom field shape validators |
| Local Storage | IndexedDB (`purti_local_db`) |
| Unit / Integration Tests | Vitest + jsdom |
| End-to-End Tests | Playwright |
| Linting | oxlint |

---

## 3. Installation & Local Development

```bash
npm install
npm run dev
```

Open the printed local URL in your browser. All sample forms and supporting records inside the app use strictly **synthetic fictional data**.

---

## 4. Available Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite development server |
| `npm run typecheck` | Run TypeScript type check (`tsc -b`) |
| `npm run lint` | Run `oxlint` across source files |
| `npm test` | Run Vitest unit & integration test suite |
| `npm run test:e2e` | Run Playwright end-to-end tests |
| `npm run build` | Type-check and build production bundle to `dist/` |
| `npm run preview` | Preview the built production app locally |

---

## 5. Production Build & Deployment

Run:

```bash
npm run build
```

The output in `dist/` is a self-contained static site ready for:

- **Vercel:** Pre-configured via `vercel.json` (SPA rewrites + CSP and security headers).
- **Netlify:** Pre-configured via `netlify.toml` (build command, publish directory, SPA fallback, security headers).
- **Cloudflare Pages:** Pre-configured via `public/_redirects` and `public/_headers`. Build command: `npm run build`, output directory: `dist`.

Always deploy over **HTTPS** so the Service Worker, Web Crypto API, and IndexedDB behave consistently across browsers.

---

## 6. Privacy & Security Architecture

- Client-side file validation covering extensions, MIME types, file size caps (25 MB), and **magic-byte signature checks**.
- ZIP bomb & Zip Slip safeguards (entry count cap, uncompressed size cap, compression ratio cap, path traversal rejection).
- XML parsing guard rejecting `<!DOCTYPE>` and `<!ENTITY>` declarations to prevent XXE/entity expansion.
- Control-character sanitization and XML escaping for all extracted/inserted values.
- Strict Content Security Policy (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `'wasm-unsafe-eval'` for OCR WebAssembly).
- Zero console logging of extracted document contents and zero third-party analytics.

### Remaining Risks & Limitations

1. **Device security:** Local processing cannot protect against malware, compromised browser extensions, or unauthorized physical access to an unlocked device.
2. **Downloaded copies:** Generated DOCX files remain in your device's Downloads folder until you remove them.
3. **First-time OCR language data:** Running Tesseract.js OCR on scanned pages downloads `eng`/`hin` trained data on first use unless you self-host those `.traineddata` files locally. Document bytes themselves are never transmitted.
4. **Handwriting & scan quality:** OCR accuracy is designed for printed text and is weak on handwritten Devanagari or faint/skewed photographs.
5. **PDF layout preservation:** Exact visual preservation of arbitrary PDF forms is not possible purely client-side; Purti clearly labels PDF outputs as DOCX reconstructions.
6. **Domain vocabulary:** The default catalogue (`src/lib/vocabulary.ts`) focuses on Indian banking, legal heir, and Uttar Pradesh administrative forms. Replace `FIELD_CATALOGUE` and `FIELD_ALIASES` to adapt Purti to other jurisdictions or form types.

---

## 7. Project Structure

```
src/
  lib/
    types.ts           # Core domain contracts
    security.ts        # Magic bytes, ZIP limits, XXE guards, sanitization
    normalize.ts       # Devanagari-safe normalization & shape validators
    vocabulary.ts      # Configurable field catalogue, aliases & ambiguity map
    blanks.ts          # 6-rule blank detector & printed value extractor
    docx-reader.ts     # Safe DOCX parser with stable XML refs
    docx-writer.ts     # In-place DOCX XML editor (preserves unedited ZIP parts)
    docx-builder.ts    # OOXML builder for samples & PDF reconstructions
    pdf-reader.ts      # Lazy PDF.js reader with OCR fallback
    ocr.ts             # Lazy Tesseract.js OCR + canvas preprocessing
    doc-scraper.ts     # 4-layout supporting document extractor
    matcher.ts         # Weighted matching, safety caps & conflict detection
    analyze.ts         # Pure analysis & attach/recompute orchestrator
    pipeline.ts        # Unified file processing pipeline with progress events
    storage.ts         # IndexedDB session, file bytes & settings store
    samples.ts         # Synthetic sample forms & supporting records
    reports.ts         # Processing summary (.txt) & extraction report (.json)
    i18n.ts            # English & Hindi translation dictionaries
  components/
    ErrorBoundary.tsx
    Logo.tsx
    ui/                # Button, Badge, Card, Modal, ProgressBar
    landing/           # Public SaaS landing page
    workspace/         # Layout, Upload, AnalysisProgress, Review, Questionnaire, Preview, Settings, Help, InstallBanner, ProvenanceBadge
tests/
  unit/                # Vitest unit & integration tests
  e2e/                 # Playwright end-to-end tests
```
