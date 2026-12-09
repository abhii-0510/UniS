/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          emerald: '#10B981',
          darkEmerald: '#047857',
          violet: '#7655E8',
          indigo: '#4F46E5',
          blue: '#3B82F6',
          bg: '#F5F7FA',
          card: 'rgba(255, 255, 255, 0.72)',
          textPrimary: '#172033',
          textSecondary: '#64748B',
          border: 'rgba(255, 255, 255, 0.8)',
          success: '#16A36A',
          warning: '#E9A23B',
          danger: '#E65362',
        },
        ai: {
          bg: '#F5F7FA',
          surface: '#ffffff',
          text: '#172033',
          muted: '#64748B',
          primary: '#10B981',
          emerald: '#10B981',
          violet: '#7655E8',
          indigo: '#4F46E5',
          blue: '#3B82F6',
          success: '#16A36A',
          warning: '#E9A23B',
          danger: '#E65362',
          border: 'rgba(226, 232, 240, 0.8)',
        }
      },
      borderRadius: {
        'ai': '16px',
        'glass': '14px',
        'pill': '9999px',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'xs': '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        '2xs': '0 1px 1px 0 rgba(0, 0, 0, 0.03)',
        'glass': '0 8px 32px 0 rgba(31, 38, 135, 0.06)',
        'glass-hover': '0 12px 36px 0 rgba(31, 38, 135, 0.10)',
        'card': '0 2px 12px -2px rgba(16, 185, 129, 0.05), 0 4px 20px -2px rgba(15, 23, 42, 0.04)',
        'card-hover': '0 12px 28px -4px rgba(16, 185, 129, 0.12), 0 8px 16px -4px rgba(15, 23, 42, 0.06)',
        'sidebar': '4px 0 24px 0 rgba(15, 23, 42, 0.03)',
        'pill': '0 2px 10px rgba(16, 185, 129, 0.2)',
      },
      backdropBlur: {
        'xs': '2px',
        'glass': '16px',
      }
    },
  },
  plugins: [],
}
