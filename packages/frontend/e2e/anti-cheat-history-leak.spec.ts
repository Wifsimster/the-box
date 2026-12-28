import { test, expect, type APIRequestContext } from '@playwright/test'

const PUBLIC_USERNAME = 'e2e_user'

async function routeMounted(request: APIRequestContext, path: string): Promise<boolean> {
    const r = await request.get(path, { failOnStatusCode: false })
    return r.status() !== 404 || (await r.text()).length > 0
}

test.describe('Anti-cheat — endGame rejects sessions with no progress', () => {
    test('POST /api/game/end on a freshly-started session returns 400 SESSION_HAS_NO_PROGRESS', async ({
        browser,
        request,
    }) => {
        if (!(await routeMounted(request, '/api/game/today'))) test.skip(true, 'game routes not mounted')

        const ctx = await browser.newContext()
        const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`
        const username = `np${stamp}`
        const signUpRes = await ctx.request.post('/api/auth/sign-up/email', {
            data: { email: `${username}@test.local`, password: 'SecurePass123!', name: username, username },
            headers: { Origin: 'http://localhost:5173' },
            failOnStatusCode: false,
        })
        expect(signUpRes.status(), `sign-up must succeed: ${await signUpRes.text()}`).toBe(200)

        const todayRes = await ctx.request.get('/api/game/today', { failOnStatusCode: false })
        expect(todayRes.status(), 'GET /api/game/today must succeed for an authenticated user').toBe(200)
        const todayBody = (await todayRes.json()) as {
            success: boolean
            data: { challengeId?: number; id?: number }
        }
        const challengeId = todayBody.data.challengeId ?? todayBody.data.id
        expect(challengeId, 'today response must include a challenge id').toBeTruthy()

        const startRes = await ctx.request.post(`/api/game/start/${challengeId}`, {
            failOnStatusCode: false,
        })
        expect(
            [200, 201].includes(startRes.status()),
            `start should succeed, got ${startRes.status()}`,
        ).toBe(true)
        const startBody = (await startRes.json()) as {
            success: boolean
            data: { sessionId: string }
        }
        const sessionId = startBody.data.sessionId
        expect(sessionId, 'start response must include sessionId').toBeTruthy()

        const endRes = await ctx.request.post('/api/game/end', {
            data: { sessionId },
            failOnStatusCode: false,
        })

        expect(
            endRes.status(),
            'endGame on a no-progress session must NOT succeed — unfoundGames would leak today\'s answers',
        ).toBe(400)
        const endBody = (await endRes.json()) as {
            success: boolean
            error?: { code?: string }
        }
        expect(endBody.success).toBe(false)
        expect(endBody.error?.code).toBe('SESSION_HAS_NO_PROGRESS')
        expect(endBody).not.toHaveProperty('data')

        await ctx.close()
    })
})

test.describe('Anti-cheat — public profile does not leak sessionId', () => {
    test('GET /api/user/public/:username recentSessions never includes sessionId', async ({
        browser,
        request,
    }) => {
        if (!(await routeMounted(request, `/api/user/public/${PUBLIC_USERNAME}`)))
            test.skip(true, 'public profile route not mounted')

        const ctx = await browser.newContext()
        const res = await ctx.request.get(`/api/user/public/${PUBLIC_USERNAME}`, {
            failOnStatusCode: false,
        })
        expect(res.status(), 'public profile must be reachable without auth').toBe(200)

        const body = (await res.json()) as {
            success: boolean
            data: { recentSessions?: Array<Record<string, unknown>> }
        }
        const recent = body.data.recentSessions ?? []

        for (const entry of recent) {
            expect(
                entry,
                'recentSessions entry must NOT expose sessionId — would allow pivot to /api/leaderboard/session/:id',
            ).not.toHaveProperty('sessionId')
        }

        await ctx.close()
    })
})

test.describe('Anti-cheat — Cache-Control no-store on session detail routes', () => {
    test('GET /api/leaderboard/session/:nonexistent responds with Cache-Control: no-store', async ({
        request,
    }) => {
        const res = await request.get('/api/leaderboard/session/00000000-0000-0000-0000-000000000000', {
            failOnStatusCode: false,
        })
        const cc = res.headers()['cache-control'] ?? ''
        expect(
            cc.includes('no-store'),
            `Cache-Control must include "no-store", got "${cc}"`,
        ).toBe(true)
    })

    test('GET /api/user/public/:username responds with Cache-Control: no-store', async ({
        request,
    }) => {
        const res = await request.get(`/api/user/public/${PUBLIC_USERNAME}`, {
            failOnStatusCode: false,
        })
        const cc = res.headers()['cache-control'] ?? ''
        expect(
            cc.includes('no-store'),
            `Cache-Control must include "no-store", got "${cc}"`,
        ).toBe(true)
    })
})
