import { healthService } from '../services/health.service.js'
import { asyncHandler } from '../utils/async-handler.js'
import { sendSuccess } from '../utils/response.js'

export const getHealth = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store')
  sendSuccess(res, healthService.getHealth())
})
