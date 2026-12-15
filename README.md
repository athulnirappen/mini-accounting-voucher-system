# Mini Accounting & Voucher System

A small multi-branch accounting app (MERN). A company records **sales and purchase invoices, receipts, payments, journals, credit notes and debit notes**. Each posted voucher writes balanced **double-entry ledger rows**. The app builds **statements, a trial balance, a day book, P&L and a balance sheet** from those rows.

| | |
|---|---|
| **Live app** | https://mini-accounting-voucher-system.vercel.app |
| **API** | https://mini-accounting-api.onrender.com/api/health |
| **Design** | [PLAN.md](PLAN.md) (written before any code) · [CLAUDE.md](CLAUDE.md) (project rules) |
| **AI use** | [PROMPTS.md](PROMPTS.md) (every prompt, in order) · [AI-REVIEW.md](AI-REVIEW.md) (AI mistakes I caught) |
| **API collection** | [docs/mini-accounting.postman_collection.json](docs/mini-accounting.postman_collection.json) |

> **The first load may take 30–60 seconds.** The API runs on Render's free plan, which sleeps after 15 idle minutes. The first request wakes it, and after that it is fast.

### Demo logins

All four users belong to the company **Demo Trading LLC**, which has two branches: **DXB** (Dubai) and **AUH** (Abu Dhabi). The login page has a one-click button for each user.

| Email | Password | DXB | AUH |
|---|---|---|---|
| admin@demo.test | Admin@1234 | Admin | Admin |
| accountant@demo.test | Accountant@1234 | Accountant | Viewer |
| clerk@demo.test | Clerk@1234 | Clerk | — |
| viewer@demo.test | Viewer@1234 | Viewer | Viewer |

The accountant's rights change when they switch branch, because roles are set per branch. Try it with the branch switcher at the top.

**A 2-minute tour:**
1. Log in as the accountant and open **Vouchers → New → Sales Invoice**.
2. Pick *Blue Falcon Trading* and add *Item A* (10 × 125.50, 5% discount) and *Item B* (3 × 99.99). The totals show **1,492.22 / 74.61 / 1,566.83**, and the posting preview shows the ledger rows before you save.
3. Save. The voucher gets the number `DXB-SI-2026-0000n`.
4. Add a **Receipt** of 1,000.00 from the same customer. On freshly seeded data, **Reports → Statement** for the customer then shows **566.83 Dr**.

---

## Run it locally (5 commands)

You need Node 22 and a MongoDB **replica set**, because transactions need one. A free Atlas M0 cluster works. Copy `backend/.env.example` to `backend/.env` and set `MONGODB_URI`.

```bash
cd backend && npm install && npm run seed   # 1-2: install, create the demo company, users and counters
npm run dev                                  # 3: API on http://localhost:4000
cd ../frontend && npm install                # 4: install the UI
npm run dev                                  # 5: UI on http://localhost:5173 (proxies /api to :4000)
```

| Command | What it does |
|---|---|
| `npm test` (backend) | 188 tests: Vitest + Supertest against a real in-memory replica set (`MongoMemoryReplSet`), with real transactions and no Mongoose mocks |
| `npm test` (frontend) | 104 tests for the logic in `src/lib` (money maths, form bodies, auth refresh, permissions, report params, toasts, dashboard figures) |
| `npm run seed:reset` | Drops the demo data and seeds it again |
| `npm run lint` / `npm run build` | ESLint + Prettier / production UI build |

The tests don't need a database or `.env`, because they start their own.

---

## Save flow: from opening the form to the ledger

