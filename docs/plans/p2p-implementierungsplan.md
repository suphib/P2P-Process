# P2P Procure-to-Pay Process - Implementierungsplan

## Tech Stack

- **Frontend**: Next.js 15 (App Router) + React + Tailwind CSS + shadcn/ui
- **Backend**: NestJS + Prisma ORM + PostgreSQL + pg_trgm Extension
- **OCR**: Apache Tika (XHTML-Extraktion) → Azure OpenAI LLM (strukturiertes Parsen)
- **Queue**: BullMQ + Redis (async OCR/LLM Jobs)
- **Auth**: JWT (Access 15min + Refresh 7d, argon2-gehasht) nur in NestJS
- **Testing**: TDD mit Jest (Unit/Integration) + Playwright (E2E)
- **Monorepo**: Turborepo + pnpm Workspaces
- **Container**: Docker Compose (PostgreSQL, Redis, Tika, Backend, Frontend)

---

## Ordnerstruktur

```
procure-to-pay/
├── apps/
│   ├── backend/                    # NestJS API
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── auth/              # JWT Auth, Guards, Strategies
│   │   │   ├── users/
│   │   │   ├── invoices/
│   │   │   ├── ocr/               # Tika + LLM Pipeline
│   │   │   ├── purchase-orders/
│   │   │   ├── excel/             # Excel-Import (exceljs)
│   │   │   ├── matching/          # 2-Way Matching Engine
│   │   │   ├── tts/               # Azure Speech
│   │   │   ├── reporting/
│   │   │   ├── common/            # Filters, Interceptors, Pipes
│   │   │   └── prisma/            # PrismaService
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/
│   │   │   └── seed.ts
│   │   ├── Dockerfile
│   │   └── package.json
│   │
│   └── frontend/                   # Next.js App Router
│       ├── src/
│       │   ├── app/
│       │   │   ├── (auth)/login, register
│       │   │   └── (app)/dashboard, invoices, purchase-orders, matching, reports, settings
│       │   ├── components/
│       │   │   ├── ui/            # shadcn/ui Primitives
│       │   │   ├── layout/        # Shell, MobileNav, Sidebar
│       │   │   ├── invoices/      # InvoiceCard, VerificationDashboard
│       │   │   ├── matching/      # MatchComparison
│       │   │   └── common/        # FileUpload, DataTable, StatusBadge
│       │   ├── lib/               # api.ts, auth.ts, utils.ts
│       │   ├── hooks/
│       │   └── providers/
│       ├── Dockerfile
│       └── package.json
│
├── packages/
│   └── shared/                     # Zod Schemas + TypeScript Types
│       └── src/types/, enums/, validation/
│
├── e2e/                            # Playwright E2E Tests
│   ├── tests/
│   ├── fixtures/
│   ├── pages/                      # Page Object Model
│   └── playwright.config.ts
│
├── docker-compose.yml
├── docker-compose.test.yml
├── turbo.json
├── pnpm-workspace.yaml
└── .env
```

---

## OCR-Pipeline: Apache Tika (XHTML) → LLM

```
PDF Upload
  │
  ▼
Apache Tika Server (Docker: apache/tika:latest)
  - PUT /tika mit Accept: application/xhtml+xml Header
  - Gibt XHTML zurück (NICHT Reintext!) → Tabellenstrukturen in <table>-Tags
  - PUT /meta → Metadaten (Seitenzahl, Autor, etc.)
  - Eingebautes Tesseract für gescannte PDFs ("tote" PDFs)
  │
  ▼
Azure OpenAI LLM (gpt-5-mini / gpt-4o-mini)
  - Erhält XHTML-Text (besser als Plaintext: <table>-Tags für Positionen)
  - System-Prompt mit JSON-Schema für strukturierte Extraktion
  - response_format: { type: "json_object" }
  - Extrahiert: Rechnungsnummer, Lieferant, Beträge, Positionen
  │
  ▼
Zod-Validierung (packages/shared)
  - Validiert LLM-Antwort gegen Schema
  - Berechnet Confidence Score pro Feld (0.0-1.0)
  │
  ▼
Verification Dashboard (Human-in-the-Loop)
```

**Tika XHTML Pro-Tipp**: Header `Accept: application/xhtml+xml` liefert strukturiertes HTML mit `<table>`-Tags. Das LLM erkennt Tabellenstrukturen (Positionen, Mengen, Preise) deutlich besser als bei Reintext.

