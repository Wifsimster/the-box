import { test as authTest, expect } from './fixtures/auth.fixture'

authTest.describe('Profile - avatar frames', () => {
    authTest.skip(({ isMobile }) => isMobile, 'both projects share one user')

    authTest('a won frame can be worn, survives a reload and can be taken off', async ({ authenticatedPage }) => {
        const page = authenticatedPage
        await page.goto('/fr/profile?tab=customize')

        const picker = page.getByTestId('avatar-frame-picker')
        const top100 = picker.getByRole('button', { name: /Top 100 · mai 2026/ })
        const none = picker.getByRole('button', { name: 'Sans cadre' })
        const headerFrame = page.locator('header .avatar-frame')

        await expect(top100).toBeVisible({ timeout: 15_000 })
        await expect(picker.getByRole('button', { name: /GeoGamers · avril 2026/ })).toBeVisible()

        await top100.click()
        await expect(top100).toHaveAttribute('aria-pressed', 'true')
        await expect(headerFrame).toHaveAttribute('data-frame', 'top100')
        await expect(top100).toBeEnabled()

        await page.reload()
        await expect(top100).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 })

        await none.click()
        await expect(none).toHaveAttribute('aria-pressed', 'true')
        await expect(headerFrame).toHaveCount(0)
    })

    authTest('a frame the player never won is refused', async ({ authenticatedPage }) => {
        const response = await authenticatedPage.request.post('/api/user/cosmetics/equip', {
            data: { itemKey: 'frame_top100_2020_01' },
        })
        expect(response.status()).toBe(403)
    })
})
