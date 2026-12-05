import { expect, test } from '@playwright/test'

/**
 * Signing in, guests, and the demo, through the real @supabase/supabase-js
 * client against a local fake Supabase Auth (e2e/support/fake_supabase_auth.py).
 */

test('signed-out visitors land on the welcome page', async ({ page }) => {
  await page.goto('/documents')

  await expect(page).toHaveURL(/\/welcome$/)
  await expect(page.getByRole('button', { name: 'Try the demo' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Continue as guest' })).toBeVisible()
})

test('the demo is read-only until you switch to a guest workspace', async ({ page }) => {
  await page.goto('/welcome')
  await page.getByRole('button', { name: 'Try the demo' }).click()
  await expect(page.getByText('Demo', { exact: true })).toBeVisible()

  await page.getByRole('link', { name: 'Documents', exact: true }).click()
  await expect(page.getByText(/The demo is read-only/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Choose a PDF' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Upload your own PDFs' }).click()
  await expect(page.getByText('Guest', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Choose a PDF' })).toBeVisible()
})

test('create an account, sign out, and sign back in', async ({ page }) => {
  const email = `reader-${Date.now()}@example.com`

  await page.goto('/welcome')
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('long enough password')
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Ask your documents' })).toBeVisible()
  await expect(page.getByText(email)).toBeVisible()

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/welcome$/)

  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('wrong password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toHaveText('The email or password is incorrect.')

  await page.getByLabel('Password').fill('long enough password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText(email)).toBeVisible()
})

test('the session survives a page reload', async ({ page }) => {
  await page.goto('/welcome')
  await page.getByRole('button', { name: 'Continue as guest' }).click()
  await expect(page.getByText('Guest', { exact: true })).toBeVisible()

  await page.reload()

  await expect(page.getByRole('heading', { level: 1, name: 'Ask your documents' })).toBeVisible()
  await expect(page.getByText('Guest', { exact: true })).toBeVisible()
})
