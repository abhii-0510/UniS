# UniS – University Intelligence System
> **Tagline:** Smart Campus. Smarter Learning.  
> **University Context:** Dev Bhoomi Uttarakhand University (DBUU), Dehradun, Uttarakhand  
> **Version:** Phase 7 — Final Integration, UI Polish, Testing & Launch  
> **Complete System Documentation:** [docs/PROJECT_DOCUMENTATION.md](./docs/PROJECT_DOCUMENTATION.md)

---

## 1. Architecture & Capabilities Across Phases 1–7

- **Phase 1 — Foundation & RBAC:** Express + MongoDB (with seamless hybrid in-memory fallback), JWT + bcrypt authentication, user management CRUD, role-based guards (`admin`, `faculty`/`employee`, `student`, `guardian`), and light glassmorphism UI (`#10B981`, `#7655E8`, `#F5F7FA`).
- **Phase 2 — Academic & Classroom Governance:** Departments, Programs, Academic Years, Semesters, Subjects, Enrollments, Classrooms, and Master Timetable with authoritative conflict checks.
- **Phase 3 — Smart Attendance Engine:** Server-side Haversine GPS geofencing (`R = 6371000m`), rotating cryptographic SHA-256 QR verification, anti-proxy scoring, Socket.IO live monitoring, manual marking/corrections, and immutable `AttendanceAuditLog`.
- **Phase 4 — AI Analytics & Predictive Intelligence:** Verified KPI aggregations, explainable rule-based risk classification (`baseline-rule-v1.0`), deterministic scenario forecasting, sequence/weekday absenteeism scanning, controlled UniS Copilot (`unis-grounded-narrator-v1` + optional Gemini), and isolated temporal ML evaluation.
- **Phase 5 — Smart Notifications & Communication:** Real-time Socket.IO room notifications (`user:<id>`, `role:<role>`), event bridges from Phase 2–4 triggers, role-scoped announcements with read acknowledgements, notification preferences + quiet hours + Web Push (`sw.js`), multi-channel dispatcher (`in_app`, SMTP `email`, VAPID `push`, optional `sms` webhook), and AI Smart Suggestions.
- **Phase 6 — Advanced Reporting, Audit & Production Readiness:** Multi-format export center (`PDF`, `XLSX`, `CSV`, `HTML`), Student Report Cards with examination separation notice, consent-gated Guardian Portal, append-only Audit Trail with secret redaction, System Health telemetry, Background Jobs, and SHA-256 Snapshot Backups.
- **Phase 7 — Final Integration, Polish & Launch Readiness:** Full API wiring across all dashboards/timetables/academics, single-use SHA-256 password recovery, strict production CORS/secret startup guards, compound MongoDB indexes, responsive modal/header/drawer polish, debounced searches, interactive 17-Step Demo Guide (`DemoWalkthroughModal`), and complete [ER / DFD / Use Case Documentation](./docs/PROJECT_DOCUMENTATION.md).

---

## 2. Database Models Added in Phase 6 (`backend/src/models/`)

- `ReportConfiguration.model.ts`: Saved filter presets and optional recurring schedules (`none | daily | weekly | monthly`).
- `GeneratedReport.model.ts`: Generated report metadata, summary snapshots, payloads, and 90-day TTL expiry.
- `AuditLog.model.ts`: System-wide append-only compliance/security log with redacted `beforeValue`/`afterValue`.
- `Guardian.model.ts`: Guardian verification profile (`pending | verified | rejected`).
- `GuardianStudentLink.model.ts`: Consent + admin authorization state machine (`pending_consent | pending_admin | active | revoked`) and access counters.
- `SystemConfiguration.model.ts`: Institutional settings, Guardian Portal toggle, retention limits, thresholds, and scheduler intervals.
- `SystemHealthLog.model.ts`: Process/API/DB/Socket/job telemetry snapshots (30-day TTL index).
- `BackupRecord.model.ts`: Backup snapshot metadata, SHA-256 checksums, collection counts, verification/restore timestamps.
- `BackgroundJob.model.ts`: Persistent job state, concurrency lock flags, retry counters, and last-15 run history.

---

## 3. Environment Configuration (`backend/.env` & `frontend/.env`)

