import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import './index.css'
import App from './App.tsx'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: '#fff',
            color: '#111936',
            border: '1px solid #e5eaf5',
            borderRadius: '12px',
            fontSize: '14px',
            fontFamily: 'Inter, sans-serif',
            boxShadow: '0 4px 16px rgba(79, 70, 229, 0.08)',
          },
          success: {
            iconTheme: { primary: '#059669', secondary: '#d1fae5' },
          },
          error: {
            iconTheme: { primary: '#e11d48', secondary: '#ffe4e6' },
          },
        }}
      />
    </QueryClientProvider>
  </StrictMode>,
)
