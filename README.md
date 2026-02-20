# GGIPL Finance Management System

ERP-style finance platform for GST-compliant operations, including:
- Purchase Orders
- Invoices
- Travel Invoices and Advances
- Credit Notes and Debit Notes
- Ledger and Reporting
- Audit Logs and Role-based access

## Tech Stack

### Backend (`api/`)
- Node.js + Express
- TypeScript
- PostgreSQL + Prisma
- JWT auth (`jsonwebtoken`) + `bcrypt`

### Frontend (`web/`)
- Next.js 14 (App Router)
- TypeScript
- Tailwind CSS
- Playwright (E2E tests)

## Prerequisites

- Node.js 18+
- npm
- PostgreSQL

## Quick Start

### 1. Clone and install dependencies

```bash
cd api
npm install

cd ../web
npm install
```

### 2. Configure environment variables

Backend:

```bash
cd api
cp .env.example .env
```

Windows PowerShell alternative:

```powershell
Copy-Item .env.example .env
```

Important backend values:
- `DATABASE_URL`
- `JWT_SECRET`
- `CORS_ORIGIN`
- `IRN_MODE` (`PROD` or mocked mode used by your environment/policies)

Frontend:

```bash
cd web
cp .env.example .env
```

Windows PowerShell alternative:

```powershell
Copy-Item .env.example .env
```

Important frontend value:
- `NEXT_PUBLIC_API_BASE_URL` (example: `http://localhost:4000/api`)

### 3. Prepare database

```bash
cd api
npx prisma generate
npx prisma migrate dev
npm run prisma:seed
```

### 4. Run services

Terminal 1 (API):

```bash
cd api
npm run dev
```

Terminal 2 (Web):

```bash
cd web
npm run dev
```

Defaults:
- API: `http://localhost:4000`
- Health check: `http://localhost:4000/health`
- Web: `http://localhost:3000`

## Scripts

### Backend (`api/package.json`)
- `npm run dev` - Start API in watch mode
- `npm run build` - Compile TypeScript
- `npm start` - Run compiled API
- `npm run lint` - Lint backend code
- `npm run prisma:generate` - Generate Prisma client
- `npm run prisma:migrate` - Run Prisma migrations (dev)
- `npm run prisma:seed` - Seed database
- `npm run test:unit` - Unit tests
- `npm run test:integration` - Integration tests
- `npm run test:pdf` - PDF renderer test

### Frontend (`web/package.json`)
- `npm run dev` - Start Next.js dev server
- `npm run build` - Build Next.js app
- `npm start` - Run production build
- `npm run lint` - Lint frontend code
- `npm run test:e2e` - Playwright E2E tests
- `npm run test:e2e:ui` - Playwright UI mode

## Deployment Notes

Backend:
1. `cd api`
2. `npm run build`
3. `npx prisma migrate deploy`
4. `npm start`

Frontend:
1. `cd web`
2. `npm run build`
3. `npm start`

## Notes

- API routes are mounted under `/api/*`.
- Keep `CORS_ORIGIN` (backend) and frontend URL aligned.
- IRN/TaxPro settings are configured through backend environment variables in `api/.env`.

## Run Modes (Strict)

This project supports both deployment modes:

1. Docker mode (`docker compose`)
2. Non-Docker mode (`npm` services directly)

Both modes are supported and documented. Do not remove either flow.

## Docker Deployment

### 1. Prepare Docker env files

```bash
cp api/.env.docker.example api/.env.docker
cp web/.env.docker.example web/.env.docker
```

Windows PowerShell:

```powershell
Copy-Item api/.env.docker.example api/.env.docker
Copy-Item web/.env.docker.example web/.env.docker
```

### 2. Start full stack

```bash
docker compose up -d --build
```

### 3. Verify

- Web: `http://localhost:3000`
- API health: `http://localhost:4000/health`

### 4. Stop

```bash
docker compose down
```

### 5. Stop + delete DB volume (full reset)

```bash
docker compose down -v
```

## Non-Docker Deployment

Use this mode when running services directly on host machine.

### 1. Database

Run PostgreSQL locally and create a database.

### 2. API

```bash
cd api
cp .env.example .env
npx prisma generate
npx prisma migrate dev
npm run prisma:seed
npm run dev
```

### 3. Web

```bash
cd web
cp .env.example .env
npm run dev
```

### 4. Verify

- Web: `http://localhost:3000`
- API health: `http://localhost:4000/health`

## End-User Documentation

If you are a business/operations user (non-technical), read:
- `docs/USER_GUIDE.md`
