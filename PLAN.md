# PLAN.md — Mini Accounting & Voucher System

> Written before any code. It covers scope, modules, data models, APIs and the order of work for the 48-hour window.
> Target: all of **L1**, as much **L2** as possible, and selected **L3** items once the core is solid.

---

## 1. Key decisions (fixed up front)

| Topic | Decision | Why |
|---|---|---|
| Money | Every amount is stored as an **integer in minor units** (fils/cents, `Number`). All maths goes through **decimal.js** and is rounded **half-up to 2 dp per line**, then turned into integers. | No float drift. The worked example has to come out exactly. Integers up to 2^53 cover any realistic total. |
| Qty / rate / % | `qty` allows up to 3 dp, `rate` is stored in minor units, `discountPct` and `vatPct` allow up to 2 dp. All are validated by Zod. | Keeps inputs bounded and predictable. |
| Transactions | MongoDB **replica set** (Atlas M0 in prod, `MongoMemoryReplSet` in tests). Every voucher write runs in `session.withTransaction()`. | Voucher, ledger rows, counter and audit row all commit together or not at all. |
| Numbering | A `counters` doc per `company+branch+type+fy`, **created ahead of time** (by the seed, and whenever a branch or FY is created). `$inc` runs **inside the same transaction** as the voucher insert, with no upsert. If a counter is somehow missing, the save creates it and retries once on E11000. | If the save aborts, the increment rolls back, so there are no gaps. Concurrent saves hit a write conflict and `withTransaction` retries them, so numbers stay unique. A first-time upsert from 20 parallel saves would fail with E11000 (duplicate key), which `withTransaction` does **not** retry, so the counters must exist first. |
| Tenant scope | `companyId` comes from the user record. `branchId` comes from the **access token**: switching branch reissues the token after the server checks membership. Neither is ever read from the body. | Meets the L2 rule "company and branch always come from the server". |
| Ledger on edit | Delete the old ledger rows and insert new ones in one transaction. `version += 1`. The number never changes. An edit **cannot change the type**, and **cannot move the date into another FY**. Both the **old and the new date** must be after the lock date. | The spec says "replaced". This guarantees no doubled rows. The number contains the type and FY, so changing either would make the number wrong. Checking both dates stops a locked voucher being moved out of the locked period, or a voucher being moved into it. |
| Ledger on cancel | Insert **reversal rows** (Dr↔Cr swapped, `isReversal: true`). Keep the original rows. Status becomes `Cancelled`. A reason is required. | The spec says "reverses". The trail stays visible in the statement and nets to zero. |
| Party balances | Ledger rows post to the **control account** (Customers / Suppliers) **plus** `partyId`. | The Trial Balance shows control totals. Party statements filter by `partyId`. |
| Receipt ↔ invoice link (L2) | A receipt may carry `againstInvoiceId` (one invoice). Cancelling an invoice is blocked while any posted receipt points to it; unlinking means editing the receipt to clear the field. L3 upgrades this to `allocations[]` across several invoices. | Needed for the L2 rule "an invoice with a linked receipt cannot be cancelled until the receipt is unlinked", without waiting for L3 allocation. |
| Audit immutability | No update or delete routes. Mongoose `pre` hooks throw on `update*`, `delete*`, `findOneAndUpdate` and `replaceOne` for `AuditLog`. (Optional: an Atlas DB user with insert/find only on that collection.) | "No API can change it." This is enforced in code, and can also be enforced by the DB if time allows. |
| Auth | Short-lived access JWT (15 min) in memory on the client. Refresh token (7 d, a **random opaque string**, not a JWT: it is looked up in the DB on every use, so a signature adds nothing) in an **httpOnly, Secure, SameSite=Lax** cookie, stored **hashed** and **rotated** on each use; reusing an old token revokes its whole login family. In production, a **Vercel rewrite** proxies `/api/*` to Render, so the browser sees one domain. | This is the standard pattern. With the rewrite, the cookie is same-site, so Safari and other browsers that block third-party cookies don't break login. |
| No double save | Disable the button while a save is pending, **plus** an `Idempotency-Key` header. The voucher has a unique index on `{companyId, idempotencyKey}`. | Covers double clicks, retries and flaky networks. |
| Frontend data | **TanStack Query** for server state, a small React context for auth and branch, **React Hook Form + Zod** for the voucher form, and **Tailwind**. | Less boilerplate than RTK for a CRUD-heavy app. Zod schemas are shared in spirit with the backend. |
| Tests | **Vitest + Supertest + mongodb-memory-server (replica set)**. The risky parts are tested first. | Real transactions in tests. Fast. |

