import { expect, test } from '@playwright/test'
import { fileURLToPath } from 'node:url'

/**
 * The complete RagTrace workflow in a real browser, against the real backend
 * and a throwaway database. Only Anthropic's API is replaced (by
 * e2e/support/fake_anthropic.py), so no API key or credits are used.
 */

const REPORT_PDF = fileURLToPath(new URL('./fixtures/northwind-solar-report.pdf', import.meta.url))
const NO_TEXT_PDF = fileURLToPath(new URL('./fixtures/no-text.pdf', import.meta.url))
const FAKE_ANTHROPIC_URL = 'http://127.0.0.1:8788'

interface FakeAnthropicRequest {
  path: string
  model: string
  used_dummy_key: boolean
  auth_headers: string[]
  has_source_1: boolean
}

// The tests share one database, so they run in order.
test.describe.configure({ mode: 'serial' })

/** Each test starts in a fresh browser, so begin a guest session (fake Supabase Auth). */
test.beforeEach(async ({ page }) => {
  await page.goto('/welcome')
  await page.getByRole('button', { name: 'Continue as guest' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Ask your documents' })).toBeVisible()
  await expect(page.getByText('Guest', { exact: true })).toBeVisible()
})

test('rejects a PDF without selectable text with the backend’s reason', async ({ page }) => {
  await page.goto('/documents')
  const list = page.getByRole('list', { name: 'Documents' })
  await expect(list.getByText('Sample')).toHaveCount(5)

  // Passes the browser's checks (it's a real PDF), so only the backend can reject it.
  await page.getByLabel('PDF file').setInputFiles(NO_TEXT_PDF)

  await expect(page.getByRole('alert')).toContainText(
    "Couldn't upload no-text.pdf. This PDF has no selectable text",
  )
  // The backend rejects it before saving anything.
  await expect(list.getByText('no-text.pdf')).toHaveCount(0)
})

test('upload a PDF, see it Ready, ask about it, and check the answer’s sources', async ({
  page,
  request,
}) => {
  // 1. Upload a PDF.
  await page.goto('/documents')
  await page.getByLabel('PDF file').setInputFiles(REPORT_PDF)

  // 2. Confirm it was processed. The backend reports the real page and passage counts.
  await expect(
    page.getByText('northwind-solar-report.pdf is ready to search: 2 pages, 2 passages.'),
  ).toBeVisible()
  const listItem = page
    .getByRole('list', { name: 'Documents' })
    .getByRole('listitem')
    .filter({ hasText: 'northwind-solar-report.pdf' })
  await expect(listItem.getByText('Ready')).toBeVisible()
  await expect(listItem.getByText('2 chunks')).toBeVisible()

  // 3. Ask a question about that document.
  await page.getByRole('link', { name: 'Ask about this document' }).click()
  await expect(page).toHaveURL(/\/ask$/)
  await expect(page.getByRole('combobox', { name: 'Search in' })).toHaveValue(/.+/)
  await expect(page.getByRole('combobox', { name: 'Search in' }).locator('option:checked')).toHaveText(
    'northwind-solar-report.pdf',
  )

  // Other tests also call the fake API, so count only this test's requests.
  const fakeApiCalls = async () =>
    (await (await request.get(`${FAKE_ANTHROPIC_URL}/__requests`)).json()) as FakeAnthropicRequest[]
  const callsBefore = (await fakeApiCalls()).length

  await page.getByRole('textbox', { name: 'Your question' }).fill('How much did revenue grow in 2025?')
  await page.keyboard.press('Enter')

  // 4. Receive an answer.
  const conversation = page.getByRole('log', { name: 'Conversation' })
  await expect(conversation.getByText('Searched in: northwind-solar-report.pdf')).toBeVisible()
  await expect(conversation).toContainText(
    "According to the document, in 2025, Northwind Solar's revenue grew 18 percent to 4.2 million dollars",
  )

  // 5. View the source citations: the passage really retrieved from the PDF.
  const sources = conversation.getByRole('region', { name: 'Sources' })
  await expect(sources).toContainText('1 cited passage')
  const card = sources.getByRole('listitem')
  await expect(card).toContainText('northwind-solar-report.pdf')
  await expect(card).toContainText('Page 1')
  await expect(card).toContainText(/\d+% match/)
  await expect(card.locator('blockquote')).toContainText('revenue grew 18 percent to 4.2 million dollars')
  await expect(card.locator('mark').filter({ hasText: /^revenue$/i }).first()).toBeVisible()

  // The [1] in the answer jumps to its citation card.
  await conversation.getByRole('link', { name: 'Source 1' }).click()
  await expect(page).toHaveURL(/#turn-1-source-1$/)

  // Every retrieved passage, marked cited or not.
  await conversation.getByText(/Show all \d retrieved passage/).click()
  await expect(conversation.getByText('Cited as [1]')).toBeVisible()

  // The backend used its real Claude code path, with the dummy key, and sent
  // the retrieved passage to the (fake) API.
  const calls = (await fakeApiCalls()).slice(callsBefore)
  expect(calls).toHaveLength(1)
  expect(calls[0]).toMatchObject({
    path: '/v1/messages',
    model: 'claude-e2e-fake',
    used_dummy_key: true,
    has_source_1: true,
  })
  // Exactly one credential was sent: the dummy key (header name depends on the SDK version).
  expect(calls[0].auth_headers).toHaveLength(1)

  // 6. The conversation is still there after visiting another page.
  await page.getByRole('link', { name: 'Documents', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Documents' })).toBeVisible()
  await page.getByRole('link', { name: 'Ask', exact: true }).click()
  await expect(page.getByText('How much did revenue grow in 2025?')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Sources' })).toBeVisible()
})


test("another guest can't see or search the first guest's document", async ({ page }) => {
  // A fresh browser and a new guest session (beforeEach). The Northwind report
  // uploaded by the previous test's guest is still in the database.
  await page.getByRole('link', { name: 'Documents', exact: true }).click()
  // They see the shared samples, but not the other guest's upload.
  await expect(page.getByRole('list', { name: 'Documents' }).getByText('Sample')).toHaveCount(5)
  await expect(page.getByText('northwind-solar-report.pdf')).toHaveCount(0)

  await page.getByRole('link', { name: 'Ask', exact: true }).click()
  await page.getByRole('textbox', { name: 'Your question' }).fill('How much did revenue grow in 2025?')
  await page.keyboard.press('Enter')

  // Only their documents and the samples are searched: the answer and its
  // sources never come from the other guest's report.
  const conversation = page.getByRole('log', { name: 'Conversation' })
  await expect(conversation.getByRole('region', { name: 'Sources' })).toBeVisible()
  await expect(conversation).not.toContainText('Northwind')
  await expect(conversation).not.toContainText('northwind-solar-report.pdf')
})
