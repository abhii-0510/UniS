# UniS – University Intelligence System
**Tagline:** Smart Campus. Smarter Learning.  
**Institutional Context:** Dev Bhoomi Uttarakhand University (DBUU), Dehradun, Uttarakhand  
**Release:** Phase 7 — Final Integration, UI Polish, Testing & Launch

---

## 1. Project Overview

**UniS (University Intelligence System)** is a full-stack smart campus, academic operations, verified attendance, predictive analytics, communication, and institutional governance platform built for university scale. Across seven progressive engineering phases, UniS unifies authentication, RBAC portals (`admin`, `faculty`/`employee`, `student`, `guardian`), academic structure management, conflict-free timetabling, Haversine GPS geofencing + rotating cryptographic QR attendance verification, real-time Socket.IO live monitoring, explainable rule-based risk stratification and trajectory forecasting, multi-channel notifications, automated reporting (`PDF`, `XLSX`, `CSV`, `HTML`), append-only security auditing, and operational backup/restore workflows.

---

## 2. Problem Statement

Conventional university attendance and academic monitoring workflows rely on manual paper sheets, static codes vulnerable to proxy sharing, fragmented Excel reports, delayed shortage alerts, and unverified third-party portals. This results in:
1. Attendance proxy abuse without proximity or rotating cryptographic checks.
2. Zero real-time visibility for faculty during active lectures and slow end-of-semester shortage interventions for students.
3. Timetable clashes across shared classrooms, labs, sections, and faculty members.
4. Lack of centralized audit logs, standardized multi-format compliance reporting, and consent-gated guardian visibility.

---

## 3. Objectives

- Deliver role-isolated, secure web portals for Administrators, Faculty, Students, and Guardians within a cohesive light glassmorphism UI.
- Enforce conflict-free academic scheduling (faculty, room, and section collision checks).
- Provide dual-factor digital classroom attendance verification using server-side Haversine GPS geofencing and 30-second rotating SHA-256 QR tokens with single-use anti-replay protection.
- Surface explainable, zero-fabrication AI attendance risk scoring, deterministic what-if simulation, weekday absenteeism trends, and grounded Copilot queries.
- Enable real-time Socket.IO alerts, targeted institutional announcements, preference/quiet-hour controls, and scheduled reminders.
- Support branded institutional exports (`PDF`, `XLSX`, `CSV`, `HTML`), immutable audit logs, SHA-256 snapshot backups, and a pre-seeded demonstration workspace.

---

## 4. Scope

- **In Scope:** User & RBAC identity management; DBUU departments, programs, academic years, semesters, subjects, enrollments, geofenced classrooms, and master timetables; live lecture attendance sessions with manual override & student correction workflows; rule-based risk classification & deterministic simulation; real-time + scheduled notifications; advanced multi-format reporting; consent-gated guardian portal; system health, background job scheduling, and snapshot backup/restore; pre-seeded local demo dataset.
- **Explicit Out-of-Scope / Boundaries:** Examination marks, grades, CGPA, fee billing, and LMS quizzes (Student Report Card displays an explicit examination separation notice); external hardware biometric/NFC integration; unconfigured live email/SMS/push delivery without institutional SMTP/VAPID/webhook credentials.

---

## 5. System Architecture & Technology Stack

```mermaid
flowchart LR
  Client["React 18 + Vite + Tailwind CSS + Framer Motion"] -->|"HTTPS / REST JSON (JWT Bearer)"| API["Express.js API Gateway (/api/* & /api/v1/*)"]
  Client -->|"Socket.IO WebSocket (JWT Auth)"| RT["Real-Time Engine (Attendance & Notification Rooms)"]
  API --> Auth["RBAC + Helmet + Rate Limit + Strict CORS"]
  Auth --> Services["Modular Domain Services"]
  Services --> Att["Geofence Haversine + Rotating SHA-256 QR"]
  Services --> AI["Explainable Rule Engine & Grounded Copilot"]
  Services --> Rep["PDFKit + ExcelJS + CSV/HTML Exporters"]
  Services --> Notif["Multi-Channel Dispatcher (In-App, SMTP, Web Push, Webhook)"]
  Services --> Audit["Append-Only Audit Trail & Redaction"]
  Services --> DB["MongoDB (Mongoose Schemas + Indexes) / Hybrid In-Memory Fallback"]
```

