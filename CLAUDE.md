# CLAUDE.md — project rules (strict)

Design: [PLAN.md](PLAN.md). If a request breaks a rule here, **stop and ask**. If this file and PLAN.md disagree, PLAN.md wins; point out the mismatch.

## Stack
Node 22, Express 4, Mongoose 9, Zod 4, decimal.js, JWT + bcryptjs · React 18, Vite 8, TanStack Query 5, React Hook Form, Tailwind 3 · MongoDB **replica set** (Atlas M0) · Vitest + Supertest + `MongoMemoryReplSet` · JS ESM, ESLint + Prettier · Render (API), Vercel (UI, rewrites `/api/*` to Render).

## Structure
`backend/src/{config,middleware,utils,seed,modules/<name>,services/{posting,numbering,ledger}}`, `backend/tests/`, `frontend/src/{app,layout,features,components,lib}`
- Requests flow **routes → middleware → controllers → services → models**. Middleware order: `authenticate → requirePermission → validate`.
- **Business logic only in services.** Controllers read `req`, call one service, then respond. `services/posting` is pure functions with no DB access.

## Rules
- **Money:**
  - Store integers in minor units (fils) and do all maths with decimal.js via `utils/money.js`.
  - Round each line half-up to 2 dp, then add up the rounded lines. Any difference goes to Round Off.
  - The server recomputes all amounts. The worked example must give 1,492.22 / 74.61 / 1,566.83.
- **Branch:**
  - `companyId` and `branchId` come only from the verified token (`req.user`).
  - Masters are filtered by company. Vouchers, ledger rows and counters are filtered by company **and** branch.
  - Another branch's record returns 404. Permissions are per branch, stored in the DB, and checked by key.
- **Numbering:**
  - Only the server assigns numbers, e.g. `DXB-SI-2026-00001`.
  - Counters are created in advance (seed, new branch or new FY). Saving runs `$inc` with **no upsert**, inside the same transaction as the voucher insert.
  - Drafts have no number.
  - Preview and next-number **never** increment the counter.
- **Ledger:**
  - Check **ΣDr === ΣCr before any write**, otherwise return 422.
  - Party rows post to the control account + `partyId`.
  - **Edit** replaces the rows in one transaction: version + 1, same number, type and FY unchanged.
  - **Cancel** needs a reason and adds reversal rows. It returns 409 while a receipt is linked.
  - Both the old and the new date must be after the lock date.
- **Transactions:** voucher, ledger, counter and audit writes always happen together in one transaction, via `withTransaction(session => …)`. Pass `{ session }` to every read and write inside it. Use `insertMany` for several docs, because `create([...])` with a session fails. The function may be retried, so it must have no side effects outside the DB. `AuditLog` is insert-only.
- **Errors:** every route validates its input with Zod via `validate()`. Controllers read only `req.body`, `req.valid.query`, `req.valid.params` and `req.user`. There is one error shape: `{ error: { code, message, fields } }` via `AppError`. Status codes: 400 bad input, 401 not logged in, 403 missing permission, 404 not found, 409 conflict, 422 business rule.
- **Tests:**
  - **Write the failing test first** for numbering, posting and edit/cancel.
  - Use real transactions and never mock Mongoose.
  - Never weaken or skip a test to make it pass.

## NEVER do
- Never read `companyId`, `branchId`, `number`, `status`, `version` or totals from `req.body`, `req.query` or `req.params`.
- Never use `+`, `-`, `*`, `/`, `parseFloat` or `toFixed` on money floats.
- Never upsert a counter on save, or touch a counter from preview.
- Never update or delete audit rows.
- Never put logic in routes, controllers or React components.
- Never write `if (role === 'Admin')`.
- Never use a `sparse` unique index on a compound key; use `partialFilterExpression: { field: { $type: ... } }`.
- Never add a model without adding it to `src/config/models.js` (collections and indexes are created up front).
- Never keep the access token in localStorage. Never let the client call `/auth/refresh` twice at once (rotation treats the second call as theft): share one in-flight refresh.
- Never commit `.env` or secrets.
- Never add a dependency without saying why.

## Commands
`cd backend && npm install && npm run dev | npm test | npm run seed | npm run lint`
`cd frontend && npm install && npm run dev | npm run build | npm run lint`
