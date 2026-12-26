import { test, expect } from './fixtures/auth.fixture'

test('the rewards inbox opens once, stays reachable by assistive tech and gives focus back', async ({
    authenticatedPage: page,
}) => {
    const bell = page.getByRole('button', { name: /Open my rewards|Ouvrir mes récompenses/ })
    const inbox = page.getByRole('dialog', { name: /Your rewards|Tes récompenses/ })
    const panels = page.locator('[data-slot="sheet-content"]')

    await bell.click()
    await expect(inbox).toBeVisible()
    await expect(panels).toHaveCount(1)

    await page.keyboard.press('Escape')
    await expect(panels).toHaveCount(0)
    await expect(bell).toBeFocused()
})
