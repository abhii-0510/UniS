import { Router } from 'express'
import { login, logout, getMe } from './auth.controller'
import { requireAuth } from '../../shared/middleware/requireAuth'

export const authRouter = Router()

authRouter.post('/login', login)
authRouter.post('/logout', requireAuth, logout)
authRouter.get('/me', requireAuth, getMe)