### Technology Stack
| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS, React Router DOM, Lucide React, Recharts, Framer Motion, React Hot Toast, Axios |
| **Mapping & QR** | Leaflet / OpenStreetMap classroom geofence preview, HTML5 QR scanning & dynamic QR rendering |
| **Backend** | Node.js, Express.js, TypeScript, Socket.IO, Mongoose, JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, `helmet`, `express-rate-limit` |
| **Reporting & Messaging** | `pdfkit`, `exceljs`, `nodemailer`, `web-push`, custom webhook SMS dispatcher |
| **Database & Persistence** | MongoDB (with compound, unique, and TTL indexes) + Hybrid in-memory development fallback |
| **QA & Tooling** | Vitest, Testing Library (React + JSDOM), TypeScript compiler (`tsc`) |

---

## 6. Database Architecture & Diagrams

### 6.1 Entity Relationship (ER) Diagram

```mermaid
erDiagram
  USER ||--o{ ENROLLMENT : "enrolls (student)"
  DEPARTMENT ||--o{ PROGRAM : "contains"
  PROGRAM ||--o{ SUBJECT : "offers"
  DEPARTMENT ||--o{ SUBJECT : "manages"
  USER ||--o{ SUBJECT : "teaches (faculty)"
  ACADEMIC_YEAR ||--o{ SEMESTER : "spans"
  CLASSROOM ||--o{ TIMETABLE_ENTRY : "hosts"
  SUBJECT ||--o{ TIMETABLE_ENTRY : "scheduled in"
  USER ||--o{ TIMETABLE_ENTRY : "assigned faculty"
  SUBJECT ||--o{ ATTENDANCE_SESSION : "conducted for"
  CLASSROOM ||--o{ ATTENDANCE_SESSION : "geofenced at"
  ATTENDANCE_SESSION ||--o{ QR_TOKEN : "rotates"
  ATTENDANCE_SESSION ||--o{ ATTENDANCE_RECORD : "records"
  USER ||--o{ ATTENDANCE_RECORD : "belongs to student"
  ATTENDANCE_SESSION ||--o{ CORRECTION_REQUEST : "requests review"
  USER ||--o{ NOTIFICATION : "receives"
  USER ||--o{ STUDENT_RISK_ASSESSMENT : "evaluated by AI"
  USER ||--o{ GUARDIAN_STUDENT_LINK : "consents (student/guardian)"
  USER ||--o{ AUDIT_LOG : "actor logs"
  REPORT_CONFIG ||--o{ GENERATED_REPORT : "produces"
```

### 6.2 Data Flow Diagram — Level 0 (Context)

```mermaid
flowchart LR
  Admin["Administrator"] -->|"Manage Governance, Config, Audits & Backups"| UniS["UniS Platform"]
  Faculty["Faculty Member"] -->|"Open Lecture, Rotate QR, Correct Attendance, Notify Class"| UniS
  Student["Student"] -->|"Submit GPS + QR Check-In, View Risk & Report Card, Grant Consent"| UniS
  Guardian["Guardian"] -->|"Request Link, View Authorized Ward Attendance & Announcements"| UniS
  UniS -->|"Real-Time Alerts, Risk Forecasts, PDF/XLSX Reports & Verification Status"| Admin
  UniS -->|"Live Rosters, Class Metrics & Correction Queues"| Faculty
  UniS -->|"Timetable, Attendance Status, Notifications & Simulator"| Student
  UniS -->|"Read-Only Consented Attendance & Timetable"| Guardian
```

### 6.3 Data Flow Diagram — Level 1 (Core Processing)