**Fallback**: GPT-4o-mini als Default (billiger). Bei Confidence < 0.7 automatisch Retry mit GPT-5-mini.

---

## AI-Augmented Verification Dashboard

### Phase 1 (MVP)

- **Split-Screen Desktop**: PDF-Viewer links (react-pdf) + Formular rechts
- **Mobile Focus-Mode**: Formular als Vollbild, schwebendes "Auge"-Icon blendet PDF-Preview ein
- **Responsive Toggle**: Auf Tablet Button zum Wechseln zwischen PDF und Formular
- **Sync-Navigation**: Klick auf Feld im Formular → PDF-Viewer springt via Textsuche zum Bereich
- **Status Badges**: Pro Feld (Extracted, Verified, Error)
- **Inline Editing**: Alle extrahierten Felder editierbar
- **Keyboard-first**: Tab durch Felder, Enter bestätigen, Ctrl+A Approve, Ctrl+R Reject

### Phase 2

- **Confidence Scores**: Farbcodiert pro Feld (grün >0.9, gelb 0.7-0.9, rot <0.7)
- **Exception Queue**: Nur Rechnungen mit niedrigem Confidence anzeigen
- **TanStack Table** für Rechnungsliste (kein AG Grid)

### Phase 3 (nur wenn sinnvoll)

- Bounding Boxes nur wenn OCR-Engine Koordinaten liefert

---

## Datenbank Schema (Prisma)

**Voraussetzung**: PostgreSQL Extension `pg_trgm` aktivieren (für Fuzzy-Matching).

```
User
  id, email, passwordHash(argon2), firstName, lastName,
  role(ADMIN|APPROVER|CLERK|VIEWER),
  refreshToken(argon2-Hash), isActive,
  createdAt, updatedAt

Invoice
  id, invoiceNumber, supplierName, supplierVatId,
  invoiceDate, dueDate, currency(EUR),
  netAmount(Decimal 12,2), vatAmount, grossAmount, vatRate,
  status(UPLOADED|EXTRACTING|EXTRACTED|VALIDATED|MATCHED|APPROVED|REJECTED|PAID),
  filePath, fileName, fileSize, mimeType, pageCount,
  rawExtractionJson(JSON), confidence(Float 0-1),
  notes, uploadedById → User,
  createdAt, updatedAt

InvoiceLineItem
  id, invoiceId → Invoice(CASCADE),
  position, description, quantity(Decimal 12,3), unit,
  unitPrice(Decimal 12,2), totalPrice(Decimal 12,2), articleNumber

PurchaseOrder
  id, poNumber(unique), supplierName, supplierVatId,
  orderDate, expectedDate, currency(EUR),
  totalAmount(Decimal 12,2),
  status(ACTIVE|PARTIALLY_MATCHED|FULLY_MATCHED|CLOSED|CANCELLED),
  department, costCenter, budgetCode, sourceFile,
  createdAt, updatedAt

PurchaseOrderLineItem
  id, purchaseOrderId → PurchaseOrder(CASCADE),
  position, description, quantity(Decimal 12,3), unit,
  unitPrice(Decimal 12,2), totalPrice(Decimal 12,2), articleNumber

MatchResult
  id, invoiceId → Invoice, purchaseOrderId → PurchaseOrder,
  matchType(TWO_WAY), status(PENDING|AUTO_APPROVED|NEEDS_REVIEW|APPROVED|REJECTED),

  # Scores (0-100)
  overallScore, priceMatch, quantityMatch, supplierMatch,

  # Differenzen
  priceDifference(Decimal), quantityDifference(Decimal),

  # Erweiterte Validierung (für 32-Spalten Excel)
  toleranceExceeded(Boolean),      # Preistoleranz überschritten (z.B. >2% oder >5€)
  incotermViolation(Boolean),      # Incoterm-Abweichung
  freightLimitExceeded(Boolean),   # Frachtkosten-Limit überschritten
  taxMismatch(Boolean),            # MwSt-Abweichung
  discountMismatch(Boolean),       # Rabatt/Skonto-Abweichung
  currencyDiff(Decimal 12,4),      # Währungskurs-Differenz

  # Line-Item Detail
  lineItemMatches(JSON),
  discrepancyNotes,

  # Approval
  approvedById → User, approvalNote, approvedAt,

  # Learning
  isManualCorrection(Boolean),     # Für späteres ML-Training

  createdAt, updatedAt
  @@unique([invoiceId, purchaseOrderId])

AuditLog
  id, userId → User, invoiceId → Invoice,
  action(String),                  # z.B. "INVOICE_UPLOADED", "MATCH_APPROVED"
  oldValue(JSON),                  # Vorheriger Wert (Diff-Format)
  newValue(JSON),                  # Neuer Wert (Diff-Format)
  details(JSON),
  ipAddress,
  createdAt
```