```mermaid
flowchart TD
    A[Open voucher form] --> B["GET /vouchers/next-number<br/>shows the likely next number<br/>(read only, never increments)"]
    A --> C["Type lines → POST /vouchers/preview<br/>server computes totals + ledger rows<br/>(nothing saved, counter untouched)"]
    C --> D["Save → POST /vouchers<br/>Idempotency-Key header, button disabled"]
    D --> E{"Zod body valid?<br/>party / items / accounts in this company?<br/>date in an open FY, after the lock date?"}
    E -- no --> X1["400 / 404 / 422<br/>nothing written, no number used"]
    E -- yes --> F["Posting engine (pure functions)<br/>recomputes every amount, builds rows"]
    F --> G{"ΣDr === ΣCr ?"}
    G -- no --> X2["422 UNBALANCED<br/>nothing written"]
    G -- yes --> T
    subgraph T["ONE MongoDB transaction (withTransaction)"]
      direction TB
      T1["counter $inc (no upsert) → DXB-SI-2026-00042"] --> T2[insert voucher]
      T2 --> T3["insertMany ledger rows"] --> T4[insert audit row]
    end
    T -- commit --> OK["201 + voucher with number"]
    T -- "any error" --> X3["abort: counter, voucher, rows and audit<br/>all roll back → the number is NOT used,<br/>so there are no gaps"]
    T -- "write conflict (parallel save)" --> R["withTransaction retries the whole function<br/>→ next free number"]
    R --> T
    OK -. "response lost, client retries with the same key" .-> I["200 + the SAME voucher<br/>(no second voucher)"]
```

**What happens if the save fails:**
- **Bad input or a broken business rule** (400/422, or 404 for a record in another branch): the request stops before the transaction starts. Nothing is written and no number is used.
- **An error inside the transaction:** all four writes roll back, including the counter `$inc`. The next save gets the same number, so numbers stay continuous with no gaps.
- **20 people saving at once:** they all `$inc` the same counter document. MongoDB lets one commit and gives the others a write conflict. `withTransaction` retries those, and each retry reads the new counter value. A test fires 20 parallel saves and checks for 20 unique, continuous numbers.
- **Double click, or the network drops after the commit:** the client sends the same `Idempotency-Key`. A unique index on `{companyId, idempotencyKey}` means the retry returns the voucher that was already saved, with 200 instead of 201.
- **Drafts** skip the counter and the ledger. A draft gets its number only when it is posted.

The counters are **created ahead of time**: by the seed, and whenever a branch or a financial year is added. Saving never upserts a counter. A first-time upsert from parallel saves fails with E11000, and `withTransaction` doesn't retry that error.

---

## Posting rules

| Voucher | Debit | Credit |
|---|---|---|
| Sales Invoice (SI) | Customer (total) | Sales (net), VAT Output (VAT) |
| Purchase Invoice (PI) | Purchases (net), VAT Input (VAT) | Supplier (total) |
| Receipt (RV) | Cash / Bank | Customer |
| Payment (PV) | Supplier | Cash / Bank |
| Journal (JV) | user rows | user rows (must balance) |
| **Credit Note (CN)**: sales return | **Sales Returns** (net), **VAT Output** (VAT) | **Customer** (total) |
| **Debit Note (DN)**: purchase return | **Supplier** (total) | **Purchase Returns** (net), **VAT Input** (VAT) |

"Customer" and "Supplier" mean the **control account** (1100 Customers / 2100 Suppliers) **plus a `partyId`** on the row. The trial balance shows one control total, and a party statement filters by `partyId`.

### Credit Note and Debit Note, worked out

A **Credit Note** is issued when a customer returns goods. It is the sales invoice in reverse, with one difference: the net amount goes to a separate **Sales Returns** account (a contra-income account) instead of reducing Sales directly.

> Customer returns 1 × Item A at 125.50, VAT 5%: net 125.50, VAT 6.275 → **6.28** (half-up), total **131.78**.
>
> | | Dr | Cr |
> |---|---|---|
> | Sales Returns | 125.50 | |
> | VAT Output | 6.28 | |
> | Customer (Blue Falcon) | | 131.78 |
>
> The customer owes 131.78 less. The VAT payable falls by 6.28. Income falls by 125.50.