```mermaid
flowchart TD
  Req["Authenticated Client Request"] --> AuthMW["1.0 JWT & RBAC Guard"]
  AuthMW --> AcadProc["2.0 Academic & Timetable Conflict Engine"]
  AuthMW --> SmartAtt["3.0 Smart Attendance Engine (Haversine + Rotating SHA-256 QR)"]
  AuthMW --> AIProc["4.0 Predictive Risk & Grounded Copilot Engine"]
  AuthMW --> CommProc["5.0 Notification & Preference Dispatcher"]
  AuthMW --> RepProc["6.0 Report & Audit Export Pipeline"]

  AcadProc --> Store[("MongoDB / Hybrid Collections")]
  SmartAtt --> Store
  SmartAtt -->|"Socket.IO Events"| RTBus["Real-Time Rooms"]
  SmartAtt -->|"Attendance Trigger"| CommProc
  SmartAtt -->|"Immutable Entry"| AuditStore[("Append-Only AuditLog")]
  AIProc --> Store
  CommProc --> Store
  RepProc --> Store
```

### 6.4 Use Case Diagram (Role Capabilities)

```mermaid
flowchart LR
  Admin(["Administrator"]) --> UC1["Manage Users, Departments, Programs & Subjects"]
  Admin --> UC2["Configure Geofenced Classrooms & Timetable"]
  Admin --> UC3["Review AI Analytics & Risk Interventions"]
  Admin --> UC4["Approve Guardian Verifications & Audit Logs"]
  Admin --> UC5["Run Backups, Consistency Checks & System Health"]

  Faculty(["Faculty"]) --> UC6["Start / Pause / End Smart Attendance Session"]
  Faculty --> UC7["Project Rotating QR & Monitor Live Scans"]
  Faculty --> UC8["Resolve Student Corrections & Manual Marks"]
  Faculty --> UC9["Send Class Announcements & View Reports"]

  Student(["Student"]) --> UC10["Mark Attendance via GPS Geofence + Dynamic QR"]
  Student --> UC11["Check Weekly Timetable & Subject Percentages"]
  Student --> UC12["Run What-If Simulator & Grounded Copilot"]
  Student --> UC13["Grant / Revoke Guardian Link Consent"]

  Guardian(["Guardian"]) --> UC14["Submit Exact-Match Ward Link Request"]
  Guardian --> UC15["View Consented Ward Attendance & Timetable"]
```

---

## 7. Core Module Architecture (`phases 1–7`)

1. **Identity, RBAC & Security (`auth`, `users`, `middleware`):** JWT bearer signing (`HS256`), bcrypt hashing, single-use SHA-256 15-minute password reset tokens, account status toggles, horizontal IDOR protections on `GET /api/v1/users/:id`, production secret assertions (`JWT_SECRET`, `SESSION_SECRET`), Helmet headers, strict CORS allowlisting, and rate limiters.
2. **University & Timetable Management (`departments`, `programs`, `academic-years`, `semesters`, `subjects`, `classrooms`, `enrollments`, `timetable`):** CRUD + real-time schedule clash validation across classroom, faculty, and section.
3. **Smart Attendance Engine (`modules/attendance/`):** Server-side Haversine (`R = 6371000m`), GPS accuracy threshold validation, timestamp freshness checks, 30-second rotating SHA-256 QR codes, single-use pass tokens (`qrPassToken`), anti-proxy heuristics, manual corrections with mandatory reasons, and Socket.IO room authorization.
4. **AI Analytics & Predictive Intelligence (`modules/analytics/`, `modules/ai/`):** University KPI aggregations, `baseline-rule-v1.0` risk classifier, deterministic scenario projection (`attend_all`, `miss_next`, `miss_n`, `target_rate`), pattern detection (weekday & consecutive misses), grounded UniS Copilot, and isolated temporal holdout evaluation.
5. **Notifications & Communication (`modules/notifications/`):** Socket.IO live bell updates, categorized notifications, announcements with acknowledgements, user channel preferences + quiet hours, background reminder scheduling, and delivery tracking logs.
6. **Reporting, Guardian Portal & System Ops (`modules/reporting/`, `modules/audit/`, `modules/guardian/`, `modules/systemOps/`):** PDF (`pdfkit`), multi-sheet XLSX (`exceljs`), CSV, Printable HTML exports; Student Report Cards; consent + verification Guardian Portal; immutable redacted Audit Logs; System Health snapshots, Background Job runner, and SHA-256 Backup & Restore.
7. **Phase 7 Hardening & Polish:** Live API replacement across Admin/Faculty/Student dashboards & timetables, explicit error-retry UX, debounced searches (`useDebounce`), HTTP timeout & offline error normalization, GPS/QR limitation notices, compound MongoDB query indexes, and interactive 17-step Demo Walkthrough.

