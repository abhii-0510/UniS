# UniS — University Intelligence System

> **Smart Campus. Smarter Learning.**

UniS is a full-stack university attendance, academic governance, and analytics platform designed around real-time classroom verification and role-based campus workflows.

---

## Key Highlights & Features

- **Multi-Factor Attendance Verification**
  - **Dynamic Rotating QR Codes:** Time-limited cryptographic QR tokens issued per live session with replay protection.
  - **Server-Side GPS Geofencing:** Haversine distance verification against configured classroom coordinates and accuracy thresholds.
  - **Live Face Verification:** Browser-based front-camera capture with alignment/liveness checks, one-time biometric registration lock, and administrator-only reset/override.
- **Role-Based Portals**
  - **Student Portal:** Live check-in timeline, weekly timetable view, personal attendance analytics, subject breakdowns, and digital report cards.
  - **Faculty Portal:** One-click live session creation (QR, GPS, and Face verification modes), real-time attendance roster updates, and correction audit workflows.
  - **Admin Portal:** Department, program, semester, classroom, timetable conflict detection, user & biometric management, system telemetry, and integrity-verified exports.
  - **Guardian Portal:** Consent-gated ward attendance tracking and academic notifications.
- **Real-Time & Analytics Engine**
  - Live WebSocket (`Socket.IO`) updates for classroom attendance sessions and notifications.
  - Attendance risk indicators, trend forecasting, and multi-format report exports (`PDF`, `XLSX`, `CSV`, printable summaries).
  - Adaptive theme presets and glassmorphism interface.

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Leaflet, Recharts
- **Backend:** Node.js, Express, TypeScript, Socket.IO, MongoDB / Mongoose (with in-memory fallback)

---

## Quick Start

### Local Development
1. Install dependencies:
   ```bash
   npm run install:all
   ```
2. Configure environment variables using `.env.example` files inside `backend/` and `frontend/`.
3. Start development servers:
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```

### Production Build & Deploy
```bash
npm run build
npm start
```
A `render.yaml` blueprint and `Dockerfile` are included for single-service HTTPS cloud deployment.
