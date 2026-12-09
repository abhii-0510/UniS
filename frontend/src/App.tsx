import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { MotionConfig } from 'framer-motion'
import { AuthProvider } from './modules/auth/AuthContext'
import { NotificationProvider } from './modules/notifications/NotificationContext'
import { SystemConfigProvider } from './modules/system/SystemConfigContext'
import { ThemeProvider } from './modules/system/ThemeContext'
import { AppErrorBoundary } from './shared/ui/AppErrorBoundary'
import { AppRouter } from './app/router'

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ThemeProvider>
          <SystemConfigProvider>
            <AuthProvider>
              <NotificationProvider>
                <AppErrorBoundary>
                  <AppRouter />
                </AppErrorBoundary>
                <Toaster
                  position="top-right"
                  toastOptions={{
                    duration: 3500,
                    style: {
                      background: 'rgba(255, 255, 255, 0.88)',
                      backdropFilter: 'blur(16px)',
                      border: '1px solid rgba(255, 255, 255, 0.9)',
                      color: '#172033',
                      borderRadius: '16px',
                      fontSize: '13px',
                      fontWeight: 500,
                      boxShadow: '0 12px 32px rgba(15, 23, 42, 0.1)',
                    },
                  }}
                />
              </NotificationProvider>
            </AuthProvider>
          </SystemConfigProvider>
        </ThemeProvider>
      </BrowserRouter>
    </MotionConfig>
  )
}
