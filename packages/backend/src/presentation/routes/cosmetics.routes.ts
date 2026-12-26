import { Router } from 'express'
import { z } from 'zod'
import { cosmeticsService } from '../../composition/services.js'
import { CosmeticsError, type CosmeticsErrorCode } from '../../domain/services/cosmetics.service.js'
import { authMiddleware } from '../middleware/auth.middleware.js'
import { validateBody, validateParams } from '../middleware/validation.middleware.js'

const router = Router()

const equipBodySchema = z.object({ itemKey: z.string().min(1).max(100) })

const slotParamsSchema = z.object({ slot: z.enum(['avatar_frame']) })

const ERROR_STATUS: Record<CosmeticsErrorCode, number> = {
  UNKNOWN_COSMETIC: 400,
  NOT_OWNED: 403,
}

router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store')
  next()
})

router.get('/', authMiddleware, async (req, res, next) => {
  try {
    res.json({ success: true, data: await cosmeticsService.getState(req.userId!) })
  } catch (error) {
    next(error)
  }
})

router.post('/equip', authMiddleware, validateBody(equipBodySchema), async (req, res, next) => {
  try {
    const { itemKey } = req.body as z.infer<typeof equipBodySchema>
    res.json({ success: true, data: await cosmeticsService.equip(req.userId!, itemKey) })
  } catch (error) {
    if (error instanceof CosmeticsError) {
      res.status(ERROR_STATUS[error.code]).json({
        success: false,
        error: { code: error.code, message: error.message },
      })
      return
    }
    next(error)
  }
})

router.delete('/:slot', authMiddleware, validateParams(slotParamsSchema), async (req, res, next) => {
  try {
    const { slot } = req.params as z.infer<typeof slotParamsSchema>
    await cosmeticsService.unequip(req.userId!, slot)
    res.json({ success: true, data: { slot, itemKey: null } })
  } catch (error) {
    next(error)
  }
})

export default router
