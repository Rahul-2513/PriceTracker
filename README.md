# Smart Price Tracker

A full-stack e-commerce price tracking, alert, and price intelligence platform built with React, Express.js, PostgreSQL, Prisma, Redis, BullMQ, and Playwright. Track product prices across Amazon, Flipkart, and eBay, organize saved items by category, monitor historical observations, receive persistent in-app alerts, and inspect grounded buy-or-wait analysis.

## Table of Contents

- [Project Overview](#project-overview)
- [Problem Statement](#problem-statement)
- [Key Features](#key-features)
- [Architecture Overview](#architecture-overview)
- [Technology Stack](#technology-stack)
- [Application Workflow](#application-workflow)
- [AI Price Intelligence](#ai-price-intelligence)
- [Price History and Forecasting](#price-history-and-forecasting)
- [Product Categories and Filtering](#product-categories-and-filtering)
- [Multi-Marketplace Product Tracking](#multi-marketplace-product-tracking)
- [Currency Conversion](#currency-conversion)
- [Price Alerts and Notifications](#price-alerts-and-notifications)
- [Authentication and Authorization](#authentication-and-authorization)
- [Folder Structure](#folder-structure)
- [Database and Data Models](#database-and-data-models)
- [Prerequisites](#prerequisites)
- [Installation Instructions](#installation-instructions)
- [Environment Variable Configuration](#environment-variable-configuration)
- [Database Setup and Migrations](#database-setup-and-migrations)
- [Running Frontend, Backend and Worker](#running-frontend-backend-and-worker)
- [Docker Setup](#docker-setup)
- [API Documentation Reference](#api-documentation-reference)
- [Testing Instructions](#testing-instructions)
- [Security Considerations](#security-considerations)
- [Known Limitations](#known-limitations)
- [Future Improvements](#future-improvements)
- [License](#license)

---

## Project Overview

Smart Price Tracker lets users paste product URLs from supported marketplaces, store verified product metadata and prices in PostgreSQL, monitor price changes asynchronously via Redis/BullMQ background workers, and visualize historical trends on a modern SaaS dashboard with light and dark theme support.

## Problem Statement

Online product prices fluctuate frequently across marketplaces, making manual checking time-consuming and unreliable. Shoppers often miss target prices, confuse temporary scraping errors with out-of-stock status, or compare incompatible product variants (e.g., different storage sizes or colors). Smart Price Tracker centralizes tracking, deduplicates scheduled observations, validates marketplace URLs safely, and provides grounded historical context before purchasing.

## Key Features

- **Multi-marketplace tracking:** Scrapes product titles, images, prices, ratings, and availability from Amazon, Flipkart, and eBay using Playwright.
- **Separate Product Categories section:** Dedicated Overview section with `All` plus 8 categories, automatic classification, live counts, and persistent manual overrides.
- **Independent Manage Products section:** Existing marketplace filtering (`Everything`, `Amazon`, `Flipkart`, etc.) preserved separately from category filters.
- **Historical price observations:** Deduplicated daily snapshots for stable products and 5-minute buckets for intraday price changes, with interactive `7d`, `30d`, `90d`, and `All time` charts that show gaps rather than inventing prices.
- **AI Shopping Assistant & Buy-or-Wait Analysis:** Grounded per-product chat that works with 0, 1, or many observations (with optional Gemini API integration and deterministic statistical fallback).
- **Time-series price forecasting:** Lightweight moving-average, exponential-smoothing, and linear-regression estimates with backtesting metrics (`MAE`, `RMSE`, `MAPE`) when sufficient observations exist.
- **Cross-platform product matching:** Weighted variant-aware matching that distinguishes exact matches from incompatible variants.
- **Price alerts & persistent notifications:** Atomic alert evaluation on creation, update, reactivation, and price changes, with persistent PostgreSQL notifications and optional SMTP email delivery.
- **Display currency conversion:** Instant switching between `INR`, `USD`, `EUR`, and `GBP` across the UI while keeping stored database prices untouched.
- **Server-side user preferences:** PostgreSQL-backed theme, notification, and display preferences synced across devices.
- **Background workers & observability:** Redis + BullMQ queues, distributed job scheduling, retry/dead-letter handling, Redis-backed API rate limiting, and a role-protected Admin Monitoring Dashboard.

## Architecture Overview

```text
┌─────────────────┐      HTTP / REST      ┌──────────────────────┐
│  React Frontend │ ────────────────────► │   Express.js API     │
│  (Vite, Redux)  │ ◄──────────────────── │  Auth / Rate Limit   │
└─────────────────┘                       └──────────┬───────────┘
                                                     │
                          ┌──────────────────────────┼──────────────────────┐
                          ▼                          ▼                      ▼
                 ┌────────────────┐       ┌─────────────────┐     ┌──────────────────┐
                 │   PostgreSQL   │       │  Redis + BullMQ │     │   Playwright     │
                 │  (Prisma ORM)  │       │  Queues / Jobs  │     │  SSRF-Guarded    │
                 └────────────────┘       └────────┬────────┘     └──────────────────┘
                          ▲                        │
                          │                        ▼
                          │               ┌─────────────────┐
                          └────────────── │ Background      │
                                          │ Worker Process  │
                                          └─────────────────┘
```

- **Frontend (`frontend/`):** React 19, Vite, Redux Toolkit, Tailwind CSS v4.
- **Backend API (`backend/`):** Express 5, Prisma 7, Zod validation, JWT + Google OAuth, rate limiting, and structured logging.
- **Background Worker (`worker/`):** Independent Node.js process consuming BullMQ queues (`price-check-queue`, `scraping-queue`, `notification-queue`, `email-queue`, `dead-letter-queue`).
- **Database:** PostgreSQL with Prisma migrations.
- **Queue & Coordination:** Redis + BullMQ distributed job scheduler (`upsertJobScheduler`).

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, Vite 7, Redux Toolkit, React Router 7, Tailwind CSS v4, Axios |
| Backend | Node.js (ESM), Express 5, Zod 4, bcrypt, jsonwebtoken, google-auth-library, Nodemailer |
| Database | PostgreSQL, Prisma 7.2 (`@prisma/adapter-pg`) |
| Queues / Workers | Redis (`ioredis`), BullMQ 6, `express-rate-limit` + `rate-limit-redis` |
| Scraping | Playwright, `playwright-extra`, `puppeteer-extra-plugin-stealth` |
| AI (Optional) | Google Gemini REST API (`GEMINI_API_KEY`) with deterministic statistical fallback |
| Deployment | Docker, Docker Compose |

## Application Workflow

1. User signs up or logs in (email/password or Google OAuth) and receives a JWT session.
2. User pastes an Amazon, Flipkart, or eBay product URL in the dashboard lookup bar or Add Product modal.
3. The backend validates the URL against an explicit marketplace allowlist and SSRF rules, scrapes verified product data, auto-assigns a product category, and saves the product in PostgreSQL.
4. Initial and periodic price checks store deduplicated `PriceHistory` observations in the product's original currency.
5. When a verified price update arrives, the backend/worker evaluates active alerts, checks for new historical lows, creates persistent in-app notifications, and queues email notifications when SMTP is configured.
6. Users can inspect interactive price history, forecasts, cross-platform comparisons, and ask the per-product AI Shopping Assistant questions grounded in recorded observations.

## AI Price Intelligence

Located in `backend/src/services/aiIntelligence.service.js` and exposed at `/api/v1/intelligence/:productId/*`:

- **Conversational Shopping Assistant (`POST /ask`):** Works meaningfully even with **0 or 1 recorded observation**. Answers questions about current price, marketplace, availability, recorded lows/highs/averages, price changes, history coverage, and relative dates (e.g., *"What was its price 30 days ago?"*). When an observation does not exist, it explicitly states that no record exists rather than fabricating prices.
- **Per-Product Context Isolation:** Conversation history is stored and sent per product ID (`chatByProduct[activeProductId]`), capped to recent turns so one product's context never leaks into another.
- **Buy-or-Wait Recommendation (`GET /analysis`):** Requires at least **2 verified observations** (`BUY_NOW`, `WAIT`, `PRICE_IS_REASONABLE`, or `INSUFFICIENT_DATA`). Results are cached in `AIAnalysisCache`.
- **Gemini Integration:** Uses `GEMINI_API_KEY` (with 12-second timeout and Zod schema validation) when configured; automatically falls back to deterministic statistical responses when unconfigured or on error.

## Price History and Forecasting

- **Observation Collection:** Implemented via `recordPriceObservation` in `backend/src/services/priceAnalytics.service.js` and invoked by `ScraperService`.
  - Stable prices deduplicate per UTC day (`obs:<productId>:daily:<YYYY-MM-DD>:<price>`) to target at least one valid observation per day per active product without duplicate rows across concurrent workers.
  - Changed prices deduplicate within a 5-minute window (`obs:<productId>:chg:<price>:<bucket>`).
  - Failed scrapes and null/zero/invalid prices never create observations or overwrite the last known valid price.
- **Interactive Chart (`GET /api/v1/intelligence/:productId/history?range=7d|30d|90d|all`):** Displays real observations, breaks lines across gaps greater than 36 hours, and shows a partial-coverage banner when fewer days exist than requested.
- **Time-Series Forecasting (`GET /api/v1/intelligence/:productId/forecast`):** Uses moving averages, exponential smoothing, and linear regression with backtest metrics (`MAE`, `RMSE`, `MAPE`) for 7/14/30-day estimates when enough observations exist. Forecasts are clearly labeled as statistical estimates, not guaranteed future prices.

## Product Categories and Filtering

The Overview page (`frontend/src/pages/Dashboard.jsx`) contains two **separate** sections:

1. **Product Categories** (above Manage Products): Compact filter cards with live product counts for:
   - `All`
   - `Mobiles & Smartphones`
   - `Electronics & Gadgets`
   - `Computers & Laptops`
   - `Fashion & Accessories`
   - `Beauty & Personal Care`
   - `Home & Kitchen`
   - `Grocery & Essentials`
   - `General`
   - Products are auto-classified on scrape and can be manually corrected in the Product Details panel (`PATCH /api/v1/products/:productId/category`).
2. **Manage Products**: Unchanged independent marketplace filter (`Everything`, `Amazon`, `Flipkart`, etc.) and `+ Add product` action.

## Multi-Marketplace Product Tracking

Supported marketplaces (enforced via `backend/src/utils/urlValidator.js`):

- **Amazon** (e.g., `amazon.in`, `amazon.com`)
- **Flipkart** (`flipkart.com`)
- **eBay** (`ebay.com`, regional domains)

Availability states are normalized into `IN_STOCK`, `OUT_OF_STOCK`, `UNKNOWN`, `PRICE_UNAVAILABLE`, and `SCRAPING_FAILED`. Missing prices or scraping failures are never treated as out-of-stock. Explicitly out-of-stock items display `Out of stock` in the UI price slot.

## Currency Conversion

Implemented in `frontend/src/utils/currency.js`:

- Supports display-only conversion between `INR`, `USD`, `EUR`, and `GBP`.
- Changing the preferred currency in **Preferences** persists to PostgreSQL (`User.preferences.display.currency`) and broadcasts an `spt-currency-change` event so prices update across Dashboard, Trackers, Notifications, Intelligence, charts, and modals without altering original stored database prices.
- Rates are approximate static display rates relative to `INR` (`INR: 1`, `USD: 0.012`, `EUR: 0.011`, `GBP: 0.0095`).

## Price Alerts and Notifications

- **Atomic alert evaluation:** Evaluates `currentPrice <= targetPrice` on alert creation, target update, reactivation, and verified price updates.
- **Persistent in-app notifications:** Stored in PostgreSQL (`Notification`) with owner-only listing, unread filtering, mark-as-read, mark-all-read, delete, and deduplication keys (`PRICE_DROP`, `TARGET_PRICE_REACHED`, `OUT_OF_STOCK`, `BACK_IN_STOCK`).
- **Email delivery:** Implemented via Nodemailer (`backend/src/services/email.service.js`) with SMTP configuration. Respects user email preferences and skips cleanly when SMTP credentials are not configured.

## Authentication and Authorization

- Email/password authentication with `bcrypt` hashing and JWT access/refresh tokens.
- Google OAuth integration via `google-auth-library`.
- Role-based authorization (`USER` / `ADMIN`) protecting `/api/v1/admin/*` routes.
- Strict ownership checks (`findOwnedProductOrThrow`) on product, price history, alert, notification, category, and intelligence endpoints.

## Folder Structure

```text
PRICEALERT/
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   └── schema.prisma
│   ├── src/
│   │   ├── config/          # Redis connection config
│   │   ├── controllers/     # Route handlers
│   │   ├── middlewares/     # Auth, validation, rate limiting, errors
│   │   ├── queues/          # BullMQ queues & distributed scheduler
│   │   ├── routes/          # Express API routes
│   │   ├── services/        # Scraping, alerts, analytics, AI, email, admin
│   │   └── utils/           # SSRF guard, category classifier, scrapers
│   ├── tests/               # Unit & integration test suites
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── components/      # Auth, products, charts, UI, modals
│   │   ├── layouts/         # DashboardLayout
│   │   ├── pages/           # Landing, Dashboard, Trackers, Intelligence, Admin, etc.
│   │   ├── store/           # Redux Toolkit slices
│   │   └── utils/           # API clients, currency converter, category rules
│   └── Dockerfile
├── worker/
│   ├── src/
│   │   ├── processors/      # BullMQ job processors
│   │   ├── workers/         # Queue worker definitions
│   │   └── index.js
│   └── Dockerfile
├── SDD/                     # Software Design Document
├── docker-compose.yml
└── API_DOCUMENTATION.md
```

## Database and Data Models

Core Prisma models in `backend/prisma/schema.prisma`:

- `User` — account credentials, Google OAuth ID, role (`USER` | `ADMIN`), `preferences` (JSON).
- `Product` — tracked URL (unique per user), title, platform, image URL/hash, current price, currency, stock flag, metadata JSON (including category and availability status).
- `PriceHistory` — validated observations with `price`, `currency`, `platform`, `availabilityStatus`, `source`, `observationKey` (unique deduplication key), `inStock`, `scrapedAt`.
- `Alert` — target price thresholds and trigger state.
- `Notification` — persistent in-app notifications with separate `inAppStatus` and `emailStatus`.
- `PriceForecast` — stored 7/14/30-day statistical forecasts and error metrics.
- `PriceLowEvent` — deduplicated new historical-low events.
- `AIAnalysisCache` — cached buy-or-wait analysis snapshots.
- `AdminAuditLog` — administrative action audit trail.

See [DATABASE_DESIGN.md](DATABASE_DESIGN.md) for extended schema documentation.

## Prerequisites

- Node.js 20+ and npm
- PostgreSQL 15+
- Redis 7+
- Playwright Chromium browser binaries (for scraping)

## Installation Instructions

```bash
# Clone the repository
git clone https://github.com/Rahul-2513/PriceTracker.git
cd PriceTracker

# Install backend dependencies
cd backend
npm install
npx playwright install chromium

# Install frontend dependencies
cd ../frontend
npm install

# Install worker dependencies
cd ../worker
npm install
```

## Environment Variable Configuration

Create `backend/.env` and `frontend/.env` locally (never commit `.env` files).

### `backend/.env` (placeholder values)

```env
PORT=4000
NODE_ENV=development
DATABASE_URL="postgresql://<db_user>:<db_password>@localhost:5432/smart_price_tracker?schema=public"

# CORS & Frontend
CORS_ORIGIN="http://localhost:5173"
FRONTEND_URL="http://localhost:5173"

# JWT Auth
ACCESS_TOKEN_SECRET="<replace_with_random_secret>"
ACCESS_TOKEN_EXPIRY="1d"
REFRESH_TOKEN_SECRET="<replace_with_random_secret>"
REFRESH_TOKEN_EXPIRY="7d"

# Optional Google OAuth
GOOGLE_CLIENT_ID="<your_google_client_id>"
GOOGLE_CLIENT_SECRET="<your_google_client_secret>"
GOOGLE_REDIRECT_URI="http://localhost:4000/api/v1/auth/google/callback"

# Redis & BullMQ
REDIS_URL="redis://localhost:6379"
REDIS_HOST="127.0.0.1"
REDIS_PORT=6379
REDIS_USERNAME=""
REDIS_PASSWORD=""
REDIS_DB=0
ENABLE_SCHEDULER="true"
PRICE_SCHEDULER_INTERVAL_MS=1800000
PRICE_SCHEDULER_BATCH_LIMIT=50

# Optional AI (Google Gemini)
GEMINI_API_KEY=""
GEMINI_MODEL="gemini-2.0-flash"

# Optional SMTP Email Notifications
SMTP_HOST=""
SMTP_PORT=587
SMTP_SECURE="false"
SMTP_USER=""
SMTP_PASSWORD=""
EMAIL_FROM=""
```

### `frontend/.env` (placeholder values)

```env
VITE_API_URL="http://localhost:4000/api/v1"
```

## Database Setup and Migrations

```bash
cd backend
npx prisma validate
npx prisma migrate deploy
npx prisma generate
```

## Running Frontend, Backend and Worker

Run each service in a separate terminal:

```bash
# Terminal 1: Backend API (http://localhost:4000)
cd backend
npm run dev

# Terminal 2: Background Worker
cd worker
npm run dev

# Terminal 3: Frontend (http://localhost:5173)
cd frontend
npm run dev
```

## Docker Setup

With Docker Desktop running and `backend/.env` configured:

```bash
docker compose up --build
```

Services started by [docker-compose.yml](docker-compose.yml): `postgres`, `redis`, `api` (port `4000`), `worker`, and `frontend` (port `5173`).

## API Documentation Reference

- [API_DOCUMENTATION.md](API_DOCUMENTATION.md) — Authentication and core REST endpoint specs.
- [backend/API_TESTING.md](backend/API_TESTING.md) — Manual testing examples.

Key route groups:

- `/api/v1/auth` — Signup, login, logout, Google OAuth, current user, server-side preferences (`GET/PUT /preferences`).
- `/api/v1/products` — CRUD, price history (`GET /:productId/price-history`), platform stats, category update (`PATCH /:productId/category`).
- `/api/v1/scraper` — Single, multi-platform, and cross-platform scraping.
- `/api/v1/alerts` — Price alert creation, updates, reactivation, deletion.
- `/api/v1/notifications` — Persistent in-app notification feed, read state, deletion.
- `/api/v1/intelligence` — Insights, ranged history (`?range=7d|30d|90d|all`), forecasts, analysis, and AI assistant (`POST /:productId/ask`).
- `/api/v1/admin` — Role-protected operational metrics, queue status, DLQ inspection/retry, audit logs.

## Testing Instructions

```bash
# Backend unit & Redis/BullMQ tests (requires Redis running for phase2 live check)
cd backend
node --test tests/phase1.unit.test.js tests/phase2.test.js tests/phase3.test.js

# Prisma schema validation
npx prisma validate

# Frontend ESLint & production build
cd ../frontend
npm run lint
npm run build
```

## Security Considerations

- **Strict URL & SSRF protection:** Marketplace URLs are validated with the native `URL` parser, hostname allowlists, private/loopback IP blocking, and Playwright redirect/request interception (`backend/src/utils/urlValidator.js`).
- **Ownership & RBAC:** Every user-specific resource validates ownership using the authenticated JWT user ID (`findOwnedProductOrThrow`). Admin routes enforce `ADMIN` role on the backend.
- **Rate limiting:** Redis-backed `express-rate-limit` protects auth, scraping, search, bulk, alert, and notification endpoints.
- **Secrets management:** `.env` files are excluded via `.gitignore`. Rotate any credential immediately if accidentally exposed.

## Known Limitations

- **Live Gemini responses:** Require a valid `GEMINI_API_KEY` in `backend/.env`. Without it, the AI assistant and buy-or-wait analysis use deterministic statistical logic grounded in recorded data.
- **Live email delivery:** Requires valid SMTP credentials (`SMTP_*`, `EMAIL_FROM`). Without them, email dispatch is skipped cleanly (`emailStatus: "SKIPPED"`).
- **Push notifications:** Preference toggle is persisted in PostgreSQL, but web-push delivery infrastructure is not implemented yet.
- **Currency conversion rates:** Use approximate static display-only rates relative to `INR` rather than a live FX feed.
- **Marketplace anti-bot limits:** Live scraping depends on marketplace availability, CAPTCHAs, and layout stability.

## Future Improvements

- Live foreign-exchange API integration for real-time currency conversion.
- Web Push notification delivery service.
- Automated multi-day live integration testing pipeline (CI/CD).
- Code splitting for the frontend production bundle.

## License

ISC (see [backend/package.json](backend/package.json)).
