import { expect, test } from '@playwright/test'

test.describe('Purti full user journey', () => {
  test('completes sample workflow from landing page to DOCX download and Hindi toggle', async ({ page }) => {
    const consoleErrors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })

    // 1. Landing page renders cleanly
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Less paperwork. More clarity.' })).toBeVisible()
    await expect(page.getByText('Your documents stay on this device.')).toBeVisible()
    await page.screenshot({ path: 'test-results/01-landing.png', fullPage: true })

    // 2. Enter workspace & load synthetic sample bank claim form
    await page.getByRole('button', { name: 'Start completing a document' }).click()
    await expect(page.getByRole('heading', { name: 'Start a document session' })).toBeVisible()
    await page.screenshot({ path: 'test-results/02-upload.png', fullPage: true })

    await page.getByRole('button', { name: 'Load sample' }).first().click()
    await expect(page.getByRole('heading', { name: 'Review what Purti found' })).toBeVisible()

    // 3. Attach 3 synthetic supporting documents and confirm auto-matches appear
    await page.getByRole('button', { name: 'Attach 3 sample supporting records' }).click()
    await expect(page.getByText('Synthetic_Death_Certificate.pdf').first()).toBeVisible()
    await expect(page.getByText('Synthetic_Bank_Passbook.pdf').first()).toBeVisible()
    await expect(page.getByText('Synthetic_Family_Register.pdf').first()).toBeVisible()
    await page.screenshot({ path: 'test-results/03-review.png', fullPage: false })

    // 4. Filter to High-confidence matches and verify provenance value
    await page.getByRole('button', { name: /High-confidence matches/ }).click()
    await expect(page.getByText('14/03/2026').first()).toBeVisible()

    // 5. Switch to Hindi and confirm interface translates
    await page.getByRole('button', { name: 'हिंदी', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'पूर्ति द्वारा पाए गए निष्कर्ष' })).toBeVisible()

    // 6. Navigate to Questionnaire in Hindi (verify Devanagari rendering)
    await page.getByRole('button', { name: 'प्रश्नावली पर जाएँ' }).click()
    await expect(page.getByRole('heading', { name: 'निर्देशित प्रश्नावली' })).toBeVisible()
    await page.screenshot({ path: 'test-results/04-questionnaire-hi.png', fullPage: false })

    // Switch back to English for remaining checks
    await page.getByRole('button', { name: 'EN', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Guided Questionnaire' })).toBeVisible()

    // 7. Navigate to Preview & download and verify DOCX download triggers
    await page.getByRole('button', { name: 'Review & download' }).first().click()
    await expect(page.getByRole('heading', { name: 'Preview & Download' })).toBeVisible()
    await page.screenshot({ path: 'test-results/05-preview.png', fullPage: false })

    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download completed DOCX' }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toContain('_completed.docx')

    // 8. Check Settings & privacy deletion flow
    await page.getByRole('button', { name: 'Settings & privacy' }).click()
    await expect(page.getByRole('heading', { name: 'Settings & Privacy' })).toBeVisible()
    await page.getByRole('button', { name: 'Clear all local documents' }).click()
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(page.getByText('All local sessions and stored document bytes have been deleted.')).toBeVisible()

    expect(consoleErrors).toEqual([])
  })

  test('rejects unsupported file upload with a clear error message', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Open Workspace' }).click()
    const input = page.locator('input[type="file"]').first()
    await input.setInputFiles({
      name: 'unsupported.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('plain text file'),
    })
    await expect(page.getByRole('alert')).toContainText('Unsupported file type')
  })

  test('moves focus to the next question on Enter and supports cross-section advance', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Start completing a document' }).click()
    await page.getByRole('button', { name: 'Load sample' }).nth(1).click()
    await expect(page.getByRole('heading', { name: 'Review what Purti found' })).toBeVisible()

    await page.getByRole('button', { name: 'Continue to questionnaire' }).click()
    await expect(page.getByRole('heading', { name: 'Guided Questionnaire' })).toBeVisible()

    // Section 1: Applicant Details (5 fields)
    const sectionHeading = page.locator('section h2')
    const initialSectionTitle = (await sectionHeading.textContent()) ?? ''
    const firstInput = page.locator('section input[type="text"], section input[type="tel"], section input[type="email"], section textarea, section select').first()
    const secondInput = page.locator('section input[type="text"], section input[type="tel"], section input[type="email"], section textarea, section select').nth(1)

    await firstInput.click()
    await firstInput.fill('Aarav Sharma')
    await firstInput.press('Enter')
    await expect(secondInput).toBeFocused()

    // Press Enter through remaining fields in Section 1 (Father's Name -> DOB -> Mobile -> Email -> Section 2 Address)
    await page.locator('section h2', { hasText: initialSectionTitle }).waitFor({ state: 'visible' })
    const sectionInputs = page.locator('section input[type="text"], section input[type="tel"], section input[type="email"], section textarea, section select')
    const section1Count = await sectionInputs.count()
    for (let i = 1; i < section1Count; i++) {
      await sectionInputs.nth(i).press('Enter')
    }
    await expect(sectionHeading).not.toHaveText(initialSectionTitle)

    // In Section 2 (Address & Contact), verify focus landed on Email first, then Enter moves to Address textarea
    const emailInput = page.locator('section input[type="email"]').first()
    await expect(emailInput).toBeFocused()
    await emailInput.fill('aarav@example.com')
    await emailInput.press('Enter')

    const textarea = page.locator('section textarea').first()
    await expect(textarea).toBeFocused()
    await textarea.fill('Line 1')
    await textarea.press('Shift+Enter')
    await textarea.type('Line 2')
    await expect(textarea).toBeFocused()
    await expect(textarea).toHaveValue('Line 1\nLine 2')

    // Plain Enter inside textarea advances to PIN Code
    await textarea.press('Enter')
    const pinInput = page.locator('section input[type="text"]').last()
    await expect(pinInput).toBeFocused()
  })
})