---

## 8. Verified API Reference (`backend/src/index.ts`)

| Domain | Mount Path(s) | Key Endpoints |
| :--- | :--- | :--- |
| **Health** | `/health`, `/api/v1/health` | `GET /health` |
| **Auth** | `/api/v1/auth` | `POST /login`, `POST /register`, `GET /me`, `POST /forgot-password`, `POST /reset-password`, `POST /logout` |
| **Users & Stats** | `/api/v1/users`, `/api/v1/stats` | `GET/POST /users`, `GET/PUT/DELETE /users/:id`, `GET /stats/admin`, `GET /stats/faculty`, `GET /stats/student` |
| **Academics** | `/api/v1/departments`, `/programs`, `/academic-years`, `/semesters`, `/subjects`, `/classrooms`, `/enrollments`, `/timetable`, `/university`, `/faculty` | Standard REST CRUD, `/timetable/check-conflicts`, `/timetable/my`, `/university/overview` |
| **Smart Attendance** | `/api/attendance/*`, `/api/v1/attendance/*` | `POST /sessions`, `POST /sessions/:id/{start,pause,resume,end}`, `GET /sessions/:id/qr`, `POST /verify-location`, `POST /verify-qr`, `POST /mark`, `POST /manual-mark`, `PATCH /records/:id/correction`, `GET /my-records`, `GET /faculty/history`, `/correction-requests` |
| **Analytics & AI** | `/api/analytics/*`, `/api/ai/*` | `GET /analytics/overview`, `GET /ai/risk-students`, `GET /ai/student-risk/:id`, `POST /ai/simulate-attendance`, `POST /ai/chat`, `GET /ai/model-status` |
| **Notifications** | `/api/notifications`, `/api/announcements`, `/api/notification-preferences`, `/api/faculty/notifications`, `/api/admin/notifications` | `GET /notifications`, `PATCH /:id/read`, `GET/POST /announcements`, `PUT /notification-preferences`, `POST /faculty/notifications/send`, `POST /admin/notifications/{send,schedule}` |
| **Reporting & Ops** | `/api/reports`, `/api/admin/audit-logs`, `/api/guardian`, `/api/student/guardian-links`, `/api/admin/guardians`, `/api/system`, `/api/admin/{system-health,jobs,backups,config}` | `GET /reports/attendance`, `GET /reports/student/:id`, `POST /reports/export`, `GET /admin/audit-logs`, `POST /admin/backups`, `POST /admin/backups/:id/verify`, `POST /admin/backups/:id/restore` |

---

## 9. Installation & Environment Configuration

### Prerequisites
- Node.js `v18+` (tested cleanly on Node with npm)
- MongoDB `v6+` (for production; development/CI gracefully runs in hybrid in-memory fallback when `MONGODB_URI` is unreachable)

### Setup Steps
```bash
# 1. Configure environment files
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# 2. Install dependencies
cd backend && npm install
cd ../frontend && npm install

# 3. Development run (two terminals)
cd backend && npm run dev
cd frontend && npm run dev

# 4. Production compilation
cd backend && npm run build
cd ../frontend && npm run build
```

### Mandatory Production Environment Variables (`backend/.env`)
- `NODE_ENV=production`
- `PORT=4000`
- `WEB_ORIGIN=https://unis.youruniversity.edu`
- `MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/unis`
- `JWT_SECRET=<cryptographically strong >=32 char secret>`
- `SESSION_SECRET=<cryptographically strong >=64 char secret>`
- `BCRYPT_ROUNDS=12`

*(Server startup throws a fatal error if `NODE_ENV=production` attempts to boot with missing or development-default `JWT_SECRET` or `SESSION_SECRET`.)*

---

## 10. Demo Account Credentials & 17-Step Walkthrough

