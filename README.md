# Agentic FacilityOps AI Platform

AI-Powered Building Operations & Facility Intelligence System for multi-building campuses (**Building A — Main Office**, **Building B — North Annex**, and **Building C — East Lab**).

Built with React, TypeScript, Tailwind CSS, Express, SQLite (`better-sqlite3`), LangGraph (`@langchain/langgraph`), and Google Gemini (`@google/genai`).

---

## Core Modules

1. **Energy Intelligence & Monitoring**
   - Live power draw tracking (kW / kWh), 24-hour demand comparison & forecasting, efficiency scoring, carbon tracking, and interactive building floor-plan energy overlays.
   - Real-time anomaly detection and one-click cooling optimization actions.

2. **Predictive Maintenance System**
   - Continuous equipment health scoring, vibration & temperature monitoring, remaining useful life (RUL) forecasts, 14-day wear trends, and automated maintenance work orders.

3. **Occupancy & Security Intelligence**
   - Room utilization heatmaps, crowd forecasting, active visitor badge tracking, and real-time access-control rules (`R1–R10`) with security alert workflows.

4. **Cost Optimization & Enterprise Deployment**
   - Monthly budget tracking and savings analytics in **Indian Rupees (₹)**, cross-system health matrix, vendor contract optimization, ROI reporting, and cross-module coordination logs.

5. **Unified Cross-Module AI Assistant**
   - Powered by a single LangGraph workflow connected across all four building modules and Google Gemini.
   - Answers both general conversational questions and cross-building operational questions in simple, point-wise English.

6. **Automated Reporting & Email Alerts**
   - Generates executive and operational reports in **PDF**, **DOCX**, **CSV**, **JSON**, and **Markdown** formats.
   - Supports manager directory routing and real Gmail SMTP alert delivery.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Backend:** Node.js, Express, TypeScript (`tsx` in dev / Node native TypeScript in production)
- **Database:** SQLite via `better-sqlite3` (`facilityops.db`, auto-seeded on startup)
- **AI & Orchestration:** `@langchain/langgraph`, `@google/genai`
- **Exports & Email:** `pdfkit`, `docx`, `nodemailer`

---

## Prerequisites

- **Node.js** `v22+` (uses native TypeScript execution for `npm start`)
- **npm** (or `bun`)
- A **Google Gemini API Key** (`GEMINI_API_KEY`) for live AI responses and AI-enhanced report summaries

---

## Environment Setup

Copy `.env.example` to `.env` (or configure variables in your hosting/AI Studio Secrets panel):

```bash
cp .env.example .env
```

Environment variables:

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Recommended | Google Gemini API key for the unified AI Assistant and report insights (falls back to deterministic offline responses if omitted or rate-limited). |
| `PORT` | Optional | Server port (defaults to `3000`). |
| `SMTP_HOST` / `SMTP_PORT` | Optional | SMTP host and port (defaults to `smtp.gmail.com` / `465`). |
| `SMTP_USER` / `SENDER_EMAIL` | Optional | Sender Gmail address for automated email alerts. |
| `GMAIL_APP_PASSWORD` / `SMTP_PASS` | Optional | 16-character Google App Password for live Gmail dispatch. |

---

## Running Locally & Publishing

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Start development server (Express + Vite middleware on port `3000`):**
   ```bash
   npm run dev
   ```

3. **Typecheck:**
   ```bash
   npm run lint
   ```

4. **Build for production:**
   ```bash
   npm run build
   ```

5. **Start production server (serves `dist/` + API routes):**
   ```bash
   npm start
   ```

---

## Health & Monitoring Endpoints

- `GET /api/health` — Liveness probe
- `GET /api/ready` — Readiness probe verifying SQLite database tables across all four modules
- `GET /api/metrics` — Runtime request and latency metrics
- `POST /api/agent/analyze` — Unified LangGraph AI Assistant endpoint