Alle Beträge als `Decimal(12,2)`. Refresh Tokens mit argon2 gehasht. AuditLog speichert old/new Values für Compliance.

---

## API Endpoints

### Auth (Public)

- `POST /auth/register` → { email, password, firstName, lastName }
- `POST /auth/login` → { email, password } → { accessToken, user } + httpOnly Secure SameSite=Strict Cookie
- `POST /auth/refresh` → Cookie → { accessToken } (Access Token: 15min, Refresh: 7d)
- `POST /auth/logout` → Refresh Token in DB nullen

### Invoices (Authenticated)

- `POST /invoices/upload` → multipart/form-data PDF (max 10MB)
- `GET /invoices` → Paginated, filterable (?status=, &supplier=, &sortBy=, &page=, &limit=)
- `GET /invoices/:id` → Detail mit LineItems
- `PATCH /invoices/:id` → Extrahierte Daten korrigieren (löst AuditLog mit old/new aus)
- `GET /invoices/:id/extraction-status` → Polling für async OCR
- `POST /invoices/:id/re-extract` → OCR erneut starten

### Purchase Orders

- `POST /purchase-orders/upload` → Excel Upload (.xlsx)
- `GET /purchase-orders` → Paginated
- `GET /purchase-orders/:id` → Detail mit LineItems
- `DELETE /purchase-orders/:id` → ADMIN only

### Matching

- `POST /matching/run/:invoiceId` → 2-Way Match starten
- `GET /matching` → Match-Ergebnisse (filterable by status)
- `GET /matching/:id` → Detail mit Line-Item Vergleich
- `PATCH /matching/:id/approve` → { note? }
- `PATCH /matching/:id/reject` → { note } (Pflicht)

### Reports

- `GET /reports/summary` → KPIs (Gesamt-Rechnungen, Pending, Approved, Beträge)
- `GET /reports/invoices` → Statistiken (by Status, Monat, Lieferant)
- `GET /reports/matching` → Match-Analytics (Avg Score, Discrepancy Rate)

### TTS

- `POST /tts/synthesize` → { text } → audio/mpeg Stream (de-DE-ConradNeural)

---

## Docker Compose

```yaml
services:
  db:        postgres:16-alpine         (Port 5432, mit pg_trgm Extension)
  redis:     redis:7-alpine             (Port 6379)
  tika:      apache/tika:latest         (Port 9998)
  backend:   NestJS                     (Port 3001, depends: db, redis, tika)
  frontend:  Next.js                    (Port 3000, depends: backend)
```

Backend ruft Tika via `PUT http://tika:9998/tika` mit `Accept: application/xhtml+xml` Header auf.

---

## Implementierungs-Phasen (TDD)

### Phase 0: Scaffolding

1. pnpm Workspace + Turborepo initialisieren
2. Next.js App erstellen (App Router, TypeScript, Tailwind, shadcn/ui)
3. NestJS App erstellen
4. packages/shared mit Zod Schemas (Invoice, PurchaseOrder, Auth)
5. Docker Compose (DB mit pg_trgm, Redis, Tika, Backend, Frontend)
6. Prisma konfigurieren, Health-Check Endpoint
7. Playwright Config (Mobile-First: iPhone 14 Default-Viewport)
8. Erster E2E Test: Health-Check
9. `.env.example` mit allen benötigten Variablen

### Phase 1: Authentication

1. **Tests zuerst**: auth.service.spec.ts, auth.controller.spec.ts
2. User Model + Migration
3. PrismaModule, AuthModule (JWT Access 15min + Refresh 7d argon2-Hash, Guards, RBAC)
4. `@Public()` Decorator für offene Routes, `APP_GUARD` für globalen JWT-Schutz
5. Frontend: Login/Register Pages, Auth Context (Token im Memory, nicht localStorage), API Client mit auto-Refresh
6. **E2E**: auth.spec.ts (Register → Login → Protected Route → Logout)

