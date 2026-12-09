import { Request, Response } from 'express'
import crypto from 'crypto'
import bcrypt from 'bcryptjs'
import { userService } from '../services/userService'
import { signToken } from '../utils/jwt'
import { AuthenticatedRequest } from '../middleware/auth.middleware'
import { auditService, extractRequestIp } from '../modules/audit/audit.service'
import { systemConfigService } from '../modules/adminOps/systemConfig.service'
import { GuardianModel } from '../models/Guardian.model'
import { guardianStore } from '../modules/guardian/guardian.store'
import { isDbConnected } from '../config/db'

const BCRYPT_ROUNDS = Math.min(12, Math.max(8, parseInt(process.env.BCRYPT_ROUNDS || '10', 10)))

// Single-use SHA-256 hashed recovery tokens with 15-minute TTL
const passwordResetTokens = new Map<string, { userId: string; expiresAt: number }>()

export const authController = {
  async login(req: Request, res: Response) {
    try {
      const { identifier, email, erpId, password, portal } = req.body
      const loginId = identifier || email || erpId
      const ipAddress = extractRequestIp(req)

      if (!loginId || !password) {
        return res.status(400).json({
          success: false,
          message: 'Please provide your Email, ERP ID, or Full Name, and Password.',
        })
      }

      const lookup = await userService.findForLogin(loginId, typeof portal === 'string' ? portal : undefined)
      if (lookup.ambiguous) {
        return res.status(409).json({
          success: false,
          message: 'Multiple accounts match that name. Please sign in with your ERP ID or University Email.',
        })
      }
      if (lookup.roleMismatch) {
        const portalLabel = lookup.roleMismatch.charAt(0).toUpperCase() + lookup.roleMismatch.slice(1)
        return res.status(403).json({
          success: false,
          message: `This account belongs to the ${portalLabel} portal. Please select the "${portalLabel}" tab to sign in.`,
        })
      }

      const user = lookup.user
      if (!user) {
        await auditService.log({
          actorId: String(loginId).slice(0, 80),
          actorRole: 'anonymous',
          actorName: String(loginId).slice(0, 80),
          action: 'LOGIN_FAILED',
          targetEntity: 'AuthSession',
          ipAddress,
          outcome: 'failure',
          reason: 'User not found for Email, ERP ID, or Name',
        })
        return res.status(401).json({
          success: false,
          message: 'Invalid credentials. No account found with this Email, ERP ID, or Name.',
        })
      }

      if (user.status === 'inactive' || user.status === 'suspended') {
        await auditService.log({
          actorId: user._id?.toString() || user.id,
          actorRole: user.role,
          actorName: user.name,
          action: 'LOGIN_FAILED',
          targetEntity: 'AuthSession',
          ipAddress,
          outcome: 'denied',
          reason: `Account is ${user.status}`,
        })
        return res.status(403).json({
          success: false,
          message: 'Your account is deactivated. Please contact your administrator.',
        })
      }

      const isMatch = await bcrypt.compare(password, user.passwordHash)
      if (!isMatch) {
        await auditService.log({
          actorId: user._id?.toString() || user.id,
          actorRole: user.role,
          actorName: user.name,
          action: 'LOGIN_FAILED',
          targetEntity: 'AuthSession',
          ipAddress,
          outcome: 'failure',
          reason: 'Incorrect password attempt',
        })
        return res.status(401).json({
          success: false,
          message: 'Invalid credentials. Incorrect password.',
        })
      }

      const userId = user._id?.toString() || user.id
      if (user.role === 'guardian') {
        const cfg = await systemConfigService.getConfig()
        if (!cfg.guardianPortalEnabled) {
          await auditService.log({
            actorId: userId,
            actorRole: 'guardian',
            actorName: user.name,
            action: 'LOGIN_FAILED',
            targetEntity: 'AuthSession',
            ipAddress,
            outcome: 'denied',
            reason: 'Guardian portal is disabled by university configuration',
          })
          return res.status(403).json({
            success: false,
            message: 'Guardian portal is currently disabled by university administration.',
          })
        }
      }
      const token = signToken({
        userId,
        erpId: user.erpId,
        email: user.email,
        role: user.role,
        name: user.name,
      })

      // Store in session if available
      if ((req as any).session) {
        ;(req as any).session.token = token
        ;(req as any).session.userId = userId
        ;(req as any).session.role = user.role
      }

      await auditService.log({
        actorId: userId,
        actorRole: user.role,
        actorName: user.name,
        action: 'LOGIN_SUCCESS',
        targetEntity: 'AuthSession',
        targetId: userId,
        ipAddress,
        outcome: 'success',
        reason: `Authenticated via ${user.erpId}`,
      })

      const sanitizedUser = { ...user }
      delete sanitizedUser.passwordHash
      delete (sanitizedUser as any).__v

      return res.json({
        success: true,
        message: 'Login successful',
        token,
        user: sanitizedUser,
      })
    } catch (err: any) {
      console.error('Login error:', err)
      return res.status(500).json({
        success: false,
        message: 'Server error during login.',
        error: process.env.NODE_ENV === 'production' ? undefined : err.message,
      })
    }
  },

  async register(req: Request, res: Response) {
    try {
      const { name, erpId, email, password, role = 'student', department, semester, phone, relationship, universityName, universityShortName } = req.body
      const ipAddress = extractRequestIp(req)

      if (!name || !erpId || !email || !password) {
        return res.status(400).json({
          success: false,
          message: 'Name, ERP ID, Email, and Password are required.',
        })
      }

      // Security rule: Never allow unrestricted public assignment of the Admin role.
      if (role === 'admin') {
        await auditService.log({
          actorId: String(email).slice(0, 80),
          actorRole: 'anonymous',
          action: 'ADMIN_REGISTRATION_BLOCKED',
          targetEntity: 'User',
          ipAddress,
          outcome: 'denied',
          reason: 'Attempted unauthorized admin self-registration',
        })
        return res.status(403).json({
          success: false,
          message: 'Registration as Administrator is restricted by university policy.',
        })
      }

      if (role === 'guardian') {
        const cfg = await systemConfigService.getConfig()
        if (!cfg.guardianPortalEnabled) {
          return res.status(403).json({
            success: false,
            message: 'Guardian portal registration is disabled by university administration.',
          })
        }
      }

      if (password.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Password must be at least 6 characters long.',
        })
      }

      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS)
      const cfgDefaults = await systemConfigService.getConfig().catch(() => null)
      const createdUser = await userService.createUser({
        name,
        erpId,
        email,
        passwordHash,
        role,
        universityName: typeof universityName === 'string' && universityName.trim() ? universityName.trim() : cfgDefaults?.universityName || '',
        universityShortName: typeof universityShortName === 'string' && universityShortName.trim() ? universityShortName.trim().toUpperCase() : cfgDefaults?.universityShortName || '',
        department,
        semester: Number(semester) || 1,
        phone,
      })

      const userId = createdUser._id?.toString() || createdUser.id

      if (role === 'guardian') {
        const guardianPayload = {
          _id: `grd-${userId}`,
          id: `grd-${userId}`,
          userId,
          fullName: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone || '',
          relationship: relationship || 'Parent / Guardian',
          verificationStatus: 'pending' as const,
          verifiedAt: null,
          verifiedBy: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        }
        if (isDbConnected()) {
          await GuardianModel.create({
            userId,
            fullName: guardianPayload.fullName,
            email: guardianPayload.email,
            phone: guardianPayload.phone,
            relationship: guardianPayload.relationship,
            verificationStatus: 'pending',
          }).catch(() => {})
        } else {
          guardianStore.guardians.push(guardianPayload)
        }
      }

      await auditService.log({
        actorId: userId,
        actorRole: createdUser.role,
        actorName: createdUser.name,
        action: role === 'guardian' ? 'GUARDIAN_REGISTERED' : 'USER_REGISTERED',
        targetEntity: 'User',
        targetId: userId,
        ipAddress,
        afterValue: { erpId: createdUser.erpId, role: createdUser.role, department: createdUser.department },
        outcome: 'success',
        reason: `Public registration for ${createdUser.erpId}`,
      })

      const token = signToken({
        userId,
        erpId: createdUser.erpId,
        email: createdUser.email,
        role: createdUser.role,
        name: createdUser.name,
      })

      return res.status(201).json({
        success: true,
        message: 'Registration successful! Welcome to UniS.',
        token,
        user: createdUser,
      })
    } catch (err: any) {
      console.error('Register error:', err)
      return res.status(400).json({
        success: false,
        message: err.message || 'Registration failed.',
      })
    }
  },

  async getMe(req: AuthenticatedRequest, res: Response) {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'Unauthorized' })
      }

      const user = await userService.findById(req.user.userId)
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' })
      }

      const sanitized = { ...user }
      delete sanitized.passwordHash
      return res.json({ success: true, user: sanitized })
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message })
    }
  },

  async forgotPassword(req: Request, res: Response) {
    const { identifier } = req.body
    if (!identifier) {
      return res.status(400).json({
        success: false,
        message: 'Please provide your registered Email or ERP ID.',
      })
    }

    const user = await userService.findByEmailOrErpId(identifier)
    let rawToken: string | null = null
    if (user) {
      rawToken = crypto.randomBytes(24).toString('hex')
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex')
      const uid = user._id?.toString() || user.id
      passwordResetTokens.set(tokenHash, { userId: uid, expiresAt: Date.now() + 15 * 60 * 1000 })

      await auditService.log({
        actorId: uid,
        actorRole: user.role,
        actorName: user.name,
        action: 'PASSWORD_RESET_REQUESTED',
        targetEntity: 'AuthSession',
        targetId: uid,
        ipAddress: extractRequestIp(req),
        outcome: 'success',
        reason: 'Issued single-use 15-minute password reset token',
      })
    }

    // Avoid user enumeration in public responses; never expose reset tokens in production
    return res.json({
      success: true,
      message:
        'If an account exists with this credential, recovery instructions have been processed per institutional mail policy.',
      ...(process.env.NODE_ENV !== 'production' ? { resetTokenPreview: rawToken } : {}),
    })
  },

  async resetPassword(req: Request, res: Response) {
    const { token, newPassword } = req.body
    if (!token || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Reset token and new password are required.',
      })
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters.',
      })
    }

    const tokenHash = crypto.createHash('sha256').update(String(token).trim()).digest('hex')
    const entry = passwordResetTokens.get(tokenHash)
    if (!entry || Date.now() > entry.expiresAt) {
      if (entry) passwordResetTokens.delete(tokenHash)
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired password reset token.',
      })
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS)
    const updated = await userService.updateUser(entry.userId, { passwordHash } as any)
    passwordResetTokens.delete(tokenHash)

    if (!updated) {
      return res.status(404).json({ success: false, message: 'User account no longer exists.' })
    }

    await auditService.log({
      actorId: entry.userId,
      actorRole: updated.role || 'user',
      actorName: updated.name,
      action: 'PASSWORD_RESET_COMPLETED',
      targetEntity: 'User',
      targetId: entry.userId,
      ipAddress: extractRequestIp(req),
      outcome: 'success',
      reason: 'Password updated via verified single-use recovery token',
    })

    return res.json({
      success: true,
      message: 'Password has been reset successfully. You may now log in.',
    })
  },

  async logout(req: Request, res: Response) {
    const sessionUserId = (req as any).session?.userId || (req as AuthenticatedRequest).user?.userId
    const sessionRole = (req as any).session?.role || (req as AuthenticatedRequest).user?.role
    if (sessionUserId) {
      await auditService.log({
        actorId: String(sessionUserId),
        actorRole: String(sessionRole || 'user'),
        action: 'LOGOUT',
        targetEntity: 'AuthSession',
        targetId: String(sessionUserId),
        ipAddress: extractRequestIp(req),
        outcome: 'success',
        reason: 'User session closed',
      })
    }
    if ((req as any).session) {
      ;(req as any).session.destroy(() => {})
    }
    return res.json({ success: true, message: 'Logged out successfully.' })
  },

  async googleAuth(req: Request, res: Response) {
    try {
      const { credential, accessToken, role = 'student', universityName, universityShortName } = req.body
      const ipAddress = extractRequestIp(req)
      const configuredClientId = (process.env.GOOGLE_CLIENT_ID || '').trim()

      if (!credential && !accessToken) {
        return res.status(400).json({
          success: false,
          message: 'Google authentication credential or access token is required.',
        })
      }

      let profile: { email?: string; email_verified?: boolean | string; name?: string; picture?: string; aud?: string } | null =
        null

      if (credential) {
        const verifyRes = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(String(credential))}`
        )
        if (!verifyRes.ok) {
          return res.status(401).json({
            success: false,
            message: 'Invalid or expired Google ID credential.',
          })
        }
        profile = (await verifyRes.json()) as any
        if (configuredClientId && profile?.aud !== configuredClientId) {
          return res.status(401).json({
            success: false,
            message: 'Google token audience does not match configured GOOGLE_CLIENT_ID.',
          })
        }
      } else if (accessToken) {
        const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${String(accessToken)}` },
        })
        if (!userInfoRes.ok) {
          return res.status(401).json({
            success: false,
            message: 'Invalid or expired Google OAuth access token.',
          })
        }
        profile = (await userInfoRes.json()) as any
      }

      const verifiedEmail = profile?.email?.trim().toLowerCase()
      const isEmailVerified = profile?.email_verified === true || profile?.email_verified === 'true'
      if (!verifiedEmail || !isEmailVerified) {
        return res.status(401).json({
          success: false,
          message: 'Google account email must be verified before signing in.',
        })
      }

      let user = await userService.findByEmailOrErpId(verifiedEmail)
      if (!user) {
        const safeRole = role === 'faculty' || role === 'guardian' ? role : 'student'
        if (safeRole === 'guardian') {
          const cfg = await systemConfigService.getConfig()
          if (!cfg.guardianPortalEnabled) {
            return res.status(403).json({
              success: false,
              message: 'Guardian portal registration is disabled by university administration.',
            })
          }
        }

        const cfgForPrefix = await systemConfigService.getConfig().catch(() => null)
        const chosenUniversityName =
          typeof universityName === 'string' && universityName.trim()
            ? universityName.trim()
            : cfgForPrefix?.universityName || ''
        const chosenShortName =
          typeof universityShortName === 'string' && universityShortName.trim()
            ? universityShortName.trim()
            : cfgForPrefix?.universityShortName || process.env.UNIVERSITY_SHORT_NAME || 'STU'
        const shortPrefix = chosenShortName
          .replace(/[^A-Z0-9]/gi, '')
          .slice(0, 6)
          .toUpperCase() || 'STU'
        const randomPassword = crypto.randomBytes(24).toString('hex')
        const passwordHash = await bcrypt.hash(randomPassword, BCRYPT_ROUNDS)
        const erpId = `${shortPrefix}-G${crypto.randomBytes(3).toString('hex').toUpperCase()}`
        const created = await userService.createUser({
          name: profile?.name?.trim() || verifiedEmail.split('@')[0],
          erpId,
          email: verifiedEmail,
          passwordHash,
          role: safeRole,
          universityName: chosenUniversityName,
          universityShortName: shortPrefix,
          department: safeRole === 'guardian' ? 'Guardian Portal' : 'Computer Science & Engineering',
          semester: safeRole === 'student' ? 1 : 0,
          profileImage: profile?.picture || undefined,
          status: 'active',
        })
        user = created

        const uid = user._id?.toString() || user.id
        if (safeRole === 'guardian') {
          const guardianPayload = {
            _id: `grd-${uid}`,
            id: `grd-${uid}`,
            userId: uid,
            fullName: user.name,
            email: verifiedEmail,
            phone: '',
            relationship: 'Parent / Guardian',
            verificationStatus: 'pending' as const,
            verifiedAt: null,
            verifiedBy: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          }
          if (isDbConnected()) {
            await GuardianModel.create(guardianPayload).catch(() => {})
          } else {
            guardianStore.guardians.push(guardianPayload)
          }
        }

        await auditService.log({
          actorId: uid,
          actorRole: user.role,
          actorName: user.name,
          action: 'USER_REGISTERED',
          targetEntity: 'User',
          targetId: uid,
          ipAddress,
          outcome: 'success',
          reason: 'Provisioned verified account via Google OAuth',
        })
      }

      if (user.status === 'inactive' || user.status === 'suspended') {
        return res.status(403).json({
          success: false,
          message: 'Your account is deactivated. Please contact your administrator.',
        })
      }

      const userId = user._id?.toString() || user.id
      if (user.role === 'guardian') {
        const cfg = await systemConfigService.getConfig()
        if (!cfg.guardianPortalEnabled) {
          return res.status(403).json({
            success: false,
            message: 'Guardian portal is currently disabled by university administration.',
          })
        }
      }

      const token = signToken({
        userId,
        erpId: user.erpId,
        email: user.email,
        role: user.role,
        name: user.name,
      })

      if ((req as any).session) {
        ;(req as any).session.token = token
        ;(req as any).session.userId = userId
        ;(req as any).session.role = user.role
      }

      await auditService.log({
        actorId: userId,
        actorRole: user.role,
        actorName: user.name,
        action: 'LOGIN_SUCCESS',
        targetEntity: 'AuthSession',
        targetId: userId,
        ipAddress,
        outcome: 'success',
        reason: 'Authenticated via Google OAuth',
      })

      const userResponse = { ...user }
      delete userResponse.passwordHash

      return res.json({
        success: true,
        message: 'Signed in with Google successfully',
        token,
        user: userResponse,
      })
    } catch (err: any) {
      console.error('Google auth error:', err)
      return res.status(500).json({
        success: false,
        message: err.message || 'Google authentication failed.',
      })
    }
  },
}