### Posting rules (incl. CN / DN worked out)

| Voucher | Debit | Credit |
|---|---|---|
| Sales Invoice (SI) | Customer (total) | Sales (net), VAT Output (vat) |
| Purchase Invoice (PI) | Purchases (net), VAT Input (vat) | Supplier (total) |
| Receipt (RV) | Cash / Bank | Customer |
| Payment (PV) | Supplier | Cash / Bank |
| Journal (JV) | User rows | User rows (must balance) |
| **Credit Note (CN)**: sales return to a customer | Sales Returns (net), VAT Output (vat) | Customer (total) |
| **Debit Note (DN)**: purchase return to a supplier | Supplier (total) | Purchase Returns (net), VAT Input (vat) |

CN reverses the revenue and output tax through a separate contra account (Sales Returns), so gross sales stay visible on the P&L. DN mirrors this on the purchase side.

**Discounts:** line discounts are deducted before Sales / Purchases are posted (the net method in the brief's posting table), so invoices never post to Discount Allowed. The account is seeded as the brief requires and is available for journals (e.g. a settlement discount).

**Round Off:** each line is rounded first, then `Σ rounded line totals` is compared with `Σ rounded net + Σ rounded VAT`. Any difference (in minor units) goes to Round Off on the side that brings the voucher into balance. Usually it is 0. The hook is kept so that invoice-level rounding can be added later. The posting engine **rejects any voucher where Σ Dr ≠ Σ Cr** before anything is written.

### Worked example (acceptance check)
Item A: 10 × 125.50, disc 5%, VAT 5% → net 1,192.25, VAT 59.61, total 1,251.86.
Item B: 3 × 99.99, VAT 5% → net 299.97, VAT 15.00, total 314.97.
Invoice: net **1,492.22**, VAT **74.61**, total **1,566.83**.
Posting: Dr Customer 1,566.83 / Cr Sales 1,492.22 / Cr VAT Output 74.61.
After a receipt of 1,000.00, the customer balance is **566.83 Dr**.

---

## 2. Modules

### Backend (`/backend`)
Layering: `routes → middleware → controllers → services → models`. Business logic lives **only** in services.

| Module | Responsibility |
|---|---|
| `auth` | Login, refresh (with rotation), logout, `me`, switch branch. Logs login and failed-login events (L3). |
| `company` | Company, branches, financial years, period lock date |
| `accounts` | Chart of accounts (groups: Asset / Liability / Equity / Income / Expense), seed accounts |
| `parties` | Customers and suppliers, credit limit, (L3) currency |
| `items` | Items with price and VAT %, linked to the tax master |
| `taxes` | Tax master (VAT 5%, VAT 0%) |
| `users` / `roles` | Users, roles, permission grid, user ↔ branch ↔ role assignments |
| `vouchers` | Preview, save (draft / post), edit, cancel, delete draft, list, view, history |
| `posting` (service only) | Pure functions: line maths, totals, ledger row generation per type, balance check |
| `numbering` (service only) | Counter increment inside the session, number formatting `DXB-SI-2026-00001` |
| `ledger` (service only) | Replace and reverse ledger rows inside the session |
| `audit` | Write audit rows (before/after, IP, user, branch), read-only queries, (L3) export |
| `reports` | Statement, Trial Balance, Day Book, P&L, Balance Sheet, all-branches view, (L3) ageing, VAT. CSV/XLSX export. |
| `common` | Error class + handler (`{ error: { code, message, fields } }`), Zod `validate()` middleware, money utils, `withTransaction` helper |

**Middleware chain on a protected route:**
`authenticate` (verify JWT → `req.user`, `req.companyId`, `req.branchId`) → `requirePermission('voucher.create')` (loads the role for the **current branch** from the DB, cached per request) → `validate(schema)` → controller.

### Frontend (`/frontend`)

| Area | Contents |
|---|---|
| `app` | Router, QueryClient, AuthProvider (access token in memory, silent refresh, return to the same page after re-login) |
| `layout` | Top bar with **branch switcher**, side menu built from permissions, `<Can perm="...">` wrapper for buttons |
| `features/auth` | Login page |
| `features/masters` | Accounts, parties, items, taxes, branches, FY / lock date |
| `features/admin` | Users, role permission **tick grid**, user-branch-role assignment |
| `features/vouchers` | Voucher console (list), voucher form (line grid, live totals, next-number preview, keyboard shortcuts), view page (ledger rows + **History** tab) |
| `features/reports` | Statement, TB, Day Book, P&L, BS, all-branches toggle, export buttons |
| `components` | `AmountInput` (thousand separators, raw value), `DataTable` (server pagination, loading/empty/error), `ConfirmDialog`, `FieldError` |
| `lib` | API client (axios + 401 → refresh → retry), money formatting, `useDebounce`, URL-synced filters |

---

## 3. MongoDB models

All amounts are integer minor units. Every collection carries `companyId`. Branch-scoped collections also carry `branchId`. Timestamps are on throughout.

### Masters (company-wide)

**Company**: `name`, `code`, `baseCurrency`, `periodLockDate` (Date | null)

**Branch**: `companyId`, `code` (e.g. `DXB`, used in numbering), `name`, `isActive`
- Index: `{companyId, code}` unique

**FinancialYear**: `companyId`, `name` (`2026`), `startDate`, `endDate`, `isClosed`
- Index: `{companyId, startDate}` unique. The FY for a voucher is resolved from its date.

**Account**: `companyId`, `code`, `name`, `group` (enum Asset|Liability|Equity|Income|Expense), `systemKey` (e.g. `CASH`, `BANK`, `CUSTOMERS`, `SUPPLIERS`, `SALES`, `SALES_RETURNS`, `PURCHASES`, `PURCHASE_RETURNS`, `VAT_INPUT`, `VAT_OUTPUT`, `DISCOUNT_ALLOWED`, `ROUND_OFF`, `CAPITAL`), `isSystem`, `isActive`
- Indexes: `{companyId, code}` unique, `{companyId, systemKey}` unique, **partial** (`systemKey` is a string). Not sparse: a sparse compound index still indexes every doc with `companyId`, so accounts without a key would collide. Posting finds accounts by `systemKey`, never by name.

**Party**: `companyId`, `type` (customer|supplier), `name`, `code`, `creditLimit`, `phone`, `email`, `trn`, (L3) `currency`, `isActive`
- Indexes: `{companyId, code}` unique, `{companyId, type, name}`

**Tax**: `companyId`, `name` (`VAT 5%`), `rate` (5 | 0)

**Item**: `companyId`, `code`, `name`, `price`, `taxId`, `vatPct` (denormalised for display), `isActive`
- Index: `{companyId, code}` unique

### Users and access

**User**: `companyId`, `name`, `email` (unique), `passwordHash` (bcrypt, cost 10–12), `isActive`, `branchRoles: [{ branchId, roleId }]`, `defaultBranchId`
- Embedded `branchRoles` gives a different role per branch in one read.

**Role**: `companyId`, `name` (Admin|Accountant|Clerk|Viewer), `permissions: [String]`
- Permission keys: `voucher.view`, `voucher.create`, `voucher.post`, `voucher.edit`, `voucher.cancel`, `voucher.delete`, (L3) `voucher.approve`, `report.view`, `report.allBranches`, `master.view`, `master.manage`, `user.manage`, `audit.view`
- Admin edits these from the tick grid.

**RefreshToken**: `userId`, `branchId` (active branch, kept across refresh), `family` (one per login), `tokenHash`, `expiresAt`, `revokedAt`, `replacedBy`, `ip`, `userAgent`
- TTL index on `expiresAt`

### Transactions (branch-wide)

**Counter**: `companyId`, `branchId`, `type`, `fyId`, `seq`
- Index: `{companyId, branchId, type, fyId}` unique

**Voucher**
- Scope: `companyId`, `branchId`, `fyId`
- Identity: `type` (SI|PI|RV|PV|JV|CN|DN), `number` (null while Draft), `seq`, `date`, `status` (Draft|Posted|Cancelled), `version`
- Parties: `partyId`, `cashBankAccountId` (RV/PV), `againstInvoiceId` (RV only, L2 link), `reference`, `narration`
- `lines[]` (embedded):
  - Item vouchers (SI/PI/CN/DN): `itemId`, `description`, `qty`, `rate`, `discountPct`, `vatPct`, `amount`, `discount`, `net`, `vat`, `total`
  - JV: `accountId`, `partyId?`, `debit`, `credit`, `narration`
- Totals: `totals: { gross, discount, net, vat, roundOff, total }`
- (L3) `allocations[]` on RV: `{ invoiceId, amount }`. `paidAmount` and `paymentStatus` (Unpaid|PartlyPaid|Paid) on SI.
- Workflow: `cancelReason`, `cancelledAt/By`, `postedAt/By`, `createdBy`, `updatedBy`, (L3) `approvedBy`
- `idempotencyKey`
- Indexes:
  - `{companyId, branchId, number}` unique, **partial** (`number` exists), because drafts have no number
  - `{companyId, branchId, date: -1, _id: -1}` for the console list and pagination
  - `{companyId, branchId, type, status, date}` for filters
  - `{companyId, branchId, partyId, date}` for party lookups
  - `{companyId, idempotencyKey}` unique, **partial** (`idempotencyKey` is a string), for the same reason as `systemKey`
  - `{companyId, againstInvoiceId, status}` for the "linked receipt" check on cancel
  - text or prefix index on `number` / `reference` for search

**LedgerEntry**: `companyId`, `branchId`, `fyId`, `voucherId`, `voucherType`, `voucherNumber`, `voucherVersion`, `date`, `accountId`, `partyId?`, `debit`, `credit` (one of them is 0), `narration`, `isReversal`
- Indexes:
  - `{companyId, branchId, accountId, date}` for statements, TB and P&L/BS aggregation
  - `{companyId, branchId, partyId, date}` for party statements and ageing
  - `{voucherId}` to replace or reverse rows on edit/cancel
  - `{companyId, branchId, date}` for the Day Book

**AuditLog** (insert-only): `companyId`, `branchId`, `userId`, `userName`, `action` (create|edit|post|cancel|delete|login|login_failed), `entity` (`voucher`), `entityId`, `voucherNumber`, `before` (snapshot | null), `after` (snapshot | null), `ip`, `userAgent`, `at`
- Indexes: `{companyId, entityId, at}` for the History tab, `{companyId, branchId, at: -1}` and `{companyId, action, at}` for the audit report
- The UI computes the field diff (old → new) from `before` and `after`.

---

## 4. API list

Base path `/api/v1`. All routes except `auth/login` and `auth/refresh` require a JWT. The permission on each route is shown in brackets. Errors always use the shape `{ error: { code, message, fields } }`, with status codes 400/401/403/404/409/422.

### Auth
| Method | Path | Notes |
|---|---|---|
| POST | `/auth/login` | Sets the refresh cookie and returns the access token + user + branches + permissions |
| POST | `/auth/refresh` | Rotates the refresh token |
| POST | `/auth/logout` | Revokes the refresh token |
| GET | `/auth/me` | Current user, active branch, permissions for that branch |
| POST | `/auth/switch-branch` | `{ branchId }`. Checks membership and reissues the access token. |

### Company / setup
| Method | Path | Perm |
|---|---|---|
| GET | `/company` | any |
| PATCH | `/company/lock-date` | `master.manage` |
| GET / POST / PATCH | `/branches`, `/branches/:id` | GET any, write `master.manage` |
| GET / POST | `/financial-years` | GET any, write `master.manage` |

### Masters
| Method | Path | Perm |
|---|---|---|
| GET / POST | `/accounts` | `master.view` / `master.manage` |
| GET / PATCH | `/accounts/:id` | same (system accounts cannot change group or be deactivated) |
| GET / POST | `/parties?type=&search=&page=` | same |
| GET / PATCH | `/parties/:id` | same |
| GET / POST | `/items` ; GET / PATCH `/items/:id` | same |
| GET / POST | `/taxes` | same |

### Users and roles
| Method | Path | Perm |
|---|---|---|
| GET / POST | `/users` | `user.manage` |
| PATCH | `/users/:id` | `user.manage` |
| PUT | `/users/:id/branch-roles` | `user.manage` |
| GET | `/roles` | `user.manage` |
| PUT | `/roles/:id/permissions` | `user.manage` (tick grid save) |
| GET | `/permissions` | `user.manage` (list of keys for the grid) |

### Vouchers
| Method | Path | Perm | Notes |
|---|---|---|---|
| GET | `/vouchers?type=&status=&partyId=&from=&to=&search=&page=&limit=` | `voucher.view` | Server-side pagination, returns `{ data, page, total }` |
| GET | `/vouchers/next-number?type=&date=` | `voucher.create` | Read-only peek at the counter (`seq + 1`). **Uses no number.** |
| POST | `/vouchers/preview` | `voucher.create` | Computes lines, totals and ledger rows. Writes nothing. |
| POST | `/vouchers` | `voucher.create` (+ `voucher.post` if `post: true`) | `Idempotency-Key` header. Body has **no** number, company or branch. |
| GET | `/vouchers/:id` | `voucher.view` | Includes ledger rows |
| PUT | `/vouchers/:id` | `voucher.edit` | Posted → replaces ledger rows, `version+1`. Draft → updates in place. Lock-date check on old **and** new date. Type and FY cannot change. |
| POST | `/vouchers/:id/post` | `voucher.post` | Draft → Posted. Assigns the number here. (L3) the maker cannot be the checker. |
| POST | `/vouchers/:id/cancel` | `voucher.cancel` | `{ reason }` is required. Writes reversal rows. Blocked (409) while a posted receipt has `againstInvoiceId` = this invoice. Lock-date check. |
| DELETE | `/vouchers/:id` | `voucher.delete` | **Draft only** |
| GET | `/vouchers/:id/history` | `voucher.view` | Audit rows for this voucher |
| POST | `/vouchers/:id/copy` (L3) | `voucher.create` | Creates a new draft |
| POST | `/vouchers/bulk-post` (L3) | `voucher.post` | |
| GET | `/vouchers/open-invoices?partyId=` (L3) | `voucher.view` | Used for receipt allocation |

### Reports (all `report.view`; `?branch=all` also needs `report.allBranches`; `?format=csv|xlsx` exports)
| Method | Path |
|---|---|
| GET | `/reports/statement?accountId=|partyId=&from=&to=` |
| GET | `/reports/trial-balance?asOf=` |
| GET | `/reports/day-book?date=` (or `from`/`to`) |
| GET | `/reports/profit-loss?from=&to=` |
| GET | `/reports/balance-sheet?asOf=` |
| GET | `/reports/ageing?type=customer&asOf=` (L3) |
| GET | `/reports/vat?from=&to=` (L3) |

### Audit
| Method | Path | Perm |
|---|---|---|
| GET | `/audit?user=&action=&from=&to=&page=` (+ `format=csv`, L3) | `audit.view` |

There are intentionally **no** PUT, PATCH or DELETE routes for audit.

---

## 5. Save flow (to be drawn in the README)

```
open form ─▶ GET next-number (peek, nothing reserved)
          ─▶ POST preview (compute only, nothing written)
          ─▶ POST /vouchers  [Idempotency-Key]
               startTransaction
                 1. validate (Zod) + lock date + FY + party/accounts exist in company
                 2. compute lines/totals (decimal.js → integer minor units)
                 3. build ledger rows → assert ΣDr == ΣCr
                 4. Counter.findOneAndUpdate($inc seq) in session (counter pre-created) → format number
                 5. insert Voucher, insertMany LedgerEntry, insert AuditLog
               commit  ─▶ 201 { voucher }
               on error: abort → counter $inc rolls back → no number used, nothing saved
               on write conflict: withTransaction retries automatically
Cancel on a new form: nothing has been called that reserves a number.
```

---

## 6. Folder structure

```
/backend
  src/
    config/        env, db connection
    middleware/    authenticate, requirePermission, validate, errorHandler, requestContext(ip)
    modules/
      auth/ company/ accounts/ parties/ items/ taxes/ users/ roles/ vouchers/ reports/ audit/
        each: *.routes.js  *.controller.js  *.service.js  *.schema.js (Zod)  *.model.js
    services/      posting/ numbering/ ledger/  (shared domain services)
    utils/         money.js, AppError.js, withTransaction.js, csv/xlsx export
    seed/          seed.js (company, 2 branches, FY, CoA, taxes, items, parties, 4 role users)
  tests/           numbering, ledger-balance, worked-example, edit-cancel, branch-isolation,
                   permissions, audit, statement
/frontend
  src/ app/ layout/ features/{auth,masters,admin,vouchers,reports}/ components/ lib/
docker-compose.yml (mongo replica set + backend + frontend)
CLAUDE.md  PLAN.md  PROMPTS.md  AI-REVIEW.md  README.md  postman_collection.json  .env.example
```

---

## 7. Order of work (48 h)

Tests for the risky parts are written **before** the code they protect (marked 🧪).

Total estimate: **about 22 hours of work**, leaving the rest of the 48 hours for sleep, breaks and debugging. Both apps are live from block 0 and are redeployed after each block, so there is always a working URL.

| # | Block | Est. | Output |
|---|---|---|---|
| 0 | PLAN.md (this file), CLAUDE.md rules file, start PROMPTS.md, git init, repo skeleton, ESLint + Prettier, `.env.example`. **Deploy a hello-world backend (Render) and frontend (Vercel, with the `/api` rewrite) against Atlas M0** | 1 h | Repo ready, both live URLs working |
| 1 | Backend core: Express app, DB connect, error format, Zod `validate`, `AppError`, `withTransaction` helper, test harness with `MongoMemoryReplSet` | 1 h | Green empty test run |
| 2 | Models + **seed script** (company, DXB + AUH branches, FY 2026, CoA with `systemKey`, taxes, items, parties, roles + permissions, 4 users) | 1 h | `npm run seed` |
| 3 | Auth: login, refresh rotation, logout, me, switch-branch; `authenticate` + `requirePermission` | 1.25 h | 🧪 roles × 3 routes, role per branch |
| 4 | 🧪 **Money + posting engine** (pure functions): worked example, CN/DN, JV balance, round-off | 1.25 h | Exact numbers test passes |
| 5 | 🧪 **Numbering + save transaction**: counter, preview, next-number, create/post | 1.5 h | 20 parallel saves give unique, gapless numbers |
| 6 | 🧪 **Edit / cancel / delete-draft** + lock date + audit before/after + immutability hooks | 1.5 h | No doubled rows, reversal correct, audit tests |
| 7 | 🧪 Branch isolation tests + voucher list (filters, search, pagination) + view + history | 45 min | Branch A ≠ Branch B, masters shared |
| 8 | Master CRUD APIs (accounts, parties, items, taxes, branches, FY/lock) + users/roles/permission grid APIs | 1 h | |
| 9 | 🧪 Reports: statement, TB (aggregation), then Day Book, P&L, BS, all-branches; CSV/XLSX export | 1.75 h | Opening + rows = closing, TB balances |
| 10 | Redeploy backend with the real API (env vars, cookie flags), run the seed on Atlas | 30 min | Live API, seeded |
| 11 | Frontend shell: Vite + Tailwind + Router + TanStack Query, login, auth refresh, top bar + branch switcher, permission menu, `<Can>` | 1.5 h | |
| 12 | Voucher form: line grid, live totals (same money utils), `AmountInput`, field errors, next-number preview, no double save, keyboard shortcuts, discard prompt | 2.5 h | Hardest UI piece |
| 13 | Voucher console + view page (ledger rows, History tab with old → new diff), cancel/edit/delete actions | 1.5 h | |
| 14 | Masters + admin screens (permission tick grid, user branch roles) | 1.25 h | |
| 15 | Report screens + export buttons; redeploy frontend to Vercel | 1.25 h | Live end to end |
| 16 | L3 picks in order: drafts without a number (already designed in), receipt allocation, maker–checker, audit report + login logging, ageing/VAT, copy as draft | as time allows | |
| 17 | README (5-command run, flow diagram, CN/DN, indexes, decisions, missing list, deployment, test logins), Postman collection, AI-REVIEW.md, PROMPTS.md final | 1 h | |
| 18 | Record the 15–20 min video on the **live** site, upload as Unlisted | 1 h | Unlisted link |

**Cut line if time runs short:** finish 0–15, 17 and 18 first (all of L1 + core L2). L3 (16) is only done after the live site works. Anything not done is listed in the README.

---

## 8. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Atlas M0 transaction limits or latency | Keep transactions small: one voucher per transaction, bulk post loops over separate transactions |
| Render free tier sleeps | Note in the README ("first load may take ~30 s"); optional health-check ping |
| Cross-site refresh cookie blocked | Vercel rewrite `/api/*` → Render, so the cookie is same-site. Fallback: refresh token in the body. |
| Float bugs on the client | The client uses the same decimal.js money utils for live totals; the server always recomputes and is the source of truth |
| Write conflicts under parallel saves | `withTransaction` auto-retries on `TransientTransactionError`; covered by the 20-parallel test |
| E11000 on first counter use | Counters pre-created by seed and on branch/FY creation; one retry on E11000 as a safety net |
| Deployment problems found too late | Deploy a hello-world backend and frontend in block 0, then redeploy after every block |
| Running out of time | Estimates below are tight (~22 h of work). If a block runs more than 1.5× its estimate, cut its L2 polish and move on. The cut line in section 7 applies. |