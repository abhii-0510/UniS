import { Router } from 'express'
import { usersController } from '../controllers/users.controller'
import { authenticate, requireRole } from '../middleware/auth.middleware'

export const usersRouter = Router()

// Protected profile updates for the logged in user
usersRouter.put('/profile', authenticate, usersController.updateProfile)
usersRouter.put('/change-password', authenticate, usersController.changePassword)

// Admin user management CRUD operations
usersRouter.get('/', authenticate, requireRole('admin'), usersController.listUsers)
usersRouter.post('/', authenticate, requireRole('admin'), usersController.createUser)
usersRouter.get('/:id', authenticate, usersController.getUserById)
usersRouter.put('/:id', authenticate, requireRole('admin'), usersController.updateUser)
usersRouter.patch('/:id/status', authenticate, requireRole('admin'), usersController.toggleStatus)
usersRouter.delete('/:id', authenticate, requireRole('admin'), usersController.deleteUser)