Why use a separate account? The P&L then shows **gross sales, minus returns, equals net sales**. Management can see the return rate, which is lost if returns are netted into Sales. The VAT is reversed on the same VAT Output account, so the VAT payable stays correct.

A **Debit Note** mirrors this on the purchase side: the company returns goods to a supplier.

> Return 2 × Item B at 99.99, VAT 5%: net 199.98, VAT 9.999 → **10.00**, total **209.98**.
>
> | | Dr | Cr |
> |---|---|---|
> | Supplier (Northwind Metals) | 209.98 | |
> | Purchase Returns | | 199.98 |
> | VAT Input | | 10.00 |
>
> The company owes the supplier 209.98 less, reclaims 10.00 less VAT, and its costs fall by 199.98.

Both notes take the same item lines as an invoice, so they use the same maths and the same rounding. Cancelling one adds reversal rows, exactly as for any other voucher.

### Money and rounding

- **Storage.** Every amount is stored as an **integer in fils** (125.50 → `12550`). The API takes and returns fils, too. A float is rejected with "Amounts are whole fils".
- **Maths.** Everything goes through **decimal.js** (`backend/src/utils/money.js`). There is no `+`, `*` or `toFixed` on money anywhere.
- **Per line:** amount = qty × rate, discount = amount × disc%, net = amount − discount, VAT = net × VAT%, total = net + VAT. Each product is rounded **half-up to a whole fil** (2 dp) as it is computed, so the sums after it are exact.
- **Per voucher:** the totals are sums of the rounded lines. **Round Off** (5900) takes any difference between Σ line totals and Σ net + Σ VAT. With per-line rounding that difference is 0. The hook is there for invoice-level rounding later.
- **Discounts** use the net method: Sales is posted after the discount. The seeded *Discount Allowed* account is available for journals.
- **Who calculates.** The server recalculates everything and ignores any totals the client sends. The UI shows live totals with the same rules; a test compares its maths with the server's on 3,000 random lines.
- **Worked example:** 1,492.22 / 74.61 / 1,566.83. After a 1,000.00 receipt the balance is 566.83 Dr. This is a backend test and a frontend test.

---

## Vouchers: numbering, edit and cancel

- **Number format.** Numbers look like `DXB-SI-2026-00001`: branch, type, financial year, and a 5-digit sequence. There is one counter per company + branch + type + FY. Only the server assigns numbers; `number`, `status`, `version`, totals, `companyId` and `branchId` are never read from the request.
- **Edit** a posted voucher: its ledger rows are **replaced** (deleteMany + insertMany) in one transaction. `version` goes up by 1 and the number stays the same. The type and the FY can't change, because both are part of the number. The **old and the new date** must both be after the lock date. Saving with `If-Match: <version>` protects against two people editing the same voucher: the second save gets **409** "changed by someone else, reload". The History tab shows each change as old → new.
- **Cancel** needs a reason. The original rows are kept and **reversal rows** (Dr ↔ Cr) are added, so the statement shows both and the net effect is zero. An invoice with a posted receipt linked to it returns **409** until the receipt is unlinked.
- **Drafts** have no number and no ledger rows. They can be edited, deleted or posted. Posted vouchers can't be deleted, only cancelled.
- **Audit.** Every create, edit, post, cancel and delete writes an **insert-only** audit row (user, IP, time, before and after) in the same transaction. Mongoose hooks block every update and delete path on that collection, and there is no route that changes it.

---

## Branches, roles and permissions

- **Scope.** `companyId` comes from the user record and `branchId` comes from the **signed access token**. Switching branch issues a new token, after the server checks that the user belongs to that branch.
- **What is shared.** Masters (accounts, parties, items, taxes) are shared across the company. Vouchers, ledger rows and counters are filtered by company **and** branch, and another branch's voucher returns **404**, not 403, so its existence isn't revealed.
- **Permissions** are keys such as `voucher.create`, `voucher.cancel` and `report.allBranches`. They are stored per role in the DB, and a user has **one role per branch**. Routes check keys, never role names. The admin edits them in a tick grid (*Admin → Roles*), and the menu and buttons hide what the user can't do.
- **Reports** use `?branch=all` to show every branch, which needs `report.allBranches`. TB, P&L and BS then show each branch plus a combined view.

