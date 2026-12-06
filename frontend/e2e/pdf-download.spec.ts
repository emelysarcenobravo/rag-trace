import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

/**
 * Downloading PDFs: accounts keep their uploads (in the fake Supabase
 * Storage, e2e/support/fake_supabase_auth.py), guests don't, and everyone can
 * download the samples.
 */

const REPORT_PDF = fileURLToPath(new URL('./fixtures/northwind-solar-report.pdf', import.meta.url))
const SAMPLE_PDF = fileURLToPath(
  new URL('../../backend/demo_documents/the-way-to-wealth.pdf', import.meta.url),
)

function documentRow(page: Page, filename: string) {
  return page
    .getByRole('list', { name: 'Documents' })
    .getByRole('listitem')
    .filter({ hasText: filename })
}

/** Clicks the row's Download button and returns the saved file's name and bytes. */
async function download(page: Page, filename: string) {
  const downloadStarted = page.waitForEvent('download')
  await documentRow(page, filename).getByRole('button', { name: `Download PDF of ${filename}` }).click()
  const file = await downloadStarted
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) }
}

test('an account downloads the exact PDF it uploaded', async ({ page }) => {
  await page.goto('/welcome')
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Email').fill(`downloads-${Date.now()}@example.com`)
  await page.getByLabel('Password').fill('long enough password')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Ask your documents' })).toBeVisible()

  await page.goto('/documents')
  await page.getByLabel('PDF file').setInputFiles(REPORT_PDF)
  await expect(documentRow(page, 'northwind-solar-report.pdf').getByText('Ready')).toBeVisible()

  const saved = await download(page, 'northwind-solar-report.pdf')

  expect(saved.name).toBe('northwind-solar-report.pdf')
  expect(saved.bytes.equals(await readFile(REPORT_PDF))).toBe(true)
})

test("guests can download the samples, but their own PDFs aren't kept", async ({ page }) => {
  await page.goto('/welcome')
  await page.getByRole('button', { name: 'Continue as guest' }).click()
  await expect(page.getByText('Guest', { exact: true })).toBeVisible()

  await page.goto('/documents')
  await page.getByLabel('PDF file').setInputFiles(REPORT_PDF)
  const ownRow = documentRow(page, 'northwind-solar-report.pdf')
  await expect(ownRow.getByText('Ready')).toBeVisible()
  await expect(ownRow.getByRole('button', { name: /Download PDF/ })).toHaveCount(0)

  const saved = await download(page, 'the-way-to-wealth.pdf')

  expect(saved.name).toBe('the-way-to-wealth.pdf')
  expect(saved.bytes.equals(await readFile(SAMPLE_PDF))).toBe(true)
})