### Default Pre-Seeded DBUU Accounts
| Role | Email | ERP ID | Password |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@dbuu.ac.in` | `DBUU-ADM-001` | `Admin@123` |
| **Faculty** | `faculty@dbuu.ac.in` | `DBUU-FAC-101` | `Faculty@123` |
| **Faculty 2** | `v.joshi@dbuu.ac.in` | `DBUU-FAC-102` | `Faculty@123` |
| **Student 1** | `student@dbuu.ac.in` | `DBUU-STU-501` | `Student@123` |
| **Student 2** | `priya.n@dbuu.ac.in` | `DBUU-STU-502` | `Student@123` |
| **Guardian** | `guardian@dbuu.ac.in` | `DBUU-GRD-001` | `Guardian@123` |

Users can inspect the **17-Step Demo Guide** directly on the login screen via the interactive `DemoWalkthroughModal` trigger, covering: Login -> Admin Overview -> Departments -> Geofenced Classrooms -> Conflict-Free Timetable -> Faculty Command -> Live Session Launch -> Dynamic QR Rotation -> Student Mobile Check-In -> GPS + QR Verification -> Faculty Correction & Audit -> AI Risk Stratification -> What-If Simulator & Copilot -> Smart Announcements -> Multi-Format Reports -> Consent-Gated Guardian Portal -> System Health & SHA-256 Backups.

---

## 11. Security & Integrity Controls

- **Authentication:** Signed JWT tokens respecting `JWT_EXPIRES_IN`, bcrypt password hashing, rate-limited `/api/v1/auth` routes, and generic non-enumerating password recovery with hashed single-use 15-minute reset tokens.
- **Authorization:** Role middleware (`requireRole`) plus resource-level ownership enforcement (`getUserById` IDOR guard, faculty course ownership, student enrollment checks, guardian dual-consent state machine).
- **Network & Input Hygiene:** Helmet security headers, strict CORS allowlisting (no foreign origins permitted in production or tests), JSON body size limits, and automatic secret redaction inside `AuditLog`.

---

## 12. Known Limitations & Honest Operational Notes

1. **Browser GPS Limitations:** Web Geolocation depends on OS/browser location providers; indoor Wi-Fi or cell triangulation accuracy fluctuates (`accuracy > maxGpsAccuracyMeters` rejected on server), and browser APIs cannot replace hardware anti-spoofing sensors on rooted devices.
2. **Offline Local MongoDB Fallback:** When local MongoDB is unreachable, development/test servers use hybrid in-memory stores for continuity. **Production must run against a live replica-set MongoDB cluster** so data persists across restarts.
3. **Unconfigured Delivery Providers:** External Email (SMTP), Web Push (VAPID), SMS Webhook, and optional Gemini synthesis log `failed` or disabled diagnostics unless credentials are injected in `backend/.env`.
4. **Heuristic AI Classification:** Default student risk classification (`baseline-rule-v1.0`) is explainable rule-based scoring + deterministic arithmetic projection rather than a large institutional longitudinal ML model.
5. **Viewport & Manual QA Scope:** Responsive styling has been inspected across TSX components/media classes and tested via JSDOM unit suites; interactive multi-resolution visual verification in headless Chromium/Playwright should be performed on staging prior to university rollout.

---

## 13. Deployment & Rollback Runbook

1. Provision production secrets (`MONGODB_URI`, `JWT_SECRET`, `SESSION_SECRET`, `WEB_ORIGIN`, optional SMTP/VAPID).
2. Run `npm run build` and `npx vitest run` in both `backend/` and `frontend/`.
3. Serve `frontend/dist/` over HTTPS with reverse proxy forwarding `/api` and `/socket.io` (WebSocket Upgrade enabled) to Node.js `PORT=4000`.
4. Poll `/health` for readiness and trigger an immediate pre-go-live backup via `/admin/backups`.
5. **Rollback:** Switch reverse proxy / process manager back to the prior `backend/dist` + `frontend/dist` artifact, validate `/health`, and if database rollback is required, verify checksum and restore the pre-deploy snapshot with `confirmationPhrase: "RESTORE_UNIS_BACKUP"`.