## Auth and security

- **Access token.** A JWT that lives 15 minutes, kept **only in memory** on the client and never in localStorage.
- **Refresh token.** A random opaque string, valid for 7 days, in an **httpOnly, Secure, SameSite=Lax** cookie scoped to `/api/v1/auth`.
  - The server stores it **hashed** and **rotates** it on every use. Reusing an old one revokes the whole login family, which treats it as theft.
  - The client shares **one in-flight refresh**, so parallel 401s never send two refreshes.
- **One domain.** In production, Vercel rewrites `/api/*` to Render, so the browser sees one domain and the cookie is first-party. That matters for Safari.
- **Passwords** are hashed with bcrypt. Deactivating a user or changing their password ends their sessions at once.
- **Errors** share one format, `{ error: { code, message, fields } }`, with status codes 400 / 401 / 403 / 404 / 409 / 422. Every input is validated with Zod.
- **CSV exports** prefix formula-like cells (`=`, `+`, `-`, `@`) with `'`, so Excel never runs them.

---

## Indexes, and why each exists

All indexes are created at start-up (`src/config/models.js`). Every query starts with `companyId` (and `branchId` for branch data), so every index starts with them too.

| Collection | Index | Why |
|---|---|---|
| vouchers | `{companyId, branchId, number}` **unique, partial** (`number` is a string) | No two vouchers in a branch share a number. Partial, so drafts (`number: null`) are left out and any number of drafts can exist. |
| vouchers | `{companyId, idempotencyKey}` **unique, partial** | Double-save protection. A retried save hits this and gets the existing voucher back. |
| vouchers | `{companyId, branchId, date: -1, _id: -1}` | The voucher list: newest first, with `_id` as a tie-break so paging is stable. |
| vouchers | `{companyId, branchId, type, status, date: -1}` | The list's type and status filters. |
| vouchers | `{companyId, branchId, partyId, date: -1}` | A party's vouchers, and a receipt's invoice picker. |
| vouchers | `{companyId, againstInvoiceId, status}` partial | The "is a posted receipt linked to this invoice?" check before a cancel. |
| ledgerentries | `{companyId, branchId, accountId, date}` | Account statements, the TB, P&L and BS: one account over a date range, plus the opening balance before `from`. |
| ledgerentries | `{companyId, branchId, partyId, date}` partial | Party statements. Partial because most rows (sales, VAT, cash) have no party. |
| ledgerentries | `{voucherId}` | Edit deletes and cancel reverses the rows of one voucher; the view page lists them. |
| ledgerentries | `{companyId, branchId, date}` | Day Book: every row on a date range. |
| counters | `{companyId, branchId, type, fyId}` **unique** | One counter per sequence. Pre-created, so saving only `$inc`s. |
| accounts | `{companyId, code}` unique · `{companyId, systemKey}` unique partial | Unique codes. Each system account (Sales, VAT Output…) exists once and is found by key, not by name. |
| parties / items | `{companyId, code}` unique · `{companyId, type, name}` / `{companyId, name}` | Unique codes, and the search and pickers. |
| branches, taxes, roles, FYs | `{companyId, code / name / startDate}` unique | No duplicate masters. |
| auditlogs | `{companyId, entityId, at}` · `{companyId, branchId, at: -1}` · `{companyId, action, at: -1}` | A voucher's History tab, and an audit list by branch or action. |
| refreshtokens | `{expiresAt}` TTL · `{family}` | Expired tokens delete themselves; reuse revokes a whole family at once. |

