# PulseOps Platform

[![CI](https://github.com/xg0m/pulseops-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/xg0m/pulseops-platform/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)

Full-stack **API Uptime, Latency & Incident Monitoring SaaS** built with **TypeScript**, **Node.js (Express)**, **Zod**, **PostgreSQL/Redis-ready architecture**, and an interactive **Status & Incident Dashboard**.

---

## Architecture

```mermaid
flowchart LR
    UI["Status & Ops Dashboard<br/>(Live Latency & Incidents)"] -->|Bearer JWT / REST| API["Express TypeScript API<br/>(Zod Validation + Rate Limit)"]
    API --> STORE["Monitor & Incident Store<br/>(PostgreSQL Schema / Repository)"]
    WORKER["Async Health-Check Worker<br/>(AbortController Timeout + Retries)"] --> TARGET["Monitored HTTP Endpoints"]
    WORKER --> SM["Incident State Machine<br/>(Open on Threshold / Auto-Resolve)"]
    SM --> HOOK["Webhook Alert Dispatcher<br/>(Slack / Discord / Pager)"]
    SM --> STORE
```

---

## Key Features

- **Type-Safe REST API (`Express` + `Zod`)**: Strict input validation for monitor registration, custom timeout/latency thresholds, and failure-threshold rules.
- **HMAC-SHA256 Token Authentication**: Stateless signed Bearer tokens using Node's native `crypto.timingSafeEqual` (protecting mutating ops endpoints while exposing a public Status Page feed).
- **Incident State Machine**: Prevents alert fatigue by requiring configurable consecutive failures before opening an incident and automatically resolving incidents upon service recovery.
- **Latency & Uptime Analytics**: Calculates rolling uptime percentage, P95 latency, and per-service status (`OPERATIONAL`, `DEGRADED`, `DOWN`).
- **Interactive Ops Dashboard (`GET /`)**: Manage monitored services, trigger on-demand probes, inspect incident timelines, and view live status cards.
- **Production Container Stack**: `Dockerfile` + `docker-compose.yml` (App + PostgreSQL 16 + Redis 7) + GitHub Actions CI running `tsc --noEmit`, `vitest`, and `npm run build`.

---

## API Endpoints

| Method | Endpoint | Auth | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/health` | Public | Service liveness check |
| `POST` | `/api/v1/auth/token` | Public | Issue signed operator Bearer token |
| `GET` | `/api/v1/status` | Public | Public status page summary (uptime %, P95 latency, open incidents) |
| `GET` | `/api/v1/monitors` | Bearer | List all configured endpoint monitors |
| `POST` | `/api/v1/monitors` | Bearer | Create a new HTTP endpoint monitor |
| `POST` | `/api/v1/monitors/:id/check` | Bearer | Trigger immediate health probe & update incident state |
| `DELETE` | `/api/v1/monitors/:id` | Bearer | Remove a monitor |
| `GET` | `/api/v1/incidents` | Public | List open & resolved incidents |

---

## Quick Start

```bash
git clone https://github.com/xg0m/pulseops-platform.git
cd pulseops-platform
npm install
npm run typecheck
npm test
npm run dev
```

Or run the full stack via Docker Compose:
```bash
docker compose up --build
```
