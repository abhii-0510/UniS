import { Router } from 'express'
import { authController } from '../controllers/auth.controller'
import { authenticate } from '../middleware/auth.middleware'

export const authRouter = Router()

authRouter.post('/login', authController.login)
authRouter.post('/google', authController.googleAuth)
authRouter.post('/register', authController.register)
authRouter.get('/me', authenticate, authController.getMe)
authRouter.post('/forgot-password', authController.forgotPassword)
authRouter.post('/reset-password', authController.resetPassword)
authRouter.post('/logout', authController.logout)