**Partial, not sparse.** A sparse compound index still indexes every document that has `companyId`, so all drafts would collide on `(companyId, branchId, null)`. See [AI-REVIEW.md #1](AI-REVIEW.md).

Reads use `.lean()` and `.select()`. Report totals come from **aggregation over every matching row**, never from the rows on one page. Statement paging carries the running balance at the top of each page (`pageOpening`).

---

## Deployment

| Part | Where | How |
|---|---|---|
| Database | MongoDB **Atlas M0** (a 3-node replica set, needed for transactions) | Dedicated DB user. The connection string is only in Render's environment settings. |
| API | **Render** free web service | `render.yaml` blueprint: `rootDir: backend`, `npm ci`, `npm start`, health check `/api/health`. `JWT_ACCESS_SECRET` is generated by Render. Set `MONGODB_URI` in the dashboard. |
| UI | **Vercel** | Root `frontend`, `npm run build`. `vercel.json` rewrites `/api/*` to Render and everything else to `index.html`. |

No secret is in the repo; see `backend/.env.example` for every variable. The UI needs no env vars because it calls the relative `/api`.

### Client IP (`TRUST_PROXY_HOPS`)

The audit log records the user's IP, which Express reads from `X-Forwarded-For` using `trust proxy`. In production a request passes through **Vercel → Cloudflare → Render's router → Render's local proxy** before reaching the app, so `TRUST_PROXY_HOPS=4`. I measured this from the live headers; with 1, every audit row held a Render-internal `10.x` address ([AI-REVIEW.md #3](AI-REVIEW.md)). Locally, through the Vite proxy, it is 1.

**Caveats:**
- **The count can drift.** It depends on how the hosts route traffic today. If Vercel or Render add or remove a hop, the recorded IP is wrong:
  - one hop too few, and it becomes a proxy's address;
  - one hop too many, and it becomes a value the client can fake.
- **Calling Render directly skips a hop.** A client that calls the Render URL directly, instead of going through Vercel, passes one hop fewer, so it can put a fake IP in `X-Forwarded-For`.

So the IP is fine for an audit trail. It shouldn't be used for security decisions, such as rate limits or allow-lists, without locking the API to Vercel first.

---

## Project structure

```
backend/src
  config/       env, DB connection, models.js (creates every collection + index up front)
  middleware/   authenticate → requirePermission → validate, error handler
  modules/<x>/  routes → controller (reads req, calls one service) → service → model
  services/     posting (pure functions, no DB), numbering, ledger
  utils/        money (decimal.js), transaction, csv, xlsx, AppError
  seed/         demo company, branches, FYs, accounts, users, roles, counters
backend/tests/  one file per area; helpers start a MongoMemoryReplSet
frontend/src
  app/          router, guards, session hook, menu
  layout/       shell, branch switcher
  features/     auth, vouchers, masters, admin, reports (screens only)
  components/   shared UI
  lib/          all logic, unit-tested: api client, money, voucher maths, form bodies, permissions
```

---

## What is done, and what is missing

**Done:** every L1 and L2 item in the brief. Two L3 items are also done: **drafts have no number until posted**, and **after the session expires the user logs in and returns to the same page**.

**Missing or limited:**
- **L3 not built:**
  - receipt allocation across several invoices (Unpaid / Partly paid / Paid); a receipt links to one invoice
  - maker–checker approval
  - multi-currency parties
  - copy as a new draft, print / PDF, bulk post
  - an audit report screen with filters and export, plus logging of logins and failed logins (the audit rows exist and show in each voucher's History tab)
  - party ageing and a VAT report
  - reusable custom prompts or commands
- **No year-end closing entries.** The Balance Sheet shows the year's result as *Profit to date* inside equity, so it balances without a closing journal.
- **Credit limits** are stored and editable but aren't enforced when saving. A limit also can't be cleared back to "no limit" from the form once set.
- **No Swagger.** A Postman collection is in `docs/` instead.
- **No Docker Compose.** Atlas plus `npm run dev` was simpler for a replica set.
- **Free hosting:** cold starts (see the top of this page), and Atlas M0 has a shared, small quota.