### Phase 2: Invoice Upload + OCR (Tika XHTML → LLM)

1. **Tests zuerst**: ocr.service.spec.ts (Tika HTTP Mock + LLM Mock)
2. **Tests zuerst**: invoices.service.spec.ts
3. Invoice + InvoiceLineItem Models + Migration
4. OcrModule:
   - Tika-Client: `PUT http://tika:9998/tika` mit `Accept: application/xhtml+xml`
   - LLM-Parser: XHTML an Azure OpenAI senden, JSON-Antwort parsen
   - Confidence-Berechnung: Felder die null sind oder kurz → niedriger Score
   - Zod-Validierung gegen shared Schema
5. BullMQ Job Queue für async Extraktion
6. InvoicesModule: Upload (Multer, max 10MB), CRUD, Status-Polling
7. Frontend: Upload Page, Invoice List, **Verification Dashboard**
   - Split-Screen (Desktop) / Focus-Mode (Mobile)
   - Sync-Navigation: Klick auf Feld → PDF-Textsuche
   - Keyboard-first: Tab/Enter/Ctrl+A/Ctrl+R
8. **E2E**: invoice-upload.spec.ts (Upload → Extraktion → Verification → Approve)

### Phase 3: Purchase Orders (Excel Import)

1. **Tests zuerst**: excel.service.spec.ts, purchase-orders.service.spec.ts
2. PurchaseOrder + LineItem Models + Migration
3. ExcelModule (exceljs), PurchaseOrdersModule
4. Frontend: PO List, Excel Upload, PO Detail
5. **E2E**: purchase-order-upload.spec.ts

### Phase 4: 2-Way Matching Engine

1. **Tests zuerst**: matching.service.spec.ts (umfangreichste Tests!)
   - Perfect Match (Score 100%)
   - Preisabweichung innerhalb Toleranz (z.B. ≤2% oder ≤5€ → AUTO_APPROVED)
   - Preisabweichung außerhalb Toleranz (→ NEEDS_REVIEW)
   - Mengenabweichung
   - Fuzzy Supplier-Name via pg_trgm `similarity()` (z.B. "TechCorp GmbH" vs "Tech Corp")
   - Exakter Match auf supplierVatId (100% wenn USt-ID stimmt)
   - Kein passender PO gefunden
   - Mehrere Kandidaten → bester Score gewinnt
   - Line-Item Level Matching (articleNumber → description similarity → position)
   - toleranceExceeded, taxMismatch, discountMismatch Flags
2. MatchResult Model + Migration (inkl. erweiterte Felder)
3. MatchingModule:
   - Kandidaten-Suche: `SELECT * FROM purchase_orders WHERE similarity(supplier_name, $1) > 0.3`
   - Score-Berechnung: supplier 30%, price 40%, quantity 30%
   - Auto-Approve bei overallScore ≥ 95%
4. Frontend: Match-Ergebnisse, Side-by-Side Invoice vs. PO, Approve/Reject mit Notes
5. **E2E**: matching.spec.ts, approval-workflow.spec.ts

### Phase 5: Dashboard, Reports, TTS

1. ReportingModule: Aggregations-Queries (Prisma groupBy + raw SQL)
2. TtsModule: Azure Speech SDK (de-DE-ConradNeural)
3. Frontend: Dashboard (KPI Cards, Charts mit recharts), Reports Page
4. **E2E**: dashboard.spec.ts

### Phase 6: Polish & Security

1. AuditLog mit old/new Values (Diff-Format) für Compliance
2. Error Handling: Azure API Retry mit exponential Backoff
3. Rate Limiting auf Auth-Endpoints (@nestjs/throttler)
4. CORS, Helmet, Input Sanitization
5. File Validation (Size, MIME Type) auf Upload-Endpoints
6. Mobile UI Polish, Loading/Empty/Error States
7. Full E2E Regression (Mobile Chrome, Mobile Safari, Desktop Chrome)

---

## Verification

Nach jeder Phase:

1. `pnpm test` → Alle Unit Tests grün
2. `pnpm test:e2e` → Alle Playwright Tests grün (Mobile + Desktop)
3. `docker compose up` → Alle Container starten fehlerfrei
4. Manueller Smoke-Test auf iPhone Viewport
