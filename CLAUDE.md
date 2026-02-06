# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Procure-to-Pay (P2P) process automation system. Handles invoice upload, OCR extraction (Tika XHTML → Azure OpenAI LLM), purchase order Excel import, 2-way matching, and approval workflows. German-language UI and error messages throughout.

## Monorepo Structure

Turborepo + pnpm workspaces with three packages:
- `apps/backend` — NestJS 11 API (port 3001, global prefix `/api`)
- `apps/frontend` — Next.js 15 App Router (port 3000, standalone output)
- `packages/shared` — Zod schemas, TypeScript types, enums (shared between frontend/backend)

The shared package must be built before backend/frontend (`turbo` handles this via `^build` dependency).

## Commands

```bash
# Install & build
pnpm install
pnpm build                    # builds shared → backend + frontend

# Development
pnpm dev                      # runs backend + frontend concurrently

# Testing
pnpm test                     # all unit tests (Jest) across workspaces
pnpm --filter backend test    # backend tests only
pnpm --filter backend test -- --testPathPattern=matching  # single test file
pnpm test:e2e                 # Playwright E2E (requires running services)

# Database (requires Docker containers running)
pnpm db:migrate               # prisma migrate dev (prompts for name)
pnpm db:seed                  # seed users (admin/approver/clerk @p2p.local)
pnpm db:studio                # prisma studio GUI

# Docker
docker compose up -d db redis tika   # start infrastructure only
docker compose up -d                  # start everything including app
```

## Docker Services (Host Ports)

| Service    | Host Port | Image                      |
|------------|-----------|----------------------------|
| PostgreSQL | 5434      | postgres:16-alpine         |
| Redis      | 6381      | redis:7-alpine             |
| Tika       | 9999      | apache/tika:latest-full    |
| Backend    | 3001      | NestJS (Dockerfile)        |
| Frontend   | 3000      | Next.js (Dockerfile)       |

Ports are non-standard to avoid conflicts with other local projects. The `.env` file at root contains all connection strings — `apps/backend/.env` is a symlink to it.

## Architecture

### Backend (NestJS)

**Global guards** registered in `AuthModule` via `APP_GUARD`:
1. `JwtAuthGuard` — authenticates all routes by default; skip with `@Public()` decorator
2. `RolesGuard` — restrict with `@Roles(UserRole.ADMIN, ...)` decorator
3. `ThrottlerGuard` — rate limiting (100 req/60s global, tighter on auth endpoints)

**Auth flow**: JWT access token (15min, Bearer header) + refresh token (7d, argon2-hashed in DB). Frontend stores access token in memory (never localStorage). `@CurrentUser()` decorator extracts user from request.

**OCR pipeline** (`OcrModule`):
1. PDF uploaded → saved to disk → BullMQ job queued
2. `OcrProcessor` sends PDF to Tika via `PUT /tika` with `Accept: application/xhtml+xml` (preserves table structures)
3. XHTML sent to Azure OpenAI LLM with JSON response_format
4. Falls back to gpt-5-mini if confidence < 0.7 (primary: gpt-4o-mini)
5. Validated against Zod schema from `@p2p/shared`, saved with confidence score

**Matching engine** (`MatchingModule`):
- Finds PO candidates via exact VAT ID or pg_trgm fuzzy supplier name matching (similarity > 0.3)
- Scores: supplier 30% + price 40% + quantity 30%
- Auto-approves at ≥95%, flags NEEDS_REVIEW at ≥70%
- Line-item matching by articleNumber first, then description word overlap

**Prisma**: Schema at `apps/backend/prisma/schema.prisma`. All monetary amounts use `Decimal(12,2)`. PostgreSQL pg_trgm extension enabled via `init-db.sql`. Path alias `@/*` → `src/*`.

### Frontend (Next.js 15)

**Route groups**:
- `(auth)/` — login, register (public, redirects if authenticated)
- `(app)/` — dashboard, invoices, purchase-orders, matching, reports, settings (protected, redirects to login)

**Component library**: shadcn/ui (Radix primitives + Tailwind). Components in `src/components/ui/`.

**Key libraries**: `@tanstack/react-table` (data tables), `react-pdf` (PDF viewer), `recharts` (charts), `react-dropzone` (file upload).

**API client** (`src/lib/api.ts`): Axios-based with automatic 401 → refresh token rotation. Path alias `@/*` → `src/*`.

### Shared Package

Exports enums (`UserRole`, `InvoiceStatus`, `PurchaseOrderStatus`, `MatchStatus`), TypeScript interfaces, and Zod validation schemas. Consumed as `@p2p/shared` workspace dependency. Must be built (`tsc`) before dependents.

## Testing

**Backend unit tests**: Jest + ts-jest. Files: `*.spec.ts` colocated with source. Mocks PrismaService, JwtService, ConfigService, BullMQ queues. Run a specific suite:
```bash
pnpm --filter backend test -- --testPathPattern=auth.service
```

**E2E tests**: Playwright in `e2e/`. Three device profiles: Mobile Chrome (iPhone 14), Mobile Safari, Desktop Chrome. Auto-starts backend + frontend dev servers.

## Conventions

- German UI labels and error messages (e.g., "Rechnung nicht gefunden", "Ungültige Anmeldedaten")
- `StatusBadge` component maps enum values to German labels with color coding
- AuditLog records old/new JSON values on invoice updates for compliance
- Seed users: `admin@p2p.local` / `Admin123!`, `approver@p2p.local` / `Approver123!`, `clerk@p2p.local` / `Clerk123!`