Copy [backend/.env.example](file:///C:/Abhi's%20Code/UniS/backend/.env.example) to `backend/.env` and [frontend/.env.example](file:///C:/Abhi's%20Code/UniS/frontend/.env.example) to `frontend/.env`.

### Required Production Variables (`backend/.env`)
- `NODE_ENV=production`
- `PORT=4000`
- `WEB_ORIGIN=https://your-university-domain.example`
- `MONGODB_URI=mongodb+srv://...` (Never commit production credentials to source control)
- `JWT_SECRET=<strong random >= 32 chars>`
- `SESSION_SECRET=<strong random >= 64 chars>`
- `BCRYPT_ROUNDS=10` (or `12` in production)

### Optional External Integrations
- Phase 4 Copilot external synthesis: `AI_EXTERNAL_LLM_ENABLED`, `GEMINI_API_KEY`
- Phase 5 SMTP Email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
- Phase 5 Web Push: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- Phase 5 SMS Webhook: `SMS_PROVIDER_URL`, `SMS_API_KEY`

---

## 4. One-Click Launch, Build & Verification Tests

### Direct Windows Launch (One `.bat` File)
Double-click [`start.bat`](./start.bat) in the project root (`UniS`). It automatically validates Node.js, creates `.env` files from `.env.example` if missing, installs any missing dependencies, launches both Backend (`:4000`) and Frontend (`:5173`), waits until both endpoints respond, opens `http://localhost:5173`, and lets you press **`[S]`** to cleanly stop all servers.

### Manual CLI Workflow
```bash
# 1. Install dependencies
cd backend && npm install
cd ../frontend && npm install

# 2. Build production artifacts
cd ../backend && npm run build
cd ../frontend && npm run build

# 3. Run automated test suites
cd ../backend && npx vitest run
cd ../frontend && npx vitest run
```

---

## 5. Production Deployment Checklist & HTTPS Requirements

1. **TLS / HTTPS Termination:** Serve frontend static assets (`frontend/dist/`) behind Nginx, Caddy, or a managed reverse proxy enforcing HTTPS (`Strict-Transport-Security`), HTTP/2, and proxying `/api` + `/socket.io` (with WebSocket `Upgrade` headers) to Node.js on `PORT=4000`.
2. **Database:** Connect `MONGODB_URI` to a replica-set MongoDB cluster with TLS enabled and automated cloud snapshots in addition to UniS logical SHA-256 backups in `backend/backups/`. Never leave MongoDB bound publicly without authentication.
3. **Environment Secrets:** Inject `JWT_SECRET`, `SESSION_SECRET`, `MONGODB_URI`, `SMTP_PASS`, and `VAPID_PRIVATE_KEY` strictly via host secret manager / environment variables (never committed in `.env` or frontend code).
4. **Indexes & Migrations:** Mongoose automatically ensures schema compound/unique/TTL indexes at startup; run `GET /api/admin/backups/consistency-check` after initial data imports.
5. **Monitoring:** Poll `GET /health` for liveness and monitor `/admin/system-health` (`GET /api/admin/system-health?snapshot=true`) for DB status, response latency, heap memory, background jobs, and recent errors.

---

## 6. Backup, Recovery & Rollback Procedure

- **Create Backup:** Use `/admin/backups` or `POST /api/admin/backups` (`{ "scope": "full" }`) before deploying migrations or schema updates. Verify checksum immediately via `POST /api/admin/backups/:id/verify`.
- **Restore Backup:** Requires Administrator authentication, verified SHA-256 integrity, and explicit confirmation payload (`{ "confirmRestore": true, "confirmationPhrase": "RESTORE_UNIS_BACKUP" }`).
- **Application Rollback:** Keep the previous built release artifact (`backend/dist` + `frontend/dist`); if a deployment regression occurs, revert the process artifact to the previous tag/build, run `GET /health`, and restore a pre-deploy verified snapshot if schema/data adjustments occurred.

---

## 7. Default DBUU Demo Seed Credentials

| Role | Email | ERP ID | Password |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@dbuu.ac.in` | `DBUU-ADM-001` | `Admin@123` |
| **Faculty** | `faculty@dbuu.ac.in` | `DBUU-FAC-101` | `Faculty@123` |
| **Faculty 2** | `v.joshi@dbuu.ac.in` | `DBUU-FAC-102` | `Faculty@123` |
| **Student 1** | `student@dbuu.ac.in` | `DBUU-STU-501` | `Student@123` |
| **Student 2** | `priya.n@dbuu.ac.in` | `DBUU-STU-502` | `Student@123` |
| **Guardian** | `guardian@dbuu.ac.in` | `DBUU-GRD-001` | `Guardian@123` |

---

## 8. Troubleshooting & Known Notes

- **Hybrid Fallback Mode:** If `MONGODB_URI` is unreachable locally, UniS falls back cleanly to in-memory stores for development/testing; production deployments require live MongoDB persistence.
- **Guardian Portal Disabled Error (`403`):** Check `/admin/system-config` (`guardianPortalEnabled`) or ensure both Student Consent and Admin Authorization are completed for pending guardian links.
- **External Delivery Logs Show `failed`:** Expected when `SMTP_*`, `VAPID_*`, or `SMS_*` variables are blank; channels record transparent error diagnostics until configured.

Developed for **Dev Bhoomi Uttarakhand University (DBUU)**.
