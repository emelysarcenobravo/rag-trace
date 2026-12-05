import { expect, test } from '@playwright/test'

/** The demo: public-domain samples with credits, and suggested questions that work. */

test('demo visitors see credited samples and can ask a suggested question', async ({ page }) => {
  await page.goto('/welcome')
  await page.getByRole('button', { name: 'Try the demo' }).click()
  await expect(page.getByText('Demo', { exact: true })).toBeVisible()

  // Documents: five samples, each credited with its public-domain source.
  await page.getByRole('link', { name: 'Documents', exact: true }).click()
  const magi = page
    .getByRole('list', { name: 'Documents' })
    .getByRole('listitem')
    .filter({ hasText: 'the-gift-of-the-magi.pdf' })
  await expect(magi.getByText('Sample')).toBeVisible()
  await expect(magi.getByText('Ready')).toBeVisible()
  await expect(magi).toContainText('The Gift of the Magi by O. Henry')
  await expect(magi).toContainText('Public domain')
  await expect(magi.getByRole('link', { name: /Source/ })).toHaveAttribute(
    'href',
    'https://www.gutenberg.org/ebooks/2776',
  )

  // Ask: a suggested question fills the box and selects its sample.
  await page.getByRole('link', { name: 'Ask', exact: true }).click()
  await page
    .getByRole('button', { name: "What does Della sell to buy Jim's present? · The Gift of the Magi" })
    .click()
  await expect(page.getByRole('combobox', { name: 'Search in' }).locator('option:checked')).toHaveText(
    'The Gift of the Magi (sample)',
  )
  await page.getByRole('button', { name: 'Ask', exact: true }).click()

  // The answer cites a passage retrieved from that sample only.
  const conversation = page.getByRole('log', { name: 'Conversation' })
  await expect(conversation.getByText('Searched in: the-gift-of-the-magi.pdf')).toBeVisible()
  const sources = conversation.getByRole('region', { name: 'Sources' })
  await expect(sources.getByRole('listitem').first()).toContainText('the-gift-of-the-magi.pdf')
  await expect(sources).not.toContainText('to-build-a-fire.pdf')
})
