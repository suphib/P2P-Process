# P2P Procure-to-Pay Process

Automatisierung des Procure-to-Pay-Prozesses: Rechnungsupload mit OCR-Extraktion, Bestellabgleich und Genehmigungsworkflows.

## Tech Stack

| Bereich     | Technologie                                              |
|-------------|----------------------------------------------------------|
| Frontend    | Next.js 15 (App Router), React 19, Tailwind CSS, shadcn/ui |
| Backend     | NestJS 11, Prisma ORM, PostgreSQL 16 (pg_trgm)          |
| OCR         | Apache Tika (XHTML) → Azure OpenAI LLM                  |
| Queue       | BullMQ + Redis                                           |
| Auth        | JWT (Access 15min + Refresh 7d), argon2                  |
| Testing     | Jest (Unit), Playwright (E2E)                            |
| Monorepo    | Turborepo + pnpm Workspaces                              |
| Container   | Docker Compose                                           |

## Voraussetzungen

- Node.js 20+
- pnpm 10+
- Docker & Docker Compose

## Quickstart

```bash
# 1. Abhängigkeiten installieren
pnpm install

# 2. Umgebungsvariablen konfigurieren
cp .env.example .env
# .env mit eigenen Werten befüllen (Azure Keys, etc.)

# 3. Infrastruktur starten
docker compose up -d db redis tika

# 4. Datenbank migrieren & seeden
pnpm db:migrate
pnpm db:seed

# 5. Entwicklungsserver starten
pnpm dev
```

Frontend: http://localhost:3000
Backend API: http://localhost:3001/api
Prisma Studio: `pnpm db:studio`

## Seed-Benutzer

| E-Mail              | Passwort      | Rolle    |
|---------------------|---------------|----------|
| admin@p2p.local     | Admin123!     | ADMIN    |
| approver@p2p.local  | Approver123!  | APPROVER |
| clerk@p2p.local     | Clerk123!     | CLERK    |

## Projektstruktur

```
├── apps/
│   ├── backend/          # NestJS API (Port 3001)
│   └── frontend/         # Next.js App (Port 3000)
├── packages/
│   └── shared/           # Zod Schemas, Types, Enums
├── e2e/                  # Playwright E2E Tests
├── docker-compose.yml
└── turbo.json
```

## Scripts

```bash
pnpm dev              # Backend + Frontend parallel starten
pnpm build            # Alle Packages bauen
pnpm test             # Unit Tests (Jest)
pnpm test:e2e         # E2E Tests (Playwright)
pnpm lint             # Linting
pnpm db:migrate       # Prisma Migrationen ausführen
pnpm db:seed          # Datenbank seeden
pnpm db:studio        # Prisma Studio öffnen
```

## Architektur

### OCR-Pipeline

```
PDF Upload → Apache Tika (XHTML) → Azure OpenAI LLM → Zod-Validierung → Verification Dashboard
```

Tika liefert XHTML mit `<table>`-Tags, wodurch das LLM Rechnungspositionen strukturiert erkennt. Bei Confidence < 0.7 wird automatisch auf ein stärkeres Modell gewechselt.

### 2-Way Matching

Rechnungen werden automatisch gegen Bestellungen abgeglichen:
- **Lieferant** (30%): Exakte USt-ID oder pg_trgm Fuzzy-Name-Matching
- **Preis** (40%): Toleranz ≤2% und ≤5 EUR
- **Menge** (30%): Positionsweiser Abgleich

Score ≥95% → automatisch genehmigt, ≥70% → manuelle Prüfung.

## Lizenz

Proprietär
